import { buyCosmetic, equipCosmetic } from '../engine/gameEngine.js';
import { playSound } from '../services/soundFx.js';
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

const SLOT_TABS = [
  { id: 'hat', label: 'Mũ & Tai nghe' },
  { id: 'outfit', label: 'Trang phục' },
  { id: 'accessory', label: 'Phụ kiện' },
];

const EXPRESSION_BUTTONS = [
  { id: 'neutral', label: 'Bình thường' },
  { id: 'happy', label: 'Vui vẻ' },
  { id: 'proud', label: 'Tự hào' },
  { id: 'thinking', label: 'Suy nghĩ' },
  { id: 'surprised', label: 'Ngạc nhiên' },
  { id: 'tired', label: 'Mệt mỏi' },
];

export function renderWardrobeView(container, ctx) {
  let activeSlot = 'hat';
  let previewExpression = 'happy';

  const getSoundEnabled = () => ctx.store.getState().save?.settings?.soundFx ?? true;

  function render() {
    container.replaceChildren();
    const state = ctx.store.getState();
    const { save, cosmetics, manifest } = state;
    const ownedIds = new Set(save.wardrobe?.ownedIds || []);
    const equipped = save.wardrobe?.equipped || {};
    const coins = save.player?.coins ?? 0;
    const stamps = new Set(save.progress?.passportStamps || []);

    const wrapper = el('div', { className: 'wardrobe-view', style: { display: 'grid', gap: '20px' } });

    // Top Header
    wrapper.appendChild(
      el('section', {
        className: 'card',
        style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' },
      }, [
        el('div', {}, [
          el('h1', { style: { margin: '0 0 4px' }, textContent: 'Tủ đồ Chibi & Hộ chiếu' }),
          el('p', {
            style: { margin: '0', color: 'var(--text-secondary)' },
            textContent: 'Dùng Xu Du lịch để mua trang phục mới — đồ bạn mặc sẽ hiển thị trực tiếp trên nhân vật Chibi 3D khi đi khám phá!',
          }),
        ]),
        el('div', { className: 'badge', style: { fontSize: '1rem', padding: '8px 14px' }, textContent: `🪙 ${coins} Xu Du lịch` }),
      ])
    );

    // Main Wardrobe Layout (Preview + Catalog)
    const mainGrid = el('div', {
      className: 'wardrobe-layout',
    });

    // Left: Chibi Preview + Expression Switcher
    const previewCard = el('section', {
      className: 'card',
      style: { display: 'grid', gap: '12px', justifyItems: 'center', textAlign: 'center' },
    }, [
      el('h2', { style: { margin: '0', fontSize: '1.15rem' }, textContent: 'Xem trước nhân vật' }),
      renderChibiSvg({
        equipped,
        expression: previewExpression,
        accentColor: '#10B981',
        size: 184,
      }),
      el('div', { style: { fontSize: '0.85rem', color: 'var(--text-secondary)' }, textContent: 'Thử các biểu cảm Chibi:' }),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px' } }, [
        ...EXPRESSION_BUTTONS.map((exp) =>
          el('button', {
            type: 'button',
            className: `btn btn-sm ${previewExpression === exp.id ? 'btn-primary' : 'btn-secondary'}`,
            textContent: exp.label,
            onClick: () => {
              previewExpression = exp.id;
              playSound('click', getSoundEnabled());
              render();
            },
          })
        ),
      ]),
    ]);

    // Right: Slot Tabs & Item Cards
    const catalogCol = el('section', { className: 'card', style: { display: 'grid', gap: '14px' } });

    const tabBar = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' } }, [
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
        ...SLOT_TABS.map((tab) =>
          el('button', {
            type: 'button',
            className: `btn btn-sm ${activeSlot === tab.id ? 'btn-primary' : 'btn-secondary'}`,
            textContent: tab.label,
            onClick: () => {
              activeSlot = tab.id;
              playSound('click', getSoundEnabled());
              render();
            },
          })
        ),
      ]),
      (activeSlot === 'hat' || activeSlot === 'accessory') && equipped[activeSlot]
        ? el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            textContent: 'Tháo món đang mặc',
            onClick: () => {
              const nextSave = equipCosmetic(ctx.store.getState().save, activeSlot, null);
              ctx.store.updateSave(() => nextSave);
              playSound('click', getSoundEnabled());
              render();
            },
          })
        : null,
    ]);
    catalogCol.appendChild(tabBar);

    const slotItems = (cosmetics?.items || []).filter((item) => item.slot === activeSlot);
    if (slotItems.length === 0) {
      catalogCol.appendChild(
        el('div', { className: 'banner-info', textContent: 'Không có vật phẩm nào trong danh mục này.' })
      );
    } else {
      const itemList = el('div', { className: 'wardrobe-grid' });
      for (const item of slotItems) {
        const isOwned = ownedIds.has(item.id);
        const isEquipped = equipped[item.slot] === item.id;

        const itemCard = el('div', {
          className: 'card',
          style: {
            padding: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            borderColor: isEquipped ? 'var(--brand-primary)' : undefined,
          },
        });

        const miniPreview = renderChibiSvg({
          equipped: {
            hat: item.slot === 'hat' ? item.id : null,
            outfit: item.slot === 'outfit' ? item.id : equipped.outfit || 'outfit_traveler_tee',
            accessory: item.slot === 'accessory' ? item.id : null,
          },
          expression: 'neutral',
          accentColor: item.cityOrigin === 'singapore' ? '#10B981' : '#3B82F6',
          size: 64,
        });

        const info = el('div', { style: { flex: '1 1 180px', minWidth: '0' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
            el('strong', { textContent: item.nameVi }),
            isEquipped ? el('span', { className: 'badge', textContent: 'Đang mặc' }) : null,
          ]),
          item.descriptionVi
            ? el('p', { style: { margin: '2px 0 4px', fontSize: '0.875rem', color: 'var(--text-secondary)' }, textContent: item.descriptionVi })
            : null,
          el('span', {
            style: { fontSize: '0.82rem', color: 'var(--text-muted)' },
            textContent: item.priceCoins === 0 ? 'Vật phẩm khởi đầu · Miễn phí' : `Giá: ${item.priceCoins} Xu`,
          }),
        ]);

        let actionBtn;
        if (isEquipped) {
          actionBtn = el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            disabled: item.slot === 'outfit',
            textContent: item.slot === 'outfit' ? 'Đang mặc' : 'Tháo ra',
            onClick: () => {
              if (item.slot === 'outfit') return;
              const nextSave = equipCosmetic(ctx.store.getState().save, item.slot, null);
              ctx.store.updateSave(() => nextSave);
              playSound('click', getSoundEnabled());
              render();
            },
          });
        } else if (isOwned) {
          actionBtn = el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            textContent: 'Trang bị',
            onClick: () => {
              const nextSave = equipCosmetic(ctx.store.getState().save, item.slot, item.id);
              ctx.store.updateSave(() => nextSave);
              playSound('click', getSoundEnabled());
              ctx.toast(`Đã trang bị ${item.nameVi}!`, 'success');
              render();
            },
          });
        } else {
          const canAfford = coins >= item.priceCoins;
          actionBtn = el('button', {
            type: 'button',
            className: canAfford ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm',
            textContent: `Mua (${item.priceCoins} Xu)`,
            onClick: () => {
              const res = buyCosmetic(ctx.store.getState().save, item);
              if (!res.ok) {
                playSound('wrong', getSoundEnabled());
                ctx.toast(res.errorVi || 'Bạn chưa đủ Xu để mua vật phẩm này.', 'error');
                return;
              }
              const equippedSave = equipCosmetic(res.nextSave, item.slot, item.id);
              ctx.store.updateSave(() => equippedSave);
              playSound('correct', getSoundEnabled());
              ctx.toast(`Đã mua và trang bị ${item.nameVi}!`, 'success');
              render();
            },
          });
        }

        itemCard.appendChild(el('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 220px', minWidth: '0' } }, [miniPreview, info]));
        itemCard.appendChild(actionBtn);
        itemList.appendChild(itemCard);
      }
      catalogCol.appendChild(itemList);
    }

    mainGrid.appendChild(previewCard);
    mainGrid.appendChild(catalogCol);
    wrapper.appendChild(mainGrid);

    // Passport Stamps Showcase
    const stampSection = el('section', { className: 'card', style: { display: 'grid', gap: '12px' } }, [
      el('div', {}, [
        el('h2', { style: { margin: '0 0 4px' }, textContent: 'Bộ sưu tập Dấu hộ chiếu' }),
        el('p', {
          style: { margin: '0', color: 'var(--text-secondary)' },
          textContent: 'Hoàn thành tất cả các chặng trong một thành phố để đóng dấu hộ chiếu đặc trưng.',
        }),
      ]),
    ]);

    const stampGrid = el('div', {
      className: 'stamp-grid',
    });

    const cities = manifest?.cities || [
      { cityId: 'singapore', nameVi: 'Singapore', level: 'A1', stampId: 'stamp_sg_merlion', stampNameVi: 'Dấu Merlion Singapore' },
      { cityId: 'sydney', nameVi: 'Sydney', level: 'A2', stampId: 'stamp_au_opera', stampNameVi: 'Dấu Opera Sydney' },
      { cityId: 'london', nameVi: 'London', level: 'B1', stampId: 'stamp_uk_bigben', stampNameVi: 'Dấu Big Ben London' },
      { cityId: 'new-york', nameVi: 'New York', level: 'B2', stampId: 'stamp_us_liberty', stampNameVi: 'Dấu Liberty New York' },
      { cityId: 'oxford', nameVi: 'Oxford', level: 'C1', stampId: 'stamp_uk_oxford', stampNameVi: 'Dấu Oxford' },
    ];

    for (const c of cities) {
      const unlocked = stamps.has(c.stampId);
      stampGrid.appendChild(
        el('div', {
          className: 'card',
          style: { padding: '12px', display: 'grid', justifyItems: 'center', textAlign: 'center', gap: '6px' },
        }, [
          renderPassportStampSvg(c.stampId, unlocked),
          el('strong', { style: { fontSize: '0.95rem' }, textContent: c.stampNameVi || c.nameVi }),
          el('span', {
            className: 'status-pill',
            textContent: unlocked ? 'Đã đóng dấu ✓' : 'Chưa mở khóa',
          }),
        ])
      );
    }

    stampSection.appendChild(stampGrid);
    wrapper.appendChild(stampSection);

    container.appendChild(wrapper);
  }

  render();
}
