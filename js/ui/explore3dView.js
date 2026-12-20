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
import { getZoneById, ITEMS_3D, SINGAPORE_3D_ZONES } from '../world3d/singapore3dData.js';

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
    if (tokens[0] !== tokens[1]) {
      [order[0], order[1]] = [order[1], order[0]];
    } else {
      order.push(order.shift());
    }
  }
  return order;
}

function getWorldState(store) {
  const save = store.getState().save;
  return save.world3d || createDefaultWorld3dState();
}

function getNextQuestHint(zoneId, w3) {
  const done = new Set(w3.completedObjectives || []);
  const inv = new Set(w3.inventory || []);
  if (zoneId === 'sg_zone_airport') {
    if (!done.has('obj_sg_arrival_card')) return '1. Lại kệ bên phải lấy tờ khai SG Arrival Card.';
    if (!done.has('obj_sg_immigration')) return '2. Nói chuyện với Officer Tan để đóng dấu mở cổng.';
    if (!done.has('obj_sg_suitcase')) return '3. Đọc bảng điện tử & tới Belt 5 nhận Vali xanh.';
    if (!done.has('obj_sg_ask_mrt')) return '4. Hỏi đường tàu MRT từ Helper Siti gần lối ra.';
    return '✅ Đi qua cổng xanh phía trên để tới Ga tàu MRT!';
  }
  if (zoneId === 'sg_zone_mrt') {
    if (!done.has('obj_sg_buy_ezlink')) return '1. Lại máy bán vé màu xanh mua thẻ EZ-Link.';
    if (!done.has('obj_sg_ask_priya')) return '2. Nói chuyện với Priya để kiểm tra đường tới Marina Bay.';
    if (!done.has('obj_sg_mrt_gate')) return '3. Chạm thẻ EZ-Link tại cổng soát vé ở giữa để mở cửa.';
    return '✅ Đi sang Sân ga B (Platform B bên phải) lên tàu!';
  }
  if (zoneId === 'sg_zone_hotel') {
    if (!done.has('obj_sg_hotel_checkin')) return '1. Gặp Lễ tân Mei để nhận thẻ phòng 804 & Wi-Fi.';
    if (!done.has('obj_sg_luggage_drop')) return '2. Gửi vali cho Bellhop Raj bên phải.';
    return '✅ Đi qua cổng đèn lồng tới Khu ẩm thực Lau Pa Sat!';
  }
  if (zoneId === 'sg_zone_hawker') {
    if (!inv.has('item_chicken_rice')) return '1. Tới Quầy 1 (Uncle Lim) gọi cơm gà không cay.';
    if (!inv.has('item_sugarcane_juice')) return '2. Tới Quầy 3 (Auntie) gọi nước mía ít đường.';
    if (!done.has('obj_sg_hawker_done')) return '3. Mang cả 2 món lại Bàn số 4 cho Alex!';
    return '🎉 Đã hoàn thành toàn bộ Singapore 3D! Bạn nhận được dấu Merlion!';
  }
  return '';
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
  const initialW3 = getWorldState(ctx.store);
  let currentZone = getZoneById(initialW3.currentZoneId);
  let engine = null;
  let activeOverlay = null; // null | { kind: 'info'|'dialogue', obj, stepIndex, showVi, useFallback, selectedIdx, clozeText, tokensPicked, segIdx, transcript, listening, feedback }
  let activeRecognizer = null;
  let nearestObj = null;

  const shell = el('div', { className: 'explore3d-shell' });
  const canvasHost = el('div', { className: 'explore3d-canvas-host' });
  const labelsLayer = el('div', { className: 'world-labels-layer' });
  const topHud = el('div', { className: 'explore3d-hud-top' });
  const hintBar = el('div', {
    className: 'explore3d-hint-bar',
    textContent: 'WASD / Mũi tên hoặc chạm đất để đi · [E] / Chạm nhãn để tương tác',
  });
  const interactBtn = el('button', {
    type: 'button',
    className: 'explore3d-interact-btn is-hidden',
    textContent: '💬 Tương tác',
    onClick: () => {
      if (engine && !activeOverlay) {
        engine.triggerNearestInteract();
      }
    },
  });
  const overlayHost = el('div', {});

  // Virtual Joystick for Mobile / Touch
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
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_KNOB);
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

  shell.append(canvasHost, labelsLayer, topHud, hintBar, joystick, interactBtn, overlayHost);
  container.appendChild(shell);

  const getSound = () => ctx.store.getState().save?.settings?.soundFx ?? true;
  const getTtsRate = () => ctx.store.getState().save?.settings?.ttsRate ?? 1.0;

  function resolveTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function renderTopHud() {
    topHud.replaceChildren();
    const w3 = getWorldState(ctx.store);
    const unlockedSet = new Set(w3.unlockedZoneIds || ['sg_zone_airport']);

    const leftCard = el('div', { className: 'explore3d-hud-card' }, [
      el('div', { className: 'explore3d-zone-title' }, [
        el('span', { className: 'level-badge level-a1', textContent: 'A1' }),
        el('span', { textContent: currentZone.nameVi }),
      ]),
      el('div', { className: 'explore3d-quest-text', textContent: getNextQuestHint(currentZone.id, w3) }),
      el('div', { className: 'explore3d-zone-tabs' }, [
        ...SINGAPORE_3D_ZONES.map((z) => {
          const isUnlocked = unlockedSet.has(z.id);
          return el('button', {
            type: 'button',
            className: `explore3d-zone-pill${z.id === currentZone.id ? ' active' : ''}`,
            disabled: !isUnlocked,
            textContent: isUnlocked ? `${z.order}. ${z.nameVi.split(' ')[0] === 'Sân' ? 'Changi' : z.order === 2 ? 'MRT' : z.order === 3 ? 'Hotel' : 'Hawker'}` : `🔒 ${z.order}`,
            title: isUnlocked ? z.nameVi : `Mở khóa ${z.nameVi} bằng cách hoàn thành khu vực trước`,
            onClick: () => {
              if (!isUnlocked) return;
              switchToZone(z.id);
            },
          });
        }),
      ]),
    ]);

    const invItems = (w3.inventory || []).map((id) => ITEMS_3D[id]).filter(Boolean);
    const invCard = el('div', { className: 'explore3d-inventory-card' }, [
      el('span', { className: 'explore3d-inv-label', textContent: 'Túi đồ:' }),
      ...(invItems.length > 0
        ? invItems.map((it) =>
            el('span', { className: 'explore3d-inv-chip', title: `${it.nameEn} — ${it.nameVi}` }, [
              el('span', { textContent: it.icon }),
              el('span', { textContent: it.nameVi }),
            ])
          )
        : [el('span', { className: 'explore3d-inv-chip', textContent: 'Trống' })]),
    ]);

    topHud.append(leftCard, invCard);
  }

  function updateInteractButton() {
    if (!nearestObj || activeOverlay) {
      interactBtn.classList.add('is-hidden');
      return;
    }
    interactBtn.classList.remove('is-hidden');
    interactBtn.textContent = nearestObj.label || '💬 Tương tác';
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

  function switchToZone(zoneId) {
    const next = getZoneById(zoneId);
    closeOverlay();
    currentZone = next;
    ctx.store.updateSave((draft) => {
      if (!draft.world3d) draft.world3d = createDefaultWorld3dState();
      draft.world3d.currentZoneId = next.id;
      if (!draft.world3d.unlockedZoneIds.includes(next.id)) {
        draft.world3d.unlockedZoneIds.push(next.id);
      }
    });
    engine?.loadZone(next);
    renderTopHud();
    playSound('click', getSound());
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
      if (obj.unlocksZone && !draft.world3d.unlockedZoneIds.includes(obj.unlocksZone)) {
        draft.world3d.unlockedZoneIds.push(obj.unlocksZone);
      }
      collectVocab(draft, obj.vocabIds, true);

      if (obj.completesObjective === 'obj_sg_hawker_done') {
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
      ctx.toast('🎉 Bạn đã nhận Dấu Hộ chiếu Merlion Singapore!', 'success');
    } else if (obj.grantItem && ITEMS_3D[obj.grantItem]) {
      playSound('correct', getSound());
      ctx.toast(`Đã nhận: ${ITEMS_3D[obj.grantItem].icon} ${ITEMS_3D[obj.grantItem].nameVi}`, 'success');
    } else if (obj.unlocksZone) {
      playSound('correct', getSound());
      ctx.toast('Đã mở khóa khu vực mới!', 'success');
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
      if (activeOverlay.tipVi) {
        box.appendChild(el('div', { className: 'banner-info', style: { fontSize: '0.84rem' }, textContent: activeOverlay.tipVi }));
      }

      const actions = el('div', { className: 'rpg-tools' });
      if (activeOverlay.ttsText && isTtsSupported()) {
        actions.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: '🔊 Nghe tiếng Anh',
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

    // Multi-step NPC / Kiosk RPG English Dialogue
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
            textContent: '🔊 Nghe',
            onClick: () => speak(q.audioScriptEn || step.lineEn, { lang: currentZone.ttsLang || 'en-SG', rate: getTtsRate() }),
          })
        : null,
      isTtsSupported() && q.type === 'listening'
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
        ctx.store.updateSave((draft) => {
          collectVocab(draft, q.vocabIds, false);
        });
      }
      renderOverlay();
    };

    if (isSpeakingMode) {
      const targetLine = el('div', {
        className: 'banner-info',
        style: { fontSize: '0.92rem', fontWeight: '700' },
        textContent: `🗣️ Đọc to: "${q.targetSpeechEn}"`,
      });
      box.appendChild(targetLine);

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
              onInterim: (text) => {
                activeOverlay.transcript = text;
                renderOverlay();
              },
              onResult: (text) => {
                activeOverlay.listening = false;
                activeOverlay.transcript = text;
                handleSubmit({ transcript: text });
              },
              onError: () => {
                activeOverlay.listening = false;
                activeOverlay.useFallback = true;
                ctx.toast('Không truy cập được micro — đã chuyển sang chế độ gõ phím/chọn đáp án.', 'info');
                renderOverlay();
              },
              onEnd: () => {
                activeOverlay.listening = false;
                if (!activeOverlay.useFallback && !activeOverlay.feedback) {
                  renderOverlay();
                }
              },
            });
          },
        }));
      }
      spkControls.appendChild(el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        disabled: locked,
        textContent: '⌨️ Không tiện nói? Chuyển sang gõ phím / chọn đáp án',
        onClick: () => {
          if (activeRecognizer) {
            try { activeRecognizer.stop(); } catch {}
            activeRecognizer = null;
          }
          activeOverlay.listening = false;
          activeOverlay.useFallback = true;
          renderOverlay();
        },
      }));
      box.appendChild(spkControls);
      if (activeOverlay.transcript) {
        box.appendChild(el('div', { style: { fontSize: '0.84rem', color: 'var(--text-secondary)' }, textContent: `Nghe được: "${activeOverlay.transcript}"` }));
      }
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
            if (q.type === 'speaking') {
              handleSubmit({ usedFallback: true, fallbackResponse: { selectedIndex: idx } });
            } else {
              handleSubmit({ selectedIndex: idx });
            }
          },
        }));
      });
      box.appendChild(grid);
    } else if (effectiveMode === 'cloze') {
      const swb = q.type === 'speaking' ? q.fallback.sentenceWithBlank : q.sentenceWithBlank;
      box.appendChild(el('p', { style: { margin: '0', fontWeight: '600', color: 'var(--text-primary)' }, textContent: swb }));
      if (Array.isArray(q.wordBankHint) && q.wordBankHint.length > 0 && !locked) {
        box.appendChild(el('div', { className: 'rpg-tools' }, [
          ...q.wordBankHint.map((w) =>
            el('button', {
              type: 'button',
              className: 'chip',
              style: { cursor: 'pointer' },
              textContent: w,
              onClick: () => {
                activeOverlay.clozeText = w;
                renderOverlay();
              },
            })
          ),
        ]));
      }
      const inp = el('input', {
        type: 'text',
        className: 'cloze-input',
        placeholder: 'Gõ từ còn thiếu...',
        value: activeOverlay.clozeText || '',
        disabled: locked,
        onInput: (e) => {
          activeOverlay.clozeText = e.target.value;
        },
        onKeydown: (e) => {
          if (e.key === 'Enter' && !locked) {
            e.preventDefault();
            if (q.type === 'speaking') {
              handleSubmit({ usedFallback: true, fallbackResponse: { text: activeOverlay.clozeText || '' } });
            } else {
              handleSubmit({ text: activeOverlay.clozeText || '' });
            }
          }
        },
      });
      box.appendChild(inp);
      if (!locked) {
        box.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          textContent: 'Kiểm tra',
          onClick: () => {
            if (q.type === 'speaking') {
              handleSubmit({ usedFallback: true, fallbackResponse: { text: activeOverlay.clozeText || '' } });
            } else {
              handleSubmit({ text: activeOverlay.clozeText || '' });
            }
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
        style: {
          minHeight: '44px',
          padding: '6px',
          borderRadius: '10px',
          border: '1.5px dashed var(--border-default)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
        },
      }, picked.length > 0
        ? picked.map((origIdx, pos) =>
            el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              disabled: locked,
              textContent: tokens[origIdx],
              onClick: () => {
                activeOverlay.tokensPicked.splice(pos, 1);
                renderOverlay();
              },
            })
          )
        : [el('span', { style: { fontSize: '0.82rem', color: 'var(--text-muted)' }, textContent: 'Chạm các từ bên dưới để ghép câu...' })]
      ));
      const poolRow = el('div', { className: 'token-pool', style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      activeOverlay.tokenOrder.forEach((origIdx) => {
        if (picked.includes(origIdx)) return;
        poolRow.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          disabled: locked,
          textContent: tokens[origIdx],
          onClick: () => {
            activeOverlay.tokensPicked.push(origIdx);
            renderOverlay();
          },
        }));
      });
      box.appendChild(poolRow);
      if (!locked) {
        box.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          disabled: picked.length === 0,
          textContent: 'Kiểm tra câu',
          onClick: () => handleSubmit({ tokens: picked.map((i) => tokens[i]) }),
        }));
      }
    } else if (effectiveMode === 'error_id') {
      const segRow = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      (q.segments || []).forEach((seg, idx) => {
        segRow.appendChild(el('button', {
          type: 'button',
          className: `btn btn-sm ${activeOverlay.segIdx === idx ? 'btn-primary' : 'btn-secondary'}`,
          disabled: locked,
          textContent: seg,
          onClick: () => {
            if (locked) return;
            activeOverlay.segIdx = idx;
            handleSubmit({ segmentIndex: idx });
          },
        }));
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
                if (isLast) {
                  awardObjectiveCompletion(obj);
                  closeOverlay();
                } else {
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
    playSound('click', getSound());
    const w3 = getWorldState(ctx.store);
    const done = new Set(w3.completedObjectives || []);
    const inv = new Set(w3.inventory || []);

    if (obj.requiresObjective && !done.has(obj.requiresObjective)) {
      activeOverlay = {
        kind: 'info',
        obj,
        titleEn: 'Area Locked',
        titleVi: 'Chưa mở khóa',
        bodyEn: 'Finish the previous objective first!',
        bodyVi: obj.lockedTextVi || 'Hãy hoàn thành nhiệm vụ trước đó nhé!',
      };
      engine?.setInputLocked(true, obj);
      renderOverlay();
      return;
    }

    if (obj.requiresItem && !inv.has(obj.requiresItem)) {
      activeOverlay = {
        kind: 'info',
        obj,
        titleEn: 'Missing Item',
        titleVi: 'Thiếu vật phẩm cần thiết',
        bodyEn: obj.missingItemTextEn || 'Please find the required item first.',
        bodyVi: obj.missingItemTextVi || obj.lockedTextVi || 'Bạn cần nhặt vật phẩm liên quan trước!',
      };
      engine?.setInputLocked(true, obj);
      renderOverlay();
      return;
    }

    if (obj.kind === 'portal') {
      if (obj.unlocksZone) {
        ctx.store.updateSave((draft) => {
          if (!draft.world3d) draft.world3d = createDefaultWorld3dState();
          if (!draft.world3d.unlockedZoneIds.includes(obj.unlocksZone)) {
            draft.world3d.unlockedZoneIds.push(obj.unlocksZone);
          }
        });
      }
      switchToZone(obj.targetZoneId);
      return;
    }

    // Special finale NPC Alex at Lau Pa Sat
    if (obj.specialType === 'hawker_alex') {
      if (done.has('obj_sg_hawker_done')) {
        activeOverlay = {
          kind: 'info',
          obj,
          titleEn: 'Alex · Table 4',
          titleVi: 'Cảm ơn bạn đã dùng bữa cùng!',
          bodyEn: 'That was the best chicken rice in Singapore! Congrats on earning your Merlion Passport Stamp!',
          bodyVi: 'Bạn đã hoàn tất cả 4 khu vực 3D tại Singapore và nhận dấu Hộ chiếu Merlion!',
        };
        engine?.setInputLocked(true, obj);
        renderOverlay();
        return;
      }
      const hasRice = inv.has('item_chicken_rice');
      const hasDrink = inv.has('item_sugarcane_juice');
      if (!hasRice || !hasDrink) {
        activeOverlay = {
          kind: 'info',
          obj,
          titleEn: 'Alex · Table 4',
          titleVi: 'Nhiệm vụ gọi món cho bạn!',
          bodyEn: `Hey! I'm saving our seats here. Could you grab:\n${hasRice ? '✅' : '⬜'} 1 Roasted Chicken Rice (no chili) at Stall 1 (Left)\n${hasDrink ? '✅' : '⬜'} 1 Sugarcane Juice (less sugar) at Stall 3 (Right)`,
          bodyVi: 'Chào bạn! Mình giữ bàn số 4 nhé. Hãy tự đi bộ tới Quầy 1 (bên trái) gọi Cơm gà không cay và Quầy 3 (bên phải) gọi Nước mía ít đường giúp mình!',
          ttsText: 'Could you grab one roasted chicken rice with no chili, and one sugarcane juice with less sugar?',
        };
        engine?.setInputLocked(true, obj);
        renderOverlay();
        return;
      }
      // Ready to finish Singapore 3D!
      activeOverlay = {
        kind: 'dialogue',
        obj: { ...obj, completesObjective: 'obj_sg_hawker_done' },
        steps: [
          {
            speaker: 'Alex · Fellow Traveler',
            lineEn: 'Awesome, you got both dishes! How do we ask for the bill or say goodbye warmly?',
            lineVi: 'Tuyệt quá, bạn mua đủ cả 2 món rồi! Hoàn thành câu cuối để nhận dấu hộ chiếu Merlion nhé:',
            question: {
              id: 'sg3d_alex_final',
              type: 'mcq',
              promptEn: 'Choose the most natural reply to wrap up dinner.',
              promptVi: 'Chọn câu đáp tự nhiên nhất khi ăn xong tại hawker centre.',
              options: [
                { textEn: 'My arrival card is at Belt 3.' },
                { textEn: 'Fine 500 dollars for chicken rice!' },
                { textEn: 'No worries! Shall we pay by card and head to the Merlion?' },
                { textEn: 'Go straight and turn to left.' },
              ],
              correctIndex: 2,
              explanationVi: 'Chúc mừng bạn! Bạn đã sử dụng tiếng Anh thực tế xuyên suốt Sân bay Changi → Ga MRT → Khách sạn Marina → Khu ẩm thực Lau Pa Sat!',
              ttsText: 'No worries! Shall we pay by card and head to the Merlion?',
              vocabIds: ['v_sg_pay_by_card', 'v_sg_the_bill'],
            },
          },
        ],
        stepIndex: 0,
        showVi: false,
        useFallback: false,
        selectedIdx: null,
        clozeText: '',
        tokensPicked: [],
        segIdx: null,
        transcript: '',
        listening: false,
        feedback: null,
      };
      engine?.setInputLocked(true, obj);
      renderOverlay();
      return;
    }

    if (obj.kind === 'prop' && !obj.dialogueSteps) {
      awardObjectiveCompletion(obj);
      activeOverlay = {
        kind: 'info',
        obj,
        titleEn: obj.titleEn,
        titleVi: obj.titleVi,
        bodyEn: obj.bodyEn,
        bodyVi: obj.bodyVi,
        tipVi: obj.tipVi,
        ttsText: obj.ttsText,
      };
      engine?.setInputLocked(true, obj);
      renderOverlay();
      return;
    }

    if (obj.completesObjective && done.has(obj.completesObjective)) {
      activeOverlay = {
        kind: 'info',
        obj,
        titleEn: obj.label,
        titleVi: 'Đã hoàn thành nhiệm vụ này ✓',
        bodyEn: obj.alreadyDoneEn || 'Great job! Feel free to keep exploring.',
        bodyVi: obj.alreadyDoneVi || 'Bạn đã hoàn thành rồi, hãy tiếp tục khám phá khu vực nhé!',
      };
      engine?.setInputLocked(true, obj);
      renderOverlay();
      return;
    }

    if (Array.isArray(obj.dialogueSteps) && obj.dialogueSteps.length > 0) {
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
      engine?.setInputLocked(true, obj);
      renderOverlay();
    }
  }

  // Create 3D Engine
  engine = createWorld3DEngine({
    container: canvasHost,
    initialZone: currentZone,
    equipped: ctx.store.getState().save?.wardrobe?.equipped || {},
    theme: resolveTheme(),
    getWorldState: () => getWorldState(ctx.store),
    onNearestChange: (obj) => {
      nearestObj = obj;
      updateInteractButton();
    },
    onInteract: handleInteract,
  });

  // Attach switchToZone so zone HUD stays synced on programmatic switches
  engine.switchToZone = switchToZone;

  // Update floating 3D labels efficiently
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
            if (!activeOverlay) engine?.walkToObject(item.obj);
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

  // Sync theme & equipped cosmetics live when changed
  const unsub = ctx.store.subscribe((state) => {
    engine?.setTheme(resolveTheme());
    engine?.updateEquipped(state.save?.wardrobe?.equipped || {});
  });

  renderTopHud();
  updateInteractButton();

  return () => {
    unsub();
    window.removeEventListener('blur', resetJoy);
    closeOverlay();
    engine?.dispose();
    engine = null;
  };
}
