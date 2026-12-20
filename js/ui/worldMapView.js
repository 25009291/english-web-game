import { getTravelerLevel, isCityUnlocked } from '../engine/gameEngine.js';
import { playSound } from '../services/soundFx.js';
import { createDefaultWorld3dState } from '../state/storage.js';
import { SINGAPORE_3D_ZONES } from '../world3d/singapore3dData.js';
import { renderChibiSvg, renderPassportStampSvg } from './chibiRenderer.js';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') {
      node.className = val;
    } else if (key === 'textContent') {
      node.textContent = val;
    } else if (key === 'style' && typeof val === 'object') {
      Object.assign(node.style, val);
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'disabled' && val === true) {
      node.disabled = true;
    } else {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

const THEME_LABELS_VI = {
  airport: 'Sân bay & Nhập cảnh',
  transit: 'Tàu MRT & Chỉ đường',
  hotel: 'Khách sạn & Lưu trú',
  restaurant: 'Ẩm thực & Gọi món',
  shopping: 'Mua sắm',
  hospital: 'Y tế & Sự cố',
  conference: 'Hội thảo & Giao lưu',
  street: 'Đường phố',
};

function renderStarsText(bestStars) {
  const filled = Math.max(0, Math.min(3, Number(bestStars) || 0));
  return '★'.repeat(filled) + '☆'.repeat(3 - filled);
}

export function renderWorldMapView(container, ctx) {
  container.replaceChildren();

  const state = ctx.store.getState();
  const { save, manifest, citiesById } = state;
  const cities = Array.isArray(manifest?.cities) ? [...manifest.cities].sort((a, b) => a.order - b.order) : [];
  const traveler = getTravelerLevel(save.player.xp);
  const soundEnabled = save.settings?.soundFx ?? true;
  const stamps = save.progress?.passportStamps ?? [];
  const stageResults = save.progress?.stageResults ?? {};

  const wrapper = el('div', { className: 'world-map-view', style: { display: 'grid', gap: '20px' } });

  // Hero Passport Banner
  const heroCard = el('section', {
    className: 'card world-hero-card',
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '16px',
    },
  });

  const heroLeft = el('div', { style: { display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 260px', minWidth: '0' } }, [
    el('div', { style: { flexShrink: '0' } }, [
      renderChibiSvg({
        equipped: save.wardrobe?.equipped,
        expression: stamps.length > 0 ? 'proud' : 'happy',
        accentColor: '#10B981',
        size: 104,
      }),
    ]),
    el('div', { style: { minWidth: '0' } }, [
      el('div', { className: 'badge', textContent: `Hộ chiếu của ${save.player.name}` }),
      el('h1', { style: { margin: '6px 0 4px' }, textContent: 'Bản đồ Hành trình Thế giới' }),
      el('p', {
        style: { margin: '0', color: 'var(--text-secondary)' },
        textContent: `Cấp ${traveler.level}: ${traveler.titleVi} · ${save.player.xp} XP · ${stamps.length} dấu hộ chiếu`,
      }),
    ]),
  ]);

  const heroActions = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
    el('button', {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      textContent: '🎮 Vào Thế giới 3D',
      onClick: () => {
        playSound('click', soundEnabled);
        ctx.navigate('explore');
      },
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      textContent: 'Sổ tay Từ vựng',
      onClick: () => {
        playSound('click', soundEnabled);
        ctx.navigate('phrasebook');
      },
    }),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary btn-sm',
      textContent: 'Tủ đồ & Hộ chiếu',
      onClick: () => {
        playSound('click', soundEnabled);
        ctx.navigate('wardrobe');
      },
    }),
  ]);

  heroCard.appendChild(heroLeft);
  heroCard.appendChild(heroActions);
  wrapper.appendChild(heroCard);

  if (cities.length === 0) {
    wrapper.appendChild(
      el('div', { className: 'card banner-error', textContent: 'Không tải được danh sách thành phố từ manifest.' })
    );
    container.appendChild(wrapper);
    return;
  }

  const cityGrid = el('div', { className: 'city-grid' });

  for (const cityMeta of cities) {
    const levelClass = `level-${String(cityMeta.level || 'a1').toLowerCase()}`;
    const isPlayable = Boolean(cityMeta.available && !cityMeta.comingSoon);
    const unlocked = isPlayable && isCityUnlocked(save, manifest, cityMeta);
    const cityPack = isPlayable ? citiesById?.[cityMeta.cityId] : null;
    const hasStamp = stamps.includes(cityMeta.stampId);

    const card = el('article', {
      className: `card city-card${!isPlayable || !unlocked ? ' locked' : ''}`,
      style: {
        borderTop: `4px solid ${cityMeta.accentColor || 'var(--brand-primary)'}`,
        display: 'grid',
        gap: '14px',
      },
    });

    // City Header
    const cityHeader = el('div', {
      style: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '12px',
        flexWrap: 'wrap',
      },
    });

    const titleGroup = el('div', { style: { minWidth: '0', flex: '1 1 200px' } }, [
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' } }, [
        el('span', { className: `level-badge ${levelClass}`, textContent: `CEFR ${cityMeta.level}` }),
        isPlayable
          ? el('span', {
              className: 'status-pill',
              textContent: hasStamp
                ? 'Đã đóng dấu Hộ chiếu ✓'
                : unlocked
                  ? 'Đang mở khóa'
                  : 'Chưa mở khóa 🔒',
            })
          : el('span', { className: 'status-pill', textContent: 'Sắp ra mắt · Mở khóa sau' }),
      ]),
      el('h2', { style: { margin: '0 0 4px' }, textContent: `${cityMeta.order}. ${cityMeta.nameVi}` }),
      el('p', {
        style: { margin: '0', color: 'var(--text-secondary)' },
        textContent: cityMeta.taglineVi || cityMeta.countryEn,
      }),
    ]);

    const stampBox = el('div', { style: { flexShrink: '0', transform: 'scale(0.82)', transformOrigin: 'top right' } }, [
      renderPassportStampSvg(cityMeta.stampId, hasStamp),
    ]);

    cityHeader.appendChild(titleGroup);
    cityHeader.appendChild(stampBox);
    card.appendChild(cityHeader);

    if (cityMeta.cityId === 'singapore') {
      const w3 = save.world3d || createDefaultWorld3dState();
      const unlockedZones = new Set(w3.unlockedZoneIds || ['sg_zone_airport']);
      const zoneList = el('div', { className: 'stage-list' });
      for (const zone of SINGAPORE_3D_ZONES) {
        const zUnlocked = unlockedZones.has(zone.id);
        const enterZone = () => {
          if (!zUnlocked) return;
          playSound('click', soundEnabled);
          ctx.store.updateSave((draft) => {
            if (!draft.world3d) draft.world3d = createDefaultWorld3dState();
            draft.world3d.currentZoneId = zone.id;
          });
          ctx.navigate('explore');
        };
        zoneList.appendChild(
          el('div', {
            className: `stage-node${zUnlocked ? ' completed' : ''}`,
            style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' },
          }, [
            el('div', { style: { minWidth: '0', flex: '1 1 220px' } }, [
              el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' } }, [
                el('span', { className: 'badge', textContent: `Khu vực 3D ${zone.order}` }),
                el('span', { className: 'chip', textContent: zone.theme }),
              ]),
              el('h3', { style: { margin: '2px 0' }, textContent: zone.nameVi }),
              el('p', { style: { margin: '0', fontSize: '0.875rem', color: 'var(--text-secondary)' }, textContent: zone.subtitleVi }),
            ]),
            el('button', {
              type: 'button',
              className: zUnlocked ? 'btn btn-primary' : 'btn btn-ghost btn-sm',
              disabled: !zUnlocked,
              textContent: zUnlocked ? '🎮 Khám phá 3D' : '🔒 Khóa',
              onClick: enterZone,
            }),
          ])
        );
      }
      card.appendChild(zoneList);
    } else if (isPlayable && cityPack && Array.isArray(cityPack.stages)) {
      const stages = [...cityPack.stages].sort((a, b) => a.order - b.order);
      const completedCount = stages.filter((s) => stageResults[s.id]?.completed).length;
      const pct = stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 0;

      if (!unlocked && cityMeta.unlockRequirement?.previousCityId) {
        const prevCityMeta = cities.find((c) => c.cityId === cityMeta.unlockRequirement.previousCityId);
        const prevName = prevCityMeta?.nameVi || cityMeta.unlockRequirement.previousCityId;
        const minReq = cityMeta.unlockRequirement.minCompletedStages || 3;
        card.appendChild(
          el('div', {
            className: 'banner-info',
            textContent: `🔒 Hoàn thành ít nhất ${minReq} chặng tại ${prevName} để mở khóa ${cityMeta.nameVi}.`,
          })
        );
      }

      // Progress bar
      card.appendChild(
        el('div', { style: { display: 'grid', gap: '6px' } }, [
          el('div', {
            style: { display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', color: 'var(--text-secondary)' },
          }, [
            el('span', { textContent: `Tiến độ thành phố: ${completedCount}/${stages.length} chặng` }),
            el('span', { textContent: `${pct}%` }),
          ]),
          el('div', { className: 'progress-bar' }, [
            el('div', { className: 'progress-fill', style: { width: `${pct}%` } }),
          ]),
        ])
      );

      // Stage Nodes
      const stageList = el('div', { className: 'stage-list' });
      for (const stage of stages) {
        const res = stageResults[stage.id];
        const isDone = Boolean(res?.completed);
        const starsText = renderStarsText(res?.bestStars || 0);
        const accPct = res?.bestAccuracy != null ? `${Math.round(res.bestAccuracy * 100)}%` : 'Chưa chơi';
        const themeVi = THEME_LABELS_VI[stage.sceneTheme] || stage.sceneTheme;

        const openStage = () => {
          if (!unlocked) return;
          playSound('click', soundEnabled);
          ctx.navigate('stage', { cityId: cityMeta.cityId, stageId: stage.id });
        };

        const node = el('div', {
          className: `stage-node${isDone ? ' completed' : ''}`,
          role: unlocked ? 'button' : undefined,
          tabindex: unlocked ? '0' : undefined,
          style: {
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            cursor: unlocked ? 'pointer' : 'default',
          },
          onClick: openStage,
          onKeydown: (e) => {
            if (!unlocked) return;
            if (e.target.tagName === 'BUTTON') return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openStage();
            }
          },
        });

        const nodeInfo = el('div', { style: { minWidth: '0', flex: '1 1 220px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' } }, [
            el('span', { className: 'badge', textContent: `Chặng ${stage.order}` }),
            stage.isBossStage
              ? el('span', {
                  className: 'badge',
                  style: { backgroundColor: 'var(--brand-accent)', color: '#111827' },
                  textContent: 'Chặng Boss',
                })
              : null,
            el('span', { className: 'chip', textContent: themeVi }),
          ]),
          el('h3', { style: { margin: '2px 0' }, textContent: stage.titleVi }),
          el('p', {
            style: { margin: '0 0 6px', fontSize: '0.875rem', color: 'var(--text-secondary)' },
            textContent: `${stage.titleEn} · ${stage.questions?.length || 0} câu hỏi · +${stage.rewardCoins ?? 50} Xu`,
          }),
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.875rem' } }, [
            el('span', {
              style: { color: 'var(--brand-accent)', fontWeight: '700', letterSpacing: '1px' },
              'aria-label': `Đạt ${res?.bestStars || 0} trên 3 sao`,
              textContent: starsText,
            }),
            el('span', {
              style: { color: 'var(--text-secondary)' },
              textContent: isDone ? `Chính xác cao nhất: ${accPct}` : 'Chưa hoàn thành',
            }),
          ]),
        ]);

        const playBtn = el('button', {
          type: 'button',
          className: isDone ? 'btn btn-secondary' : 'btn btn-primary',
          textContent: isDone ? 'Chơi lại' : 'Chơi ngay',
          disabled: !unlocked,
          onClick: (e) => {
            e.stopPropagation();
            openStage();
          },
        });

        node.appendChild(nodeInfo);
        node.appendChild(playBtn);
        stageList.appendChild(node);
      }

      card.appendChild(stageList);
    } else if (isPlayable && !cityPack) {
      card.appendChild(
        el('div', { className: 'banner-info', textContent: 'Đang tải dữ liệu các chặng của thành phố...' })
      );
    } else {
      card.appendChild(
        el('div', {
          style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' },
        }, [
          el('span', {
            style: { fontSize: '0.9rem', color: 'var(--text-muted)' },
            textContent: `Đang nâng cấp lên Thế giới Phiêu lưu 3D (${cityMeta.level}) — mở sau khi duyệt Singapore 3D.`,
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            disabled: true,
            textContent: 'Sắp ra mắt',
          }),
        ])
      );
    }

    cityGrid.appendChild(card);
  }

  wrapper.appendChild(cityGrid);
  container.appendChild(wrapper);
}
