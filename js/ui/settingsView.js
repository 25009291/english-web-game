import { getTravelerLevel } from '../engine/gameEngine.js';
import { playSound } from '../services/soundFx.js';
import { isTtsSupported, speak } from '../services/speechService.js';
import {
  createDefaultSaveData,
  decodeImportInput,
  downloadSaveJson,
  encodeBase64Save,
} from '../state/storage.js';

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
    } else if (key === 'checked') {
      node.checked = Boolean(val);
    } else if (key === 'value') {
      node.value = String(val);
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

const THEME_OPTIONS = [
  { id: 'light', label: '☀️ Sáng (Light)' },
  { id: 'dark', label: '🌙 Tối (Dark)' },
  { id: 'system', label: '💻 Theo hệ thống' },
];

export function renderSettingsView(container, ctx) {
  let syncCodeText = '';
  let importRawText = '';
  let importErrorVi = '';
  let importPreview = null;
  let showResetModal = false;
  let lastRenderedTheme = ctx.store.getState().save?.settings?.theme || 'system';
  let nameDraft = ctx.store.getState().save?.player?.name || 'Du khách';

  const getSoundEnabled = () => ctx.store.getState().save?.settings?.soundFx ?? true;

  function closeModalRoot() {
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) modalRoot.replaceChildren();
  }

  function handleValidateImport(rawText) {
    const res = decodeImportInput(rawText);
    if (!res.ok) {
      importErrorVi = res.errorVi || 'Dữ liệu nhập không hợp lệ.';
      importPreview = null;
      playSound('wrong', getSoundEnabled());
      renderImportSection();
      return;
    }
    importErrorVi = '';
    importPreview = res.data;
    playSound('click', getSoundEnabled());
    renderImportSection();
  }

  let importHost = null;

  function renderImportSection() {
    if (!importHost) return;
    importHost.replaceChildren();

    if (importErrorVi) {
      importHost.appendChild(
        el('div', { className: 'banner-error', role: 'alert', textContent: importErrorVi })
      );
    }

    if (importPreview) {
      const p = importPreview;
      const traveler = getTravelerLevel(p.player.xp);
      const vocabCount =
        Object.keys(p.phrasebook || {}).length + (p.customPhrasebook?.length || 0);

      importHost.appendChild(
        el('div', {
          className: 'card',
          style: { borderColor: 'var(--brand-primary)', display: 'grid', gap: '10px', marginTop: '10px' },
        }, [
          el('strong', { style: { color: 'var(--brand-primary)' }, textContent: 'Xem trước dữ liệu khôi phục (Hợp lệ ✓)' }),
          el('div', {
            style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', fontSize: '0.92rem' },
          }, [
            el('div', {}, [el('strong', { textContent: 'Tên: ' }), el('span', { textContent: p.player.name })]),
            el('div', {}, [el('strong', { textContent: 'Level: ' }), el('span', { textContent: `Cấp ${traveler.level} (${p.player.xp} XP)` })]),
            el('div', {}, [el('strong', { textContent: 'Xu: ' }), el('span', { textContent: `${p.player.coins} Xu` })]),
            el('div', {}, [el('strong', { textContent: 'Dấu hộ chiếu: ' }), el('span', { textContent: `${p.progress.passportStamps.length}` })]),
            el('div', {}, [el('strong', { textContent: 'Từ vựng: ' }), el('span', { textContent: `${vocabCount} từ` })]),
          ]),
          el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-ghost',
              textContent: 'Hủy',
              onClick: () => {
                importPreview = null;
                importErrorVi = '';
                renderImportSection();
              },
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-primary',
              textContent: 'Xác nhận khôi phục',
              onClick: () => {
                const restored = importPreview;
                ctx.store.updateSave(() => restored);
                ctx.applyTheme(restored.settings?.theme || 'system');
                nameDraft = restored.player?.name || 'Du khách';
                importPreview = null;
                importRawText = '';
                importErrorVi = '';
                syncCodeText = '';
                playSound('correct', restored.settings?.soundFx ?? true);
                ctx.toast('Đã khôi phục tiến độ thành công!', 'success');
                render();
              },
            }),
          ]),
        ])
      );
    }
  }

  function renderResetConfirmation() {
    closeModalRoot();
    if (!showResetModal) return;

    const modalRoot = document.getElementById('modal-root') || container;
    const backdrop = el('div', {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Xác nhận đặt lại tiến độ',
    }, [
      el('div', { className: 'card modal-dialog', style: { maxWidth: '420px', display: 'grid', gap: '12px' } }, [
        el('h2', { style: { margin: '0', color: 'var(--semantic-error)' }, textContent: 'Đặt lại toàn bộ tiến độ?' }),
        el('p', {
          style: { margin: '0', color: 'var(--text-secondary)' },
          textContent: 'Hành động này sẽ xóa toàn bộ Xu, Dấu hộ chiếu, Trang phục đã mua và Sổ tay Từ vựng trên thiết bị này.',
        }),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-ghost',
            textContent: 'Hủy',
            onClick: () => {
              showResetModal = false;
              closeModalRoot();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger',
            textContent: 'Xác nhận đặt lại',
            onClick: () => {
              const fresh = createDefaultSaveData();
              ctx.store.updateSave(() => fresh);
              ctx.applyTheme(fresh.settings.theme);
              nameDraft = fresh.player.name;
              syncCodeText = '';
              importRawText = '';
              importPreview = null;
              importErrorVi = '';
              showResetModal = false;
              closeModalRoot();
              ctx.toast('Đã đặt lại tiến độ về mặc định.', 'info');
              render();
            },
          }),
        ]),
      ]),
    ]);

    modalRoot.appendChild(backdrop);
  }

  function render() {
    container.replaceChildren();
    const save = ctx.store.getState().save;
    const settings = save.settings || {};

    const wrapper = el('div', { className: 'settings-view', style: { display: 'grid', gap: '18px' } });

    wrapper.appendChild(
      el('section', { className: 'card' }, [
        el('h1', { style: { margin: '0 0 4px' }, textContent: 'Cài đặt & Đồng bộ Tiến độ' }),
        el('p', {
          style: { margin: '0', color: 'var(--text-secondary)' },
          textContent: 'Tùy chỉnh giao diện, âm thanh và sao lưu tiến độ qua file .json hoặc mã đồng bộ Base64.',
        }),
      ])
    );

    const grid = el('div', { className: 'settings-grid' });

    // Card 1: Player Profile & Theme / Audio Preferences
    const prefsCard = el('section', { className: 'card', style: { display: 'grid', gap: '16px' } }, [
      el('h2', { style: { margin: '0', fontSize: '1.15rem' }, textContent: 'Hồ sơ & Trải nghiệm' }),
      // Player Name
      el('form', {
        style: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-end' },
        onSubmit: (e) => {
          e.preventDefault();
          const cleaned = nameDraft.trim().slice(0, 24);
          if (!cleaned) {
            ctx.toast('Tên người chơi không được để trống.', 'error');
            return;
          }
          ctx.store.updateSave((draft) => ({
            ...draft,
            player: { ...draft.player, name: cleaned },
          }));
          nameDraft = cleaned;
          playSound('correct', getSoundEnabled());
          ctx.toast('Đã cập nhật tên người chơi!', 'success');
        },
      }, [
        el('label', { style: { flex: '1 1 200px', display: 'grid', gap: '4px' } }, [
          el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Tên người chơi (tối đa 24 ký tự)' }),
          el('input', {
            type: 'text',
            className: 'cloze-input',
            maxLength: 24,
            value: nameDraft,
            style: { fontSize: '16px', minHeight: '44px' },
            onInput: (e) => { nameDraft = e.target.value; },
          }),
        ]),
        el('button', { type: 'submit', className: 'btn btn-primary', textContent: 'Lưu tên' }),
      ]),
      // Theme Selector
      el('div', { style: { display: 'grid', gap: '6px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Chế độ hiển thị (Theme)' }),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
          ...THEME_OPTIONS.map((t) =>
            el('button', {
              type: 'button',
              'data-theme-option': t.id,
              className: `btn btn-sm ${settings.theme === t.id ? 'btn-primary' : 'btn-secondary'}`,
              textContent: t.label,
              onClick: () => {
                ctx.store.updateSave((draft) => ({
                  ...draft,
                  settings: { ...draft.settings, theme: t.id },
                }));
                ctx.applyTheme(t.id);
                playSound('click', getSoundEnabled());
                render();
              },
            })
          ),
        ]),
      ]),
      // Sound FX & Prefer Typing toggles
      el('div', { style: { display: 'grid', gap: '10px' } }, [
        el('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', minHeight: '44px' } }, [
          el('input', {
            type: 'checkbox',
            checked: Boolean(settings.soundFx),
            onChange: (e) => {
              const enabled = e.target.checked;
              ctx.store.updateSave((draft) => ({
                ...draft,
                settings: { ...draft.settings, soundFx: enabled },
              }));
              if (enabled) playSound('click', true);
            },
          }),
          el('span', { textContent: 'Bật hiệu ứng âm thanh (Sound FX)' }),
        ]),
        el('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', minHeight: '44px' } }, [
          el('input', {
            type: 'checkbox',
            checked: Boolean(settings.preferTypingOverVoice),
            onChange: (e) => {
              const val = e.target.checked;
              ctx.store.updateSave((draft) => ({
                ...draft,
                settings: { ...draft.settings, preferTypingOverVoice: val },
              }));
              playSound('click', getSoundEnabled());
            },
          }),
          el('span', { textContent: 'Ưu tiên gõ phím / chọn đáp án thay giọng nói ở câu Speaking' }),
        ]),
      ]),
      // TTS Speed Slider
      el('div', { style: { display: 'grid', gap: '6px' } }, [
        el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } }, [
          el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Tốc độ đọc tiếng Anh (TTS)' }),
          el('span', { 'data-tts-rate-label': 'true', className: 'badge', textContent: `${Number(settings.ttsRate ?? 1.0).toFixed(2)}x` }),
        ]),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } }, [
          el('input', {
            type: 'range',
            min: '0.75',
            max: '1.25',
            step: '0.05',
            value: String(settings.ttsRate ?? 1.0),
            'aria-label': 'Tốc độ đọc tiếng Anh',
            style: { flex: '1 1 180px' },
            onInput: (e) => {
              const rate = Number(e.target.value);
              const lbl = container.querySelector('[data-tts-rate-label]');
              if (lbl) lbl.textContent = `${rate.toFixed(2)}x`;
              ctx.store.updateSave((draft) => ({
                ...draft,
                settings: { ...draft.settings, ttsRate: rate },
              }));
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            disabled: !isTtsSupported(),
            textContent: '🔊 Nghe thử',
            onClick: () =>
              speak('Welcome to Singapore! Enjoy your trip.', {
                lang: 'en-US',
                rate: ctx.store.getState().save?.settings?.ttsRate ?? 1.0,
              }),
          }),
        ]),
      ]),
    ]);

    // Card 2: Export / Import Progress (R4)
    const syncCard = el('section', { className: 'card', style: { display: 'grid', gap: '16px' } }, [
      el('h2', { style: { margin: '0', fontSize: '1.15rem' }, textContent: 'Xuất & Nhập tiến độ (R4)' }),
      // Export
      el('div', { style: { display: 'grid', gap: '10px' } }, [
        el('strong', { style: { fontSize: '0.95rem' }, textContent: '1. Xuất dữ liệu tiến độ' }),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            textContent: '⬇️ Tải file .json',
            onClick: () => {
              downloadSaveJson(ctx.store.getState().save);
              playSound('click', getSoundEnabled());
              ctx.toast('Đã tải xuống file tiến độ .json!', 'success');
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            textContent: '🔑 Tạo mã Base64',
            onClick: () => {
              syncCodeText = encodeBase64Save(ctx.store.getState().save);
              playSound('click', getSoundEnabled());
              render();
            },
          }),
          syncCodeText
            ? el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-sm',
                textContent: '📋 Sao chép mã',
                onClick: async () => {
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(syncCodeText);
                    } else {
                      const ta = container.querySelector('[data-sync-output]');
                      if (ta) {
                        ta.select();
                        document.execCommand('copy');
                      }
                    }
                    ctx.toast('Đã sao chép mã đồng bộ Base64!', 'success');
                  } catch (_) {
                    ctx.toast('Hãy chọn và sao chép mã trong ô bên dưới.', 'info');
                  }
                },
              })
            : null,
        ]),
        syncCodeText
          ? el('textarea', {
              className: 'cloze-input',
              'data-sync-output': 'true',
              readOnly: true,
              rows: 3,
              value: syncCodeText,
              'aria-label': 'Mã đồng bộ Base64',
              style: { fontSize: '16px', fontFamily: 'monospace', width: '100%' },
            })
          : null,
      ]),
      // Import
      el('div', { style: { display: 'grid', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--border-default)' } }, [
        el('strong', { style: { fontSize: '0.95rem' }, textContent: '2. Nhập / Khôi phục tiến độ' }),
        el('label', { style: { display: 'grid', gap: '6px' } }, [
          el('span', { style: { fontSize: '0.875rem', color: 'var(--text-secondary)' }, textContent: 'Chọn file .json từ thiết bị:' }),
          el('input', {
            type: 'file',
            accept: '.json,application/json,text/plain',
            'aria-label': 'Tải lên file tiến độ JSON',
            onChange: async (e) => {
              const inputEl = e.target;
              const file = inputEl.files?.[0];
              if (!file) return;
              try {
                const text = await file.text();
                importRawText = text;
                const ta = container.querySelector('[data-import-input]');
                if (ta) ta.value = text;
                handleValidateImport(text);
              } catch (_) {
                importErrorVi = 'Không thể đọc tệp đã chọn. Vui lòng thử lại.';
                importPreview = null;
                renderImportSection();
              } finally {
                inputEl.value = '';
              }
            },
          }),
        ]),
        el('label', { style: { display: 'grid', gap: '6px' } }, [
          el('span', { style: { fontSize: '0.875rem', color: 'var(--text-secondary)' }, textContent: 'Hoặc dán Mã đồng bộ Base64 / nội dung JSON:' }),
          el('textarea', {
            className: 'cloze-input',
            'data-import-input': 'true',
            rows: 3,
            value: importRawText,
            placeholder: 'Dán mã Base64 hoặc JSON tiến độ tại đây...',
            style: { fontSize: '16px', fontFamily: 'monospace', width: '100%' },
            onInput: (e) => {
              importRawText = e.target.value;
            },
          }),
        ]),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            textContent: '🔍 Kiểm tra & Xem trước',
            onClick: () => handleValidateImport(importRawText),
          }),
        ]),
      ]),
    ]);

    importHost = el('div', {});
    syncCard.appendChild(importHost);

    // Card 3: Danger Zone (Reset)
    const dangerCard = el('section', {
      className: 'card',
      style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' },
    }, [
      el('div', {}, [
        el('strong', { style: { color: 'var(--semantic-error)' }, textContent: 'Đặt lại tiến độ' }),
        el('p', {
          style: { margin: '2px 0 0', fontSize: '0.875rem', color: 'var(--text-secondary)' },
          textContent: 'Xóa dữ liệu cục bộ hiện tại để bắt đầu hành trình mới từ đầu.',
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-danger',
        textContent: 'Đặt lại toàn bộ tiến độ',
        onClick: () => {
          showResetModal = true;
          renderResetConfirmation();
        },
      }),
    ]);

    grid.appendChild(prefsCard);
    grid.appendChild(syncCard);
    wrapper.appendChild(grid);
    wrapper.appendChild(dangerCard);
    container.appendChild(wrapper);

    lastRenderedTheme = settings.theme || 'system';
    renderImportSection();
    renderResetConfirmation();
  }

  render();

  const unsubscribeStore = ctx.store.subscribe((nextState) => {
    const nextTheme = nextState.save?.settings?.theme || 'system';
    if (nextTheme !== lastRenderedTheme) {
      lastRenderedTheme = nextTheme;
      const themeBtns = container.querySelectorAll('[data-theme-option]');
      themeBtns.forEach((btn) => {
        const isMatch = btn.getAttribute('data-theme-option') === nextTheme;
        btn.className = `btn btn-sm ${isMatch ? 'btn-primary' : 'btn-secondary'}`;
      });
    }
  });

  return () => {
    if (typeof unsubscribeStore === 'function') {
      unsubscribeStore();
    }
    showResetModal = false;
    closeModalRoot();
  };
}
