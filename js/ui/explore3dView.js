import { evaluateQuestion } from '../engine/evaluator.js';
import { playSound } from '../services/soundFx.js';
import {
  isSttSupported,
  isTtsSupported,
  speak,
  startListening,
  stopSpeaking,
} from '../services/speechService.js';
import { createDefaultWorld3dState } from '../state/storage.js';
import { createWorld3DEngine } from '../world3d/engine3d.js';
import {
  getZoneById,
  ITEMS_3D,
  MAP_WAYPOINTS,
  SINGAPORE_OPEN_REGIONS,
  WORLD_HALF_SIZE,
} from '../world3d/singapore3dData.js';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') node.className = val;
    else if (key === 'textContent') node.textContent = val;
    else if (key === 'style' && typeof val === 'object') Object.assign(node.style, val);
    else if (key.startsWith('on') && typeof val === 'function') node.addEventListener(key.slice(2).toLowerCase(), val);
    else if (key === 'disabled' && val === true) node.disabled = true;
    else if (key === 'value') node.value = String(val);
    else node.setAttribute(key, String(val));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function buildShuffledIndices(tokens) {
  const n = tokens.length;
  const order = Array.from({ length: n }, (_, i) => i);
  if (n <= 1) return order;
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const originalJoined = tokens.join(' ');
  const isStillSolved = () =>
    order.every((v, i) => v === i) || order.map((i) => tokens[i]).join(' ') === originalJoined;
  if (isStillSolved()) {
    if (tokens[0] !== tokens[1]) [order[0], order[1]] = [order[1], order[0]];
    else order.push(order.shift());
  }
  return order;
}

function getWorldState(store) {
  return store.getState().save.world3d || createDefaultWorld3dState();
}

function getNextQuestHint(w3) {
  const done = new Set(w3.completedObjectives || []);
  if (!done.has('obj_sg_arrival_card')) return 'Khu A: Tới máy E-Kiosk xanh lấy tờ khai SG Arrival Card.';
  if (!done.has('obj_sg_immigration')) return 'Khu B: Gặp Officer Tan đóng dấu hộ chiếu mở cửa kính.';
  if (!done.has('obj_sg_suitcase')) return 'Khu B: Nhận vali xanh tại băng chuyền Belt 5 (VN651).';
  if (!done.has('obj_sg_ask_mrt')) return 'Khu C: Hỏi đường tàu MRT từ Guide Siti ở Quảng trường.';
  if (!done.has('obj_sg_mrt_ready')) return 'Khu D: Vào Ga MRT lấy thẻ EZ-Link & Dấu Merlion!';
  return '🎉 Hoàn tất nhiệm vụ chính! Hãy trò chuyện với 23 NPC khắp 288m!';
}

function collectVocab(draft, vocabIds, isCorrect = true) {
  const nowIso = new Date().toISOString();
  for (const vid of vocabIds || []) {
    const prev = draft.phrasebook[vid];
    if (isCorrect) {
      const nextCorrect = (prev?.correctCount ?? 0) + 1;
      draft.phrasebook[vid] = {
        status: nextCorrect >= 3 ? 'mastered' : prev?.status === 'review' ? 'review' : 'new',
        correctCount: nextCorrect,
        wrongCount: prev?.wrongCount ?? 0,
        lastSeenAt: nowIso,
      };
    } else {
      draft.phrasebook[vid] = {
        status: 'review',
        correctCount: prev?.correctCount ?? 0,
        wrongCount: (prev?.wrongCount ?? 0) + 1,
        lastSeenAt: nowIso,
      };
    }
  }
}

export function renderExplore3dView(container, ctx) {
  container.replaceChildren();
  if (typeof window.__chibiAutoSpeakCount !== 'number') {
    window.__chibiAutoSpeakCount = 0;
  }

  const currentZone = getZoneById('sg_zone_airport');
  let engine = null;
  let activeOverlay = null;
  let activeRecognizer = null;
  let nearestObj = null;
  let currentRegion = SINGAPORE_OPEN_REGIONS[0];
  let questDrawerOpen = false;
  let isPointerLocked = false;
  let lastRegionId = currentRegion.id;
  let bannerTimeout = null;

  const shell = el('div', { className: 'explore3d-shell' });
  const canvasHost = el('div', { className: 'explore3d-canvas-host' });
  const labelsLayer = el('div', { className: 'world-labels-layer' });
  const topHud = el('div', { className: 'explore3d-hud-top' });
  const areaToast = el('div', { className: 'explore3d-area-toast is-hidden', 'aria-live': 'polite' });
  const loadPill = el('div', { className: 'explore3d-load-pill', textContent: '✨ Đang tải mô hình 3D (0%)...' });

  // Mini-Map Radar Canvas + Waypoint Distance Pill
  const minimapWrap = el('div', { className: 'explore3d-minimap-wrap', title: 'Bản đồ Radar 288m × 288m' });
  const minimapCanvas = el('canvas', { className: 'explore3d-minimap-canvas', width: 224, height: 224 });
  const minimapCtx = minimapCanvas.getContext('2d');
  const regionBadge = el('div', { className: 'explore3d-region-badge', textContent: currentRegion.shortName });
  const wpDistBadge = el('button', {
    type: 'button',
    className: 'explore3d-wp-badge is-hidden',
    title: 'Bấm để bỏ đánh dấu trên Mini-map',
    onClick: () => {
      engine?.clearWaypoint();
      wpDistBadge.classList.add('is-hidden');
    },
  });
  minimapWrap.append(minimapCanvas, regionBadge, wpDistBadge);

  const hintBar = el('div', {
    className: 'explore3d-hint-bar',
    textContent: 'WASD đi · Shift chạy · Giữ Space lướt gió · Kéo chuột 360° · [F] Nói chuyện',
  });

  const interactBtn = el('button', {
    type: 'button',
    className: 'explore3d-interact-btn is-hidden',
    textContent: '[F] Nói chuyện',
    onClick: () => {
      if (engine && !activeOverlay) engine.triggerNearestInteract();
    },
  });

  // Mobile Action Buttons
  const mobileActions = el('div', { className: 'explore3d-mobile-actions' });
  const sprintBtn = el('button', {
    type: 'button',
    className: 'explore3d-action-fab',
    'aria-label': 'Chạy nhanh',
    textContent: '⚡',
  });
  let sprintToggled = false;
  sprintBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sprintToggled = !sprintToggled;
    sprintBtn.classList.toggle('is-active', sprintToggled);
    engine?.setMobileSprint(sprintToggled);
  });
  const jumpBtn = el('button', {
    type: 'button',
    className: 'explore3d-action-fab',
    'aria-label': 'Nhảy',
    textContent: '⬆',
    onClick: (e) => {
      e.stopPropagation();
      engine?.triggerJump();
    },
  });
  mobileActions.append(sprintBtn, jumpBtn);

  const overlayHost = el('div', {});

  // Virtual Joystick
  const joystick = el('div', { className: 'virtual-joystick', 'aria-label': 'Cần điều khiển di chuyển nhân vật' });
  const knob = el('div', { className: 'virtual-joystick-knob' });
  joystick.appendChild(knob);

  let joyActive = false;
  let joyPointerId = null;
  let joyCenter = { x: 0, y: 0 };
  const MAX_KNOB = 34;

  const resetJoy = () => {
    joyActive = false;
    joyPointerId = null;
    knob.style.transform = 'translate(0px, 0px)';
    engine?.setJoystick(0, 0);
  };

  joystick.addEventListener('pointerdown', (e) => {
    joyActive = true;
    joyPointerId = e.pointerId;
    joystick.setPointerCapture?.(e.pointerId);
    const rect = joystick.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.stopPropagation();
  });
  joystick.addEventListener('pointermove', (e) => {
    if (!joyActive || e.pointerId !== joyPointerId) return;
    const dx = e.clientX - joyCenter.x;
    const dy = e.clientY - joyCenter.y;
    const clamped = Math.min(Math.hypot(dx, dy), MAX_KNOB);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    engine?.setJoystick(kx / MAX_KNOB, ky / MAX_KNOB);
    e.stopPropagation();
  });
  joystick.addEventListener('pointerup', resetJoy);
  joystick.addEventListener('pointercancel', resetJoy);
  joystick.addEventListener('lostpointercapture', resetJoy);
  window.addEventListener('blur', resetJoy);

  shell.append(
    canvasHost,
    labelsLayer,
    topHud,
    loadPill,
    areaToast,
    hintBar,
    joystick,
    mobileActions,
    interactBtn,
    overlayHost
  );
  container.appendChild(shell);

  const getSound = () => ctx.store.getState().save?.settings?.soundFx ?? true;
  const getTtsRate = () => ctx.store.getState().save?.settings?.ttsRate ?? 1.0;

  function autoPlayInteractionAudio(sfxName, englishText) {
    playSound(sfxName || 'click', getSound());
    const clean = String(englishText || '').trim();
    if (!clean) return;
    window.__chibiAutoSpeakCount = (window.__chibiAutoSpeakCount || 0) + 1;
    if (isTtsSupported()) {
      speak(clean, { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() });
    }
  }

  function showAreaBanner(reg) {
    areaToast.textContent = `📍 ${reg.nameVi} — ${reg.nameEn}`;
    areaToast.classList.remove('is-hidden');
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(() => {
      areaToast.classList.add('is-hidden');
    }, 2800);
  }

  function drawMinimap(tel) {
    if (!minimapCtx) return;
    const size = minimapCanvas.width;
    const half = size / 2;
    const scale = (size - 12) / (WORLD_HALF_SIZE * 2);

    minimapCtx.clearRect(0, 0, size, size);
    minimapCtx.save();
    minimapCtx.beginPath();
    minimapCtx.arc(half, half, half - 4, 0, Math.PI * 2);
    minimapCtx.clip();

    // Bright daytime radar surface
    minimapCtx.fillStyle = 'rgba(241, 248, 255, 0.92)';
    minimapCtx.fillRect(0, 0, size, size);

    for (const r of SINGAPORE_OPEN_REGIONS) {
      const b = r.bounds;
      const rx = half + b.minX * scale;
      const rz = half + b.minZ * scale;
      const rw = (b.maxX - b.minX) * scale;
      const rh = (b.maxZ - b.minZ) * scale;
      minimapCtx.fillStyle = `${r.color}28`;
      minimapCtx.fillRect(rx, rz, rw, rh);
      minimapCtx.strokeStyle = `${r.color}95`;
      minimapCtx.lineWidth = 1.4;
      minimapCtx.strokeRect(rx, rz, rw, rh);
      minimapCtx.fillStyle = '#0f172a';
      minimapCtx.font = '800 17px sans-serif';
      minimapCtx.textAlign = 'center';
      minimapCtx.textBaseline = 'middle';
      minimapCtx.fillText(r.code, half + r.mapCenter.x * scale, half + r.mapCenter.z * scale);
    }

    // Center Rain Vortex circle
    minimapCtx.beginPath();
    minimapCtx.arc(half, half, 7 * scale, 0, Math.PI * 2);
    minimapCtx.fillStyle = 'rgba(6, 182, 212, 0.78)';
    minimapCtx.fill();

    // NPC & POI dots color-coded by role
    for (const poi of tel.pois || []) {
      const px = half + poi.x * scale;
      const pz = half + poi.z * scale;
      minimapCtx.beginPath();
      minimapCtx.arc(px, pz, poi.hasQuest ? 5.2 : poi.kind === 'npc' ? 3.2 : 2.8, 0, Math.PI * 2);
      if (poi.hasQuest) minimapCtx.fillStyle = '#f59e0b';
      else if (poi.roleGroup === 'security') minimapCtx.fillStyle = '#1e3a8a';
      else if (poi.roleGroup === 'staff') minimapCtx.fillStyle = '#059669';
      else if (poi.kind === 'npc') minimapCtx.fillStyle = '#ec4899';
      else minimapCtx.fillStyle = '#0284c7';
      minimapCtx.fill();
      if (poi.hasQuest) {
        minimapCtx.strokeStyle = '#ffffff';
        minimapCtx.lineWidth = 1.6;
        minimapCtx.stroke();
      }
    }

    const plX = half + tel.x * scale;
    const plZ = half + tel.z * scale;

    // Pinned Waypoint Pin + dashed guide line
    if (tel.waypoint) {
      const wx = half + tel.waypoint.x * scale;
      const wz = half + tel.waypoint.z * scale;
      minimapCtx.save();
      minimapCtx.setLineDash([5, 4]);
      minimapCtx.strokeStyle = '#e11d48';
      minimapCtx.lineWidth = 2.2;
      minimapCtx.beginPath();
      minimapCtx.moveTo(plX, plZ);
      minimapCtx.lineTo(wx, wz);
      minimapCtx.stroke();
      minimapCtx.restore();

      minimapCtx.beginPath();
      minimapCtx.arc(wx, wz, 6.8, 0, Math.PI * 2);
      minimapCtx.fillStyle = '#e11d48';
      minimapCtx.fill();
      minimapCtx.strokeStyle = '#fef08a';
      minimapCtx.lineWidth = 2.4;
      minimapCtx.stroke();

      const distM = Math.round(Math.hypot(tel.waypoint.x - tel.x, tel.waypoint.z - tel.z));
      wpDistBadge.textContent = `📍 ${distM}m · ${tel.waypoint.labelVi} ✕`;
      wpDistBadge.classList.remove('is-hidden');
    } else {
      wpDistBadge.classList.add('is-hidden');
    }

    // Player camera cone + chevron
    const viewAng = Math.atan2(-Math.cos(tel.cameraYaw), -Math.sin(tel.cameraYaw));
    minimapCtx.beginPath();
    minimapCtx.moveTo(plX, plZ);
    minimapCtx.arc(plX, plZ, 26, viewAng - 0.55, viewAng + 0.55);
    minimapCtx.closePath();
    minimapCtx.fillStyle = 'rgba(14, 165, 233, 0.25)';
    minimapCtx.fill();

    minimapCtx.save();
    minimapCtx.translate(plX, plZ);
    minimapCtx.rotate(Math.atan2(Math.sin(tel.rotY), Math.cos(tel.rotY)) + Math.PI / 2);
    minimapCtx.beginPath();
    minimapCtx.moveTo(0, -8);
    minimapCtx.lineTo(6, 6);
    minimapCtx.lineTo(0, 3);
    minimapCtx.lineTo(-6, 6);
    minimapCtx.closePath();
    minimapCtx.fillStyle = '#2563eb';
    minimapCtx.fill();
    minimapCtx.strokeStyle = '#ffffff';
    minimapCtx.lineWidth = 2;
    minimapCtx.stroke();
    minimapCtx.restore();

    minimapCtx.restore();

    minimapCtx.beginPath();
    minimapCtx.arc(half, half, half - 4, 0, Math.PI * 2);
    minimapCtx.strokeStyle = '#0ea5e9';
    minimapCtx.lineWidth = 4;
    minimapCtx.stroke();
  }

  function renderTopHud() {
    topHud.replaceChildren();
    const w3 = getWorldState(ctx.store);

    const leftCluster = el('div', { className: 'explore3d-hud-left' }, [
      minimapWrap,
      el('div', { className: 'explore3d-quest-cluster' }, [
        el('button', {
          type: 'button',
          className: `explore3d-drawer-toggle${questDrawerOpen ? ' is-open' : ''}`,
          textContent: questDrawerOpen ? '✕ Đóng Nhiệm vụ' : '📓 Nhiệm vụ & Khu vực',
          onClick: () => {
            questDrawerOpen = !questDrawerOpen;
            renderTopHud();
          },
        }),
        questDrawerOpen
          ? el('div', { className: 'explore3d-hud-card' }, [
              el('div', { className: 'explore3d-quest-text', textContent: getNextQuestHint(w3) }),
              el('div', { className: 'explore3d-zone-tabs' }, [
                ...SINGAPORE_OPEN_REGIONS.map((r) =>
                  el('button', {
                    type: 'button',
                    className: `explore3d-zone-pill${r.id === currentRegion.id ? ' active' : ''}`,
                    textContent: `${r.code}. ${r.shortName}`,
                    title: r.subtitleVi,
                    onClick: () => {
                      engine?.switchToRegion(r.id);
                      questDrawerOpen = false;
                      renderTopHud();
                    },
                  })
                ),
              ]),
            ])
          : null,
      ]),
    ]);

    const invItems = (w3.inventory || []).map((id) => ITEMS_3D[id]).filter(Boolean);
    const rightCluster = el('div', { className: 'explore3d-hud-right' }, [
      el('button', {
        type: 'button',
        className: `explore3d-lock-btn${isPointerLocked ? ' is-active' : ''}`,
        title: 'Bật/tắt xoay camera tự do bằng chuột (nhấn Esc để thoát)',
        textContent: isPointerLocked ? '🔓 Esc thoát chuột' : '🎯 Chuột 360°',
        onClick: () => engine?.togglePointerLock(),
      }),
      el('div', { className: 'explore3d-inventory-card' }, [
        el('span', { className: 'explore3d-inv-label', textContent: 'Túi đồ:' }),
        ...(invItems.length > 0
          ? invItems.map((it) =>
              el('span', { className: 'explore3d-inv-chip', title: `${it.nameEn} — ${it.nameVi}` }, [
                el('span', { textContent: it.icon }),
                el('span', { textContent: it.nameVi }),
              ])
            )
          : [el('span', { className: 'explore3d-inv-chip', textContent: 'Trống' })]),
      ]),
    ]);

    topHud.append(leftCluster, rightCluster);
  }

  function updateInteractButton() {
    if (!nearestObj || activeOverlay) {
      interactBtn.classList.add('is-hidden');
      return;
    }
    interactBtn.classList.remove('is-hidden');
    const actionLabel = nearestObj.kind === 'npc' ? 'Nói chuyện' : 'Xem';
    interactBtn.textContent = `[F] ${actionLabel} · ${nearestObj.shortLabel || nearestObj.label}`;
  }

  function closeOverlay() {
    stopSpeaking();
    if (activeRecognizer) {
      try { activeRecognizer.stop(); } catch {}
      activeRecognizer = null;
    }
    activeOverlay = null;
    overlayHost.replaceChildren();
    shell.classList.remove('has-overlay');
    engine?.setInputLocked(false, null);
    updateInteractButton();
  }

  function saveCustomVocabToNotebook(cv) {
    if (!cv || !cv.id || !cv.term || !cv.meaningVi) return false;
    let added = false;
    ctx.store.updateSave((draft) => {
      if (!Array.isArray(draft.customPhrasebook)) draft.customPhrasebook = [];
      if (draft.customPhrasebook.some((item) => item.id === cv.id)) return;
      const nowIso = new Date().toISOString();
      draft.customPhrasebook.push({
        id: cv.id,
        term: cv.term,
        meaningVi: cv.meaningVi,
        exampleEn: cv.exampleEn || '',
        exampleVi: cv.exampleVi || '',
        notes: 'Học từ hội thoại NPC Changi 3D',
        level: cv.level || 'A1',
        status: 'new',
        correctCount: 1,
        wrongCount: 0,
        createdAt: nowIso,
        lastSeenAt: nowIso,
      });
      added = true;
    });
    if (added) {
      playSound('correct', getSound());
      ctx.toast(`📖 Đã lưu "${cv.term}" vào Sổ tay Từ vựng!`, 'success');
    } else {
      ctx.toast(`"${cv.term}" đã có sẵn trong Sổ tay của bạn.`, 'info');
    }
    return added;
  }

  function selectConversationTopic(obj, topic) {
    let firstTime = false;
    ctx.store.updateSave((draft) => {
      if (!draft.world3d) draft.world3d = createDefaultWorld3dState();
      if (!draft.world3d.inspectedPropIds.includes(topic.id)) {
        draft.world3d.inspectedPropIds.push(topic.id);
        draft.player.xp += topic.rewardXp || 15;
        draft.player.coins += topic.rewardCoins || 10;
        firstTime = true;
      }
      collectVocab(draft, topic.vocabIds, true);
    });

    if (topic.waypointId && MAP_WAYPOINTS[topic.waypointId]) {
      engine?.setWaypoint(topic.waypointId);
      ctx.toast(`📍 Đã ghim hướng tới ${MAP_WAYPOINTS[topic.waypointId].labelVi} trên Mini-map!`, 'info');
    }

    activeOverlay = {
      kind: 'topic_reply',
      obj,
      topic,
      firstTime,
    };
    autoPlayInteractionAudio(obj.sfx || 'click', topic.answerEn);
    renderOverlay();
  }

  function startQuestDialogue(obj) {
    const firstStep = obj.dialogueSteps?.[0];
    if (!firstStep) return;
    const speakText = firstStep.question?.audioScriptEn || firstStep.lineEn || '';
    activeOverlay = {
      kind: 'dialogue',
      obj,
      steps: obj.dialogueSteps,
      stepIndex: 0,
      showVi: false,
      useFallback: Boolean(ctx.store.getState().save?.settings?.preferTypingOverVoice),
      selectedIdx: null,
      clozeText: '',
      tokensPicked: [],
      segIdx: null,
      transcript: '',
      listening: false,
      feedback: null,
    };
    autoPlayInteractionAudio(firstStep.sfx || obj.sfx || 'click', speakText);
    renderOverlay();
  }

  function awardObjectiveCompletion(obj) {
    let gainedStamp = false;
    ctx.store.updateSave((draft) => {
      if (!draft.world3d) draft.world3d = createDefaultWorld3dState();
      const firstTime = obj.completesObjective && !draft.world3d.completedObjectives.includes(obj.completesObjective);
      if (obj.completesObjective && firstTime) {
        draft.world3d.completedObjectives.push(obj.completesObjective);
        if (obj.rewardCoins) draft.player.coins += obj.rewardCoins;
        if (obj.rewardXp) draft.player.xp += obj.rewardXp;
      } else if (!obj.completesObjective && !draft.world3d.inspectedPropIds.includes(obj.id)) {
        draft.world3d.inspectedPropIds.push(obj.id);
        if (obj.rewardCoins) draft.player.coins += obj.rewardCoins;
        if (obj.rewardXp) draft.player.xp += obj.rewardXp;
      }
      if (obj.grantItem && !draft.world3d.inventory.includes(obj.grantItem)) {
        draft.world3d.inventory.push(obj.grantItem);
      }
      collectVocab(draft, obj.vocabIds, true);
      if (obj.completesObjective === 'obj_sg_mrt_ready') {
        if (!draft.progress.passportStamps.includes('stamp_sg_merlion')) {
          draft.progress.passportStamps.push('stamp_sg_merlion');
          gainedStamp = true;
        }
        if (!draft.progress.stageResults.sg_stage_1) {
          draft.progress.stageResults.sg_stage_1 = { completed: true, bestStars: 3, bestAccuracy: 1 };
        }
      }
    });

    engine?.celebrate(gainedStamp ? 4.0 : 1.6);
    renderTopHud();
    if (gainedStamp) {
      playSound('stageComplete', getSound());
      ctx.toast('🎉 Chúc mừng! Bạn đã nhận Dấu Hộ chiếu Merlion Singapore!', 'success');
    } else if (obj.completesObjective === 'obj_sg_immigration') {
      playSound('gateOpen', getSound());
      ctx.toast('🚪 Cửa kính Hải quan đã tự động trượt mở!', 'success');
    } else if (obj.grantItem && ITEMS_3D[obj.grantItem]) {
      playSound('correct', getSound());
      ctx.toast(`Đã nhận: ${ITEMS_3D[obj.grantItem].icon} ${ITEMS_3D[obj.grantItem].nameVi}`, 'success');
    }
  }

  function renderOverlay() {
    overlayHost.replaceChildren();
    shell.classList.toggle('has-overlay', Boolean(activeOverlay));
    if (!activeOverlay) {
      updateInteractButton();
      return;
    }

    const box = el('section', { className: 'rpg-overlay', role: 'dialog', 'aria-live': 'polite' });
    const obj = activeOverlay.obj;
    const w3 = getWorldState(ctx.store);
    const done = new Set(w3.completedObjectives || []);
    const customList = ctx.store.getState().save?.customPhrasebook || [];

    // 1. Info / Sign / Kiosk overlay
    if (activeOverlay.kind === 'info') {
      box.appendChild(
        el('div', { className: 'rpg-overlay-header' }, [
          el('div', {}, [
            el('div', { className: 'rpg-speaker-badge', textContent: activeOverlay.titleEn || obj.label }),
            el('div', { className: 'rpg-line-en', textContent: activeOverlay.titleVi || '' }),
          ]),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: '✕ Đóng', onClick: closeOverlay }),
        ])
      );
      box.appendChild(el('p', { style: { margin: '0', fontSize: '0.94rem', color: 'var(--text-primary)', whiteSpace: 'pre-line' }, textContent: activeOverlay.bodyEn || '' }));
      if (activeOverlay.bodyVi) {
        box.appendChild(el('p', { className: 'rpg-line-vi', style: { margin: '0' }, textContent: activeOverlay.bodyVi }));
      }
      const actions = el('div', { className: 'rpg-tools' });
      if (activeOverlay.ttsText && isTtsSupported()) {
        actions.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: '🔊 Nghe lại',
          onClick: () => speak(activeOverlay.ttsText, { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() }),
        }));
      }
      actions.appendChild(el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        textContent: 'Đã hiểu · Tiếp tục đi',
        onClick: closeOverlay,
      }));
      box.appendChild(actions);
      overlayHost.appendChild(box);
      updateInteractButton();
      return;
    }

    // 2. NPC Conversation Topic Menu (Practical Travel English!)
    if (activeOverlay.kind === 'npc_hub') {
      const hasPendingQuest = Array.isArray(obj.dialogueSteps) && obj.dialogueSteps.length > 0 && (!obj.completesObjective || !done.has(obj.completesObjective));
      box.appendChild(
        el('div', { className: 'rpg-overlay-header' }, [
          el('div', {}, [
            el('div', { className: 'rpg-speaker-badge', textContent: `${obj.roleLabelVi || 'NPC'} · ${obj.label}` }),
            el('div', { className: 'rpg-line-en', textContent: obj.greetingEn || `Hi! I'm ${obj.label}.` }),
            obj.greetingVi ? el('div', { className: 'rpg-line-vi', textContent: obj.greetingVi }) : null,
          ]),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: '✕', 'aria-label': 'Đóng hội thoại', onClick: closeOverlay }),
        ])
      );

      const choices = el('div', { className: 'rpg-options-grid' });
      if (hasPendingQuest) {
        const missingReq = obj.requiresItem && !(w3.inventory || []).includes(obj.requiresItem);
        choices.appendChild(el('button', {
          type: 'button',
          className: 'option-btn npc-quest-choice',
          textContent: missingReq
            ? `🔒 Nhiệm vụ chính (Cần lấy ${ITEMS_3D[obj.requiresItem]?.nameVi || obj.requiresItem} trước)`
            : '⭐ Thực hiện nhiệm vụ tiếng Anh chính',
          onClick: () => {
            if (missingReq) {
              autoPlayInteractionAudio('wrong', obj.missingItemTextEn || 'Please find the required item first.');
              ctx.toast(obj.missingItemTextVi || 'Hãy hoàn thành bước trước đó!', 'info');
              return;
            }
            startQuestDialogue(obj);
          },
        }));
      }

      for (const topic of obj.conversationTopics || []) {
        const asked = (w3.inspectedPropIds || []).includes(topic.id);
        choices.appendChild(el('button', {
          type: 'button',
          className: `option-btn npc-topic-choice${asked ? ' is-asked' : ''}`,
          textContent: `${asked ? '✓' : '💬'} "${topic.questionEn}" — ${topic.questionVi}`,
          onClick: () => selectConversationTopic(obj, topic),
        }));
      }

      box.appendChild(choices);
      box.appendChild(el('div', { className: 'rpg-tools' }, [
        isTtsSupported()
          ? el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              textContent: '🔊 Nghe lại lời chào',
              onClick: () => speak(obj.greetingEn || '', { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() }),
            })
          : null,
        el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: 'Đóng', onClick: closeOverlay }),
      ]));
      overlayHost.appendChild(box);
      updateInteractButton();
      return;
    }

    // 3. NPC Practical Reply Card (with Vocab, XP, Sổ tay Save & Mini-map Pin!)
    if (activeOverlay.kind === 'topic_reply') {
      const t = activeOverlay.topic;
      const wp = t.waypointId ? MAP_WAYPOINTS[t.waypointId] : null;
      const isSaved = t.customVocab && customList.some((c) => c.id === t.customVocab.id);

      box.appendChild(
        el('div', { className: 'rpg-overlay-header' }, [
          el('div', {}, [
            el('div', { className: 'rpg-speaker-badge', textContent: `${obj.roleLabelVi || 'NPC'} · ${obj.label}` }),
            el('div', { className: 'rpg-line-vi', style: { marginTop: '0', fontStyle: 'italic' }, textContent: `Bạn hỏi: "${t.questionEn}"` }),
            el('div', { className: 'rpg-line-en', textContent: t.answerEn }),
            el('div', { className: 'rpg-line-vi', textContent: t.answerVi }),
          ]),
          el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: '✕', 'aria-label': 'Đóng hội thoại', onClick: closeOverlay }),
        ])
      );

      if (t.vocabNoteVi || activeOverlay.firstTime) {
        box.appendChild(el('div', { className: 'npc-vocab-card' }, [
          activeOverlay.firstTime
            ? el('div', { className: 'npc-xp-pill', textContent: `+${t.rewardXp || 15} XP · +${t.rewardCoins || 10} Xu` })
            : null,
          t.vocabNoteVi ? el('div', { textContent: `📘 ${t.vocabNoteVi}` }) : null,
        ]));
      }

      const actions = el('div', { className: 'rpg-tools' });
      if (isTtsSupported()) {
        actions.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: '🔊 Nghe lại',
          onClick: () => speak(t.answerEn, { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() }),
        }));
      }
      if (t.customVocab) {
        actions.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: isSaved ? '✓ Đã lưu Sổ tay' : '📖 Lưu vào Sổ tay',
          disabled: isSaved,
          onClick: () => {
            saveCustomVocabToNotebook(t.customVocab);
            renderOverlay();
          },
        }));
      }
      if (wp) {
        actions.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: `📍 Ghim: ${wp.labelVi}`,
          onClick: () => {
            engine?.setWaypoint(wp.id);
            ctx.toast(`📍 Đã đánh dấu ${wp.labelVi} trên Mini-map!`, 'info');
          },
        }));
      }
      actions.appendChild(el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        textContent: '↩ Hỏi câu khác',
        onClick: () => {
          activeOverlay = { kind: 'npc_hub', obj };
          renderOverlay();
        },
      }));
      box.appendChild(actions);
      overlayHost.appendChild(box);
      updateInteractButton();
      return;
    }

    // 4. Multi-step Quiz / Quest Dialogue
    const steps = activeOverlay.steps || [];
    const step = steps[activeOverlay.stepIndex];
    if (!step) {
      closeOverlay();
      return;
    }
    const q = step.question;
    const isSpeakingMode = q.type === 'speaking' && !activeOverlay.useFallback;
    const effectiveMode = q.type === 'speaking' && activeOverlay.useFallback ? q.fallback.mode : q.type === 'listening' ? q.responseMode : q.type;

    box.appendChild(
      el('div', { className: 'rpg-overlay-header' }, [
        el('div', {}, [
          el('div', { className: 'rpg-speaker-badge', textContent: `${step.speaker} (${activeOverlay.stepIndex + 1}/${steps.length})` }),
          el('div', { className: 'rpg-line-en', textContent: step.lineEn }),
          activeOverlay.showVi ? el('div', { className: 'rpg-line-vi', textContent: step.lineVi }) : null,
        ]),
        el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: '✕', 'aria-label': 'Đóng hội thoại', onClick: closeOverlay }),
      ])
    );

    const tools = el('div', { className: 'rpg-tools' }, [
      isTtsSupported()
        ? el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            textContent: '🔊 Nghe lại',
            onClick: () => speak(q.audioScriptEn || step.lineEn, { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() }),
          })
        : null,
      isTtsSupported()
        ? el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            textContent: '🐢 0.75x',
            onClick: () => speak(q.audioScriptEn || step.lineEn, { lang: currentZone.ttsLang || 'en-SG', rate: 0.75 }),
          })
        : null,
      el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        textContent: activeOverlay.showVi ? 'Ẩn dịch' : '🌐 Dịch gợi ý',
        onClick: () => {
          activeOverlay.showVi = !activeOverlay.showVi;
          renderOverlay();
        },
      }),
    ]);
    box.appendChild(tools);
    box.appendChild(el('div', { style: { fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-primary)' }, textContent: q.promptVi || q.promptEn }));

    const locked = Boolean(activeOverlay.feedback);
    const handleSubmit = (response) => {
      if (activeOverlay.feedback) return;
      const res = evaluateQuestion(q, response);
      activeOverlay.feedback = res;
      if (res.isCorrect) {
        playSound('correct', getSound());
        ctx.store.updateSave((draft) => {
          collectVocab(draft, q.vocabIds, true);
          draft.player.coins += 10;
          draft.player.xp += 10;
        });
      } else {
        playSound('wrong', getSound());
        ctx.store.updateSave((draft) => collectVocab(draft, q.vocabIds, false));
      }
      renderOverlay();
    };

    if (isSpeakingMode) {
      box.appendChild(el('div', { className: 'banner-info', style: { fontSize: '0.92rem', fontWeight: '700' }, textContent: `🗣️ Đọc to: "${q.targetSpeechEn}"` }));
      const spkControls = el('div', { className: 'rpg-tools' });
      if (isSttSupported()) {
        spkControls.appendChild(el('button', {
          type: 'button',
          className: `btn ${activeOverlay.listening ? 'btn-danger' : 'btn-primary'} btn-sm`,
          disabled: locked,
          textContent: activeOverlay.listening ? '⏹ Dừng nghe' : '🎤 Bấm để nói',
          onClick: () => {
            if (activeOverlay.listening && activeRecognizer) {
              activeRecognizer.stop();
              activeOverlay.listening = false;
              renderOverlay();
              return;
            }
            activeOverlay.listening = true;
            renderOverlay();
            activeRecognizer = startListening({
              lang: currentZone.ttsLang || 'en-SG',
              onInterim: (text) => { activeOverlay.transcript = text; renderOverlay(); },
              onResult: (text) => { activeOverlay.listening = false; activeOverlay.transcript = text; handleSubmit({ transcript: text }); },
              onError: () => { activeOverlay.listening = false; activeOverlay.useFallback = true; renderOverlay(); },
              onEnd: () => { activeOverlay.listening = false; if (!activeOverlay.useFallback && !activeOverlay.feedback) renderOverlay(); },
            });
          },
        }));
      }
      spkControls.appendChild(el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        disabled: locked,
        textContent: '⌨️ Không tiện nói? Chuyển sang gõ phím',
        onClick: () => {
          if (activeRecognizer) { try { activeRecognizer.stop(); } catch {} activeRecognizer = null; }
          activeOverlay.listening = false;
          activeOverlay.useFallback = true;
          renderOverlay();
        },
      }));
      box.appendChild(spkControls);
    } else if (effectiveMode === 'mcq') {
      const opts = q.type === 'speaking' ? q.fallback.options : q.options;
      const grid = el('div', { className: 'rpg-options-grid' });
      (opts || []).forEach((opt, idx) => {
        grid.appendChild(el('button', {
          type: 'button',
          className: `option-btn${activeOverlay.selectedIdx === idx ? ' selected' : ''}`,
          disabled: locked,
          textContent: `${idx + 1}. ${opt.textEn}`,
          onClick: () => {
            if (locked) return;
            activeOverlay.selectedIdx = idx;
            if (q.type === 'speaking') handleSubmit({ usedFallback: true, fallbackResponse: { selectedIndex: idx } });
            else handleSubmit({ selectedIndex: idx });
          },
        }));
      });
      box.appendChild(grid);
    } else if (effectiveMode === 'cloze') {
      const swb = q.type === 'speaking' ? q.fallback.sentenceWithBlank : q.sentenceWithBlank;
      box.appendChild(el('p', { style: { margin: '0', fontWeight: '600', color: 'var(--text-primary)' }, textContent: swb }));
      if (Array.isArray(q.wordBankHint) && q.wordBankHint.length > 0 && !locked) {
        box.appendChild(el('div', { className: 'rpg-tools' }, q.wordBankHint.map((w) =>
          el('button', { type: 'button', className: 'chip', style: { cursor: 'pointer' }, textContent: w, onClick: () => { activeOverlay.clozeText = w; renderOverlay(); } })
        )));
      }
      box.appendChild(el('input', {
        type: 'text',
        className: 'cloze-input',
        placeholder: 'Gõ từ còn thiếu...',
        value: activeOverlay.clozeText || '',
        disabled: locked,
        onInput: (e) => { activeOverlay.clozeText = e.target.value; },
        onKeydown: (e) => {
          if (e.key === 'Enter' && !locked) {
            e.preventDefault();
            if (q.type === 'speaking') handleSubmit({ usedFallback: true, fallbackResponse: { text: activeOverlay.clozeText || '' } });
            else handleSubmit({ text: activeOverlay.clozeText || '' });
          }
        },
      }));
      if (!locked) {
        box.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          textContent: 'Kiểm tra',
          onClick: () => {
            if (q.type === 'speaking') handleSubmit({ usedFallback: true, fallbackResponse: { text: activeOverlay.clozeText || '' } });
            else handleSubmit({ text: activeOverlay.clozeText || '' });
          },
        }));
      }
    } else if (effectiveMode === 'sentence_builder') {
      const tokens = q.tokens || [];
      const orderKey = `${q.id || 'sb'}:${activeOverlay.retryCount || 0}`;
      if (activeOverlay.tokenOrderKey !== orderKey || !Array.isArray(activeOverlay.tokenOrder)) {
        activeOverlay.tokenOrderKey = orderKey;
        activeOverlay.tokenOrder = buildShuffledIndices(tokens);
      }
      const picked = activeOverlay.tokensPicked || [];
      box.appendChild(el('div', {
        style: { minHeight: '44px', padding: '6px', borderRadius: '10px', border: '1.5px dashed var(--border-default)', display: 'flex', flexWrap: 'wrap', gap: '6px' },
      }, picked.length > 0
        ? picked.map((origIdx, pos) => el('button', { type: 'button', className: 'btn btn-primary btn-sm', disabled: locked, textContent: tokens[origIdx], onClick: () => { activeOverlay.tokensPicked.splice(pos, 1); renderOverlay(); } }))
        : [el('span', { style: { fontSize: '0.82rem', color: 'var(--text-muted)' }, textContent: 'Chạm các từ bên dưới để ghép câu...' })]
      ));
      const poolRow = el('div', { className: 'token-pool', style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      activeOverlay.tokenOrder.forEach((origIdx) => {
        if (picked.includes(origIdx)) return;
        poolRow.appendChild(el('button', { type: 'button', className: 'btn btn-secondary btn-sm', disabled: locked, textContent: tokens[origIdx], onClick: () => { activeOverlay.tokensPicked.push(origIdx); renderOverlay(); } }));
      });
      box.appendChild(poolRow);
      if (!locked) {
        box.appendChild(el('button', { type: 'button', className: 'btn btn-primary btn-sm', disabled: picked.length === 0, textContent: 'Kiểm tra câu', onClick: () => handleSubmit({ tokens: picked.map((i) => tokens[i]) }) }));
      }
    } else if (effectiveMode === 'error_id') {
      const segRow = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      (q.segments || []).forEach((seg, idx) => {
        segRow.appendChild(el('button', { type: 'button', className: `btn btn-sm ${activeOverlay.segIdx === idx ? 'btn-primary' : 'btn-secondary'}`, disabled: locked, textContent: seg, onClick: () => { if (locked) return; activeOverlay.segIdx = idx; handleSubmit({ segmentIndex: idx }); } }));
      });
      box.appendChild(segRow);
    }

    if (activeOverlay.feedback) {
      const fb = activeOverlay.feedback;
      box.appendChild(el('div', { className: `rpg-feedback-box ${fb.isCorrect ? 'ok' : 'err'}` }, [
        el('div', { style: { fontWeight: '800' }, textContent: fb.isCorrect ? '✓ Chính xác! +10 Xu' : `Chưa đúng — Đáp án: ${fb.canonicalAnswerEn}` }),
        el('div', { textContent: q.explanationVi || '' }),
      ]));
      const isLast = activeOverlay.stepIndex >= steps.length - 1;
      box.appendChild(el('div', { className: 'rpg-tools' }, [
        !fb.isCorrect
          ? el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              textContent: 'Thử lại câu này',
              onClick: () => {
                activeOverlay.feedback = null;
                activeOverlay.selectedIdx = null;
                activeOverlay.clozeText = '';
                activeOverlay.tokensPicked = [];
                activeOverlay.retryCount = (activeOverlay.retryCount || 0) + 1;
                activeOverlay.tokenOrder = null;
                activeOverlay.segIdx = null;
                renderOverlay();
              },
            })
          : el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              textContent: isLast ? 'Hoàn thành & Nhận thưởng' : 'Câu tiếp theo →',
              onClick: () => {
                if (isLast) { awardObjectiveCompletion(obj); closeOverlay(); }
                else {
                  activeOverlay.stepIndex += 1;
                  activeOverlay.showVi = false;
                  activeOverlay.useFallback = false;
                  activeOverlay.selectedIdx = null;
                  activeOverlay.clozeText = '';
                  activeOverlay.tokensPicked = [];
                  activeOverlay.tokenOrder = null;
                  activeOverlay.tokenOrderKey = '';
                  activeOverlay.retryCount = 0;
                  activeOverlay.segIdx = null;
                  activeOverlay.transcript = '';
                  activeOverlay.feedback = null;
                  const nextStep = steps[activeOverlay.stepIndex];
                  autoPlayInteractionAudio(nextStep?.sfx || obj.sfx || 'click', nextStep?.question?.audioScriptEn || nextStep?.lineEn || '');
                  renderOverlay();
                }
              },
            }),
      ]));
    }

    overlayHost.appendChild(box);
    updateInteractButton();
  }

  function handleInteract(obj) {
    if (!obj) return;
    const w3 = getWorldState(ctx.store);
    const done = new Set(w3.completedObjectives || []);
    const inv = new Set(w3.inventory || []);

    // Props & Kiosks
    if (obj.kind === 'prop') {
      if (obj.requiresObjective && !done.has(obj.requiresObjective)) {
        activeOverlay = {
          kind: 'info', obj,
          titleEn: 'Area Locked', titleVi: 'Chưa mở khóa',
          bodyEn: 'Please complete the required objective first.',
          bodyVi: obj.lockedTextVi || 'Hãy hoàn thành nhiệm vụ trước đó nhé!',
          ttsText: 'Please complete the previous objective first.',
        };
        engine?.setInputLocked(true, obj);
        autoPlayInteractionAudio('wrong', activeOverlay.ttsText);
        renderOverlay();
        return;
      }
      if (obj.requiresItem && !inv.has(obj.requiresItem)) {
        const txt = obj.missingItemTextEn || 'Please find the required item first.';
        activeOverlay = {
          kind: 'info', obj,
          titleEn: 'Missing Item', titleVi: 'Thiếu vật phẩm cần thiết',
          bodyEn: txt,
          bodyVi: obj.missingItemTextVi || obj.lockedTextVi || 'Bạn cần nhặt vật phẩm liên quan trước!',
          ttsText: txt,
        };
        engine?.setInputLocked(true, obj);
        autoPlayInteractionAudio('wrong', txt);
        renderOverlay();
        return;
      }
      if (Array.isArray(obj.dialogueSteps) && obj.dialogueSteps.length > 0 && (!obj.completesObjective || !done.has(obj.completesObjective))) {
        engine?.setInputLocked(true, obj);
        startQuestDialogue(obj);
        return;
      }
      awardObjectiveCompletion(obj);
      const speakText = obj.ttsText || obj.bodyEn || '';
      activeOverlay = {
        kind: 'info', obj,
        titleEn: obj.titleEn || obj.label,
        titleVi: obj.titleVi || 'Thông tin khu vực',
        bodyEn: obj.bodyEn || 'Completed!',
        bodyVi: obj.bodyVi || '',
        ttsText: speakText,
      };
      engine?.setInputLocked(true, obj);
      autoPlayInteractionAudio(obj.sfx || 'paChime', speakText);
      renderOverlay();
      return;
    }

    // Living NPCs: open Travel Conversation Hub (with optional Main Quest shortcut!)
    if (Array.isArray(obj.conversationTopics) && obj.conversationTopics.length > 0) {
      activeOverlay = { kind: 'npc_hub', obj };
      engine?.setInputLocked(true, obj);
      autoPlayInteractionAudio(obj.sfx || 'click', obj.greetingEn || `Hello, I am ${obj.label}.`);
      renderOverlay();
      return;
    }

    if (Array.isArray(obj.dialogueSteps) && obj.dialogueSteps.length > 0) {
      engine?.setInputLocked(true, obj);
      startQuestDialogue(obj);
    }
  }

  engine = createWorld3DEngine({
    container: canvasHost,
    initialZone: currentZone,
    equipped: ctx.store.getState().save?.wardrobe?.equipped || {},
    getWorldState: () => getWorldState(ctx.store),
    getSoundEnabled: getSound,
    onNearestChange: (obj) => {
      nearestObj = obj;
      updateInteractButton();
    },
    onInteract: handleInteract,
    onPointerLockChange: (locked) => {
      isPointerLocked = locked;
      renderTopHud();
    },
    onAssetProgress: (doneCount, totalCount) => {
      const pct = totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 100;
      if (pct >= 100) {
        loadPill.classList.add('is-hidden');
      } else {
        loadPill.textContent = `✨ Đang tải mô hình 3D (${pct}%)...`;
      }
    },
    onTelemetry: (tel) => {
      drawMinimap(tel);
      if (tel.region && tel.region.id !== lastRegionId) {
        lastRegionId = tel.region.id;
        currentRegion = tel.region;
        regionBadge.textContent = currentRegion.shortName;
        showAreaBanner(currentRegion);
        if (questDrawerOpen) renderTopHud();
      }
    },
  });

  const labelNodes = new Map();
  engine.setLabelCallback((items) => {
    const activeIds = new Set();
    for (const item of items) {
      activeIds.add(item.id);
      let node = labelNodes.get(item.id);
      if (!node) {
        node = el('button', {
          type: 'button',
          className: 'world-label',
          onClick: (e) => {
            e.stopPropagation();
            if (!activeOverlay) handleInteract(item.obj);
          },
        });
        labelsLayer.appendChild(node);
        labelNodes.set(item.id, node);
      }
      if (!item.visible || activeOverlay) {
        node.style.display = 'none';
        continue;
      }
      node.style.display = 'inline-flex';
      node.style.transform = `translate(${Math.round(item.x)}px, ${Math.round(item.y)}px) translate(-50%, -100%)`;
      node.className = `world-label${item.isNear ? ' is-near' : ''}`;
      node.replaceChildren();
      if (item.showQuest) {
        node.appendChild(el('span', { className: 'world-label-badge', textContent: '!' }));
      }
      node.appendChild(document.createTextNode(item.label));
    }
    for (const [id, node] of labelNodes.entries()) {
      if (!activeIds.has(id)) {
        node.remove();
        labelNodes.delete(id);
      }
    }
  });

  const unsub = ctx.store.subscribe((state) => {
    engine?.updateEquipped(state.save?.wardrobe?.equipped || {});
  });

  renderTopHud();
  updateInteractButton();
  showAreaBanner(currentRegion);

  return () => {
    unsub();
    if (bannerTimeout) clearTimeout(bannerTimeout);
    window.removeEventListener('blur', resetJoy);
    closeOverlay();
    engine?.dispose();
    engine = null;
  };
}
