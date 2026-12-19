import { evaluateWriteIn } from '../engine/evaluator.js';
import {
  addCustomVocab,
  deleteCustomVocab,
  recordPhrasebookReview,
} from '../engine/gameEngine.js';
import { playSound } from '../services/soundFx.js';
import { isTtsSupported, speak, stopSpeaking } from '../services/speechService.js';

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

const STATUS_LABELS = {
  review: 'Cần ôn',
  new: 'Mới',
  mastered: 'Đã thuộc',
};

const STATUS_ORDER = { review: 0, new: 1, mastered: 2 };

export function renderPhrasebookView(container, ctx) {
  let searchQuery = '';
  let filterCity = 'all';
  let filterLevel = 'all';
  let filterStatus = 'all';
  let filterSource = 'all';
  let showUncollectedCityVocab = false;

  let showAddForm = false;
  let addErrorVi = '';
  let formDraft = {
    term: '',
    meaningVi: '',
    exampleEn: '',
    exampleVi: '',
    notes: '',
    level: '',
  };

  // Review session state: null | { mode: 'flashcard' | 'writein', deck: [], index: number, flipped: boolean, writeText: string, hintRevealed: boolean, resultFeedback: null | { isCorrect, coinsAwarded, targetTerm }, correctCount: number, totalCoins: number }
  let reviewSession = null;

  const getSoundEnabled = () => ctx.store.getState().save?.settings?.soundFx ?? true;
  const getTtsRate = () => ctx.store.getState().save?.settings?.ttsRate ?? 1.0;

  function buildCombinedEntries() {
    const state = ctx.store.getState();
    const { save, citiesById, manifest } = state;
    const cityNameById = new Map((manifest?.cities || []).map((c) => [c.cityId, c.nameVi]));
    const cityLangById = new Map((manifest?.cities || []).map((c) => [c.cityId, c.defaultTtsLang]));
    const trackedMap = save.phrasebook || {};

    const items = [];

    // City vocabBank entries
    for (const [cityId, cityPack] of Object.entries(citiesById || {})) {
      for (const v of cityPack.vocabBank || []) {
        const tracked = trackedMap[v.id];
        if (!tracked && !showUncollectedCityVocab) continue;
        items.push({
          kind: 'city',
          id: v.id,
          term: v.term,
          ipa: v.ipa || '',
          partOfSpeech: v.partOfSpeech || '',
          meaningVi: v.meaningVi,
          exampleEn: v.exampleEn || '',
          exampleVi: v.exampleVi || '',
          notes: '',
          level: v.level || 'A1',
          cityId: v.cityId || cityId,
          cityLabel: cityNameById.get(v.cityId || cityId) || cityId,
          ttsLang: cityLangById.get(v.cityId || cityId) || 'en-US',
          status: tracked?.status || 'new',
          correctCount: tracked?.correctCount || 0,
          wrongCount: tracked?.wrongCount || 0,
          collected: Boolean(tracked),
        });
      }
    }

    // Custom phrasebook entries
    for (const c of save.customPhrasebook || []) {
      items.push({
        kind: 'custom',
        id: c.id,
        term: c.term,
        ipa: '',
        partOfSpeech: '',
        meaningVi: c.meaningVi,
        exampleEn: c.exampleEn || '',
        exampleVi: c.exampleVi || '',
        notes: c.notes || '',
        level: c.level || '',
        cityId: 'custom',
        cityLabel: 'Tự thêm',
        ttsLang: 'en-US',
        status: c.status || 'new',
        correctCount: c.correctCount || 0,
        wrongCount: c.wrongCount || 0,
        collected: true,
      });
    }

    // Sort: review first, then new, then mastered
    items.sort((a, b) => {
      const sa = STATUS_ORDER[a.status] ?? 9;
      const sb = STATUS_ORDER[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      return a.term.localeCompare(b.term);
    });

    return items;
  }

  function applyFilters(entries) {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterCity !== 'all' && item.cityId !== filterCity) return false;
      if (filterLevel !== 'all' && item.level !== filterLevel) return false;
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      if (filterSource === 'custom' && item.kind !== 'custom') return false;
      if (filterSource === 'city' && item.kind !== 'city') return false;
      if (q) {
        const hay = `${item.term} ${item.meaningVi} ${item.exampleEn} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function startReview(mode) {
    const all = buildCombinedEntries();
    const filtered = applyFilters(all);
    const deck = filtered.length > 0 ? filtered : all;
    if (deck.length === 0) {
      ctx.toast('Sổ tay chưa có từ vựng nào để ôn tập. Hãy chơi chặng hoặc tự thêm từ mới!', 'info');
      return;
    }
    playSound('click', getSoundEnabled());
    reviewSession = {
      mode,
      deck: [...deck].slice(0, 15),
      index: 0,
      flipped: false,
      writeText: '',
      hintRevealed: false,
      resultFeedback: null,
      correctCount: 0,
      totalCoins: 0,
    };
    renderAll();
  }

  function submitReviewOutcome(item, isCorrect) {
    const currentSave = ctx.store.getState().save;
    const res = recordPhrasebookReview(currentSave, {
      kind: item.kind,
      id: item.id,
      isCorrect,
    });
    ctx.store.updateSave(() => res.nextSave);
    playSound(isCorrect ? 'correct' : 'wrong', getSoundEnabled());

    if (isCorrect) {
      reviewSession.correctCount += 1;
      reviewSession.totalCoins += res.coinsAwarded;
    }
    if (res.coinsAwarded > 0) {
      ctx.toast(`+${res.coinsAwarded} Xu ôn tập từ vựng!`, 'success');
    }
    return res.coinsAwarded;
  }

  // Subtree mounts so typing in Search doesn't reset focus
  let listHost = null;
  let reviewHost = null;
  let addFormHost = null;
  let headerStatsHost = null;

  function renderHeaderStats() {
    if (!headerStatsHost) return;
    const all = buildCombinedEntries();
    const reviewCount = all.filter((x) => x.status === 'review').length;
    const masteredCount = all.filter((x) => x.status === 'mastered').length;
    const customCount = all.filter((x) => x.kind === 'custom').length;

    headerStatsHost.replaceChildren(
      el('span', { className: 'chip', textContent: `Tổng: ${all.length} từ` }),
      el('span', { className: 'chip', textContent: `Cần ôn: ${reviewCount}` }),
      el('span', { className: 'chip', textContent: `Đã thuộc: ${masteredCount}` }),
      el('span', { className: 'chip', textContent: `Tự thêm: ${customCount}` })
    );
  }

  function renderReviewSection() {
    if (!reviewHost) return;
    reviewHost.replaceChildren();
    if (!reviewSession) return;

    const { mode, deck, index } = reviewSession;
    if (index >= deck.length) {
      reviewHost.appendChild(
        el('section', { className: 'card summary-card', style: { display: 'grid', gap: '12px', textAlign: 'center' } }, [
          el('h2', { style: { margin: '0' }, textContent: 'Hoàn thành phiên ôn tập!' }),
          el('p', {
            style: { margin: '0', color: 'var(--text-secondary)' },
            textContent: `Bạn đã trả lời đúng ${reviewSession.correctCount}/${deck.length} thẻ và nhận được +${reviewSession.totalCoins} Xu.`,
          }),
          el('div', { style: { display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-primary',
              textContent: 'Đóng ôn tập',
              onClick: () => {
                reviewSession = null;
                renderAll();
              },
            }),
          ]),
        ])
      );
      return;
    }

    const item = deck[index];
    const card = el('section', {
      className: 'card review-card',
      style: { display: 'grid', gap: '14px', borderColor: 'var(--brand-primary)' },
    });

    card.appendChild(
      el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
          el('span', {
            className: 'badge',
            textContent: mode === 'writein' ? 'Ôn tập Gõ từ (Write-in)' : 'Ôn nhanh Flashcard',
          }),
          el('span', { style: { fontSize: '0.875rem', color: 'var(--text-secondary)' }, textContent: `Thẻ ${index + 1} / ${deck.length}` }),
        ]),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          textContent: '✕ Thoát ôn tập',
          onClick: () => {
            reviewSession = null;
            renderReviewSection();
          },
        }),
      ])
    );

    if (mode === 'flashcard') {
      card.appendChild(
        el('div', {
          style: {
            padding: '18px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-surface-subtle)',
            textAlign: 'center',
            display: 'grid',
            gap: '8px',
          },
        }, [
          el('div', { style: { fontSize: '1.4rem', fontWeight: '800' }, textContent: item.term }),
          item.ipa ? el('div', { style: { fontFamily: 'monospace', color: 'var(--text-secondary)' }, textContent: item.ipa }) : null,
          el('div', { style: { display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '4px' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              disabled: !isTtsSupported(),
              textContent: '🔊 Nghe phát âm',
              onClick: () => speak(item.term, { lang: item.ttsLang || 'en-US', rate: getTtsRate() }),
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              textContent: reviewSession.flipped ? 'Ẩn nghĩa' : 'Lật thẻ xem nghĩa',
              onClick: () => {
                reviewSession.flipped = !reviewSession.flipped;
                renderReviewSection();
              },
            }),
          ]),
          reviewSession.flipped
            ? el('div', { style: { marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-default)', display: 'grid', gap: '4px' } }, [
                el('strong', { style: { fontSize: '1.1rem', color: 'var(--brand-primary)' }, textContent: item.meaningVi }),
                item.exampleEn ? el('div', { style: { fontStyle: 'italic' }, textContent: item.exampleEn }) : null,
                item.exampleVi ? el('div', { style: { fontSize: '0.9rem', color: 'var(--text-secondary)' }, textContent: item.exampleVi }) : null,
              ])
            : null,
        ])
      );

      card.appendChild(
        el('div', { style: { display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            textContent: 'Cần ôn lại',
            onClick: () => {
              submitReviewOutcome(item, false);
              reviewSession.index += 1;
              reviewSession.flipped = false;
              renderHeaderStats();
              renderList();
              renderReviewSection();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            textContent: 'Đã nhớ (+5 Xu)',
            onClick: () => {
              submitReviewOutcome(item, true);
              reviewSession.index += 1;
              reviewSession.flipped = false;
              renderHeaderStats();
              renderList();
              renderReviewSection();
            },
          }),
        ])
      );
    } else {
      // Write-in Review Mode
      const fb = reviewSession.resultFeedback;
      card.appendChild(
        el('div', {
          style: {
            padding: '16px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-surface-subtle)',
            display: 'grid',
            gap: '8px',
          },
        }, [
          el('div', { style: { fontSize: '0.85rem', color: 'var(--text-secondary)' }, textContent: 'Nghĩa tiếng Việt — Hãy gõ từ/cụm từ tiếng Anh tương ứng:' }),
          el('strong', { style: { fontSize: '1.25rem' }, textContent: item.meaningVi }),
          item.partOfSpeech ? el('span', { className: 'chip', style: { justifySelf: 'start' }, textContent: item.partOfSpeech }) : null,
          item.exampleVi ? el('div', { style: { fontSize: '0.9rem', color: 'var(--text-secondary)' }, textContent: `Ngữ cảnh: ${item.exampleVi}` }) : null,
        ])
      );

      const handleCheckWriteIn = () => {
        if (reviewSession.resultFeedback) return;
        const evalRes = evaluateWriteIn(reviewSession.writeText, item.term);
        const coinsAwarded = submitReviewOutcome(item, evalRes.isCorrect);
        reviewSession.resultFeedback = {
          isCorrect: evalRes.isCorrect,
          coinsAwarded,
          targetTerm: item.term,
        };
        renderHeaderStats();
        renderList();
        renderReviewSection();
      };

      const input = el('input', {
        type: 'text',
        className: 'cloze-input',
        value: reviewSession.writeText,
        placeholder: 'Gõ từ hoặc cụm từ tiếng Anh...',
        autocomplete: 'off',
        autocapitalize: 'none',
        spellcheck: 'false',
        disabled: Boolean(fb),
        style: { fontSize: '16px', width: '100%', minHeight: '48px' },
        onInput: (e) => {
          reviewSession.writeText = e.target.value;
          const checkBtn = reviewHost.querySelector('[data-writein-submit]');
          if (checkBtn) checkBtn.disabled = reviewSession.writeText.trim().length === 0;
        },
        onKeydown: (e) => {
          if (e.key === 'Enter' && !fb && reviewSession.writeText.trim().length > 0) {
            e.preventDefault();
            handleCheckWriteIn();
          }
        },
      });
      card.appendChild(input);

      if (!fb) {
        const actionRow = el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              textContent: '💡 Gợi ý chữ cái đầu',
              onClick: () => {
                reviewSession.hintRevealed = true;
                renderReviewSection();
              },
            }),
            reviewSession.hintRevealed
              ? el('span', {
                  className: 'chip',
                  style: { fontFamily: 'monospace', fontWeight: '700' },
                  textContent: `${item.term.slice(0, Math.min(2, item.term.length))}... (${item.term.length} ký tự)`,
                })
              : null,
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            'data-writein-submit': 'true',
            disabled: reviewSession.writeText.trim().length === 0,
            textContent: 'Kiểm tra',
            onClick: handleCheckWriteIn,
          }),
        ]);
        card.appendChild(actionRow);
      } else {
        card.appendChild(
          el('div', {
            className: `card feedback-drawer ${fb.isCorrect ? 'correct' : 'wrong'}`,
            'aria-live': 'polite',
            style: { display: 'grid', gap: '8px' },
          }, [
            el('strong', {
              style: { color: fb.isCorrect ? 'var(--semantic-success)' : 'var(--semantic-error)' },
              textContent: fb.isCorrect
                ? `Chính xác! Đáp án: "${fb.targetTerm}"${fb.coinsAwarded > 0 ? ` (+${fb.coinsAwarded} Xu)` : ''}`
                : `Chưa đúng! Đáp án chuẩn: "${fb.targetTerm}"`,
            }),
            el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } }, [
              el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-sm',
                disabled: !isTtsSupported(),
                textContent: '🔊 Nghe phát âm',
                onClick: () => speak(item.term, { lang: item.ttsLang || 'en-US', rate: getTtsRate() }),
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-primary',
                textContent: index + 1 < deck.length ? 'Thẻ tiếp theo →' : 'Hoàn thành ôn tập',
                onClick: () => {
                  reviewSession.index += 1;
                  reviewSession.writeText = '';
                  reviewSession.hintRevealed = false;
                  reviewSession.resultFeedback = null;
                  renderReviewSection();
                },
              }),
            ]),
          ])
        );
      }
    }

    reviewHost.appendChild(card);
  }

  function renderAddForm() {
    if (!addFormHost) return;
    addFormHost.replaceChildren();
    if (!showAddForm) return;

    const form = el('form', {
      className: 'card',
      style: { display: 'grid', gap: '12px' },
      onSubmit: (e) => {
        e.preventDefault();
        const currentSave = ctx.store.getState().save;
        const res = addCustomVocab(currentSave, {
          term: formDraft.term,
          meaningVi: formDraft.meaningVi,
          exampleEn: formDraft.exampleEn,
          exampleVi: formDraft.exampleVi,
          notes: formDraft.notes,
          level: formDraft.level || undefined,
        });
        if (!res.ok) {
          addErrorVi = res.errorVi || 'Vui lòng nhập đầy đủ từ tiếng Anh và nghĩa tiếng Việt.';
          renderAddForm();
          return;
        }
        addErrorVi = '';
        ctx.store.updateSave(() => res.nextSave);
        formDraft = { term: '', meaningVi: '', exampleEn: '', exampleVi: '', notes: '', level: '' };
        showAddForm = false;
        playSound('correct', getSoundEnabled());
        ctx.toast('Đã thêm từ mới vào Sổ tay!', 'success');
        renderHeaderStats();
        renderAddForm();
        renderList();
      },
    });

    form.appendChild(el('h3', { style: { margin: '0' }, textContent: 'Thêm từ vựng / mẫu câu cá nhân' }));

    if (addErrorVi) {
      form.appendChild(el('div', { className: 'banner-error', textContent: addErrorVi }));
    }

    const grid = el('div', {
      style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' },
    }, [
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Từ / Cụm từ tiếng Anh *' }),
        el('input', {
          type: 'text',
          name: 'term',
          className: 'cloze-input',
          required: true,
          maxLength: 120,
          value: formDraft.term,
          placeholder: 'VD: boarding gate',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => { formDraft.term = e.target.value; },
        }),
      ]),
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Nghĩa tiếng Việt *' }),
        el('input', {
          type: 'text',
          name: 'meaningVi',
          className: 'cloze-input',
          required: true,
          maxLength: 200,
          value: formDraft.meaningVi,
          placeholder: 'VD: Cổng lên máy bay',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => { formDraft.meaningVi = e.target.value; },
        }),
      ]),
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Câu ví dụ tiếng Anh (tùy chọn)' }),
        el('input', {
          type: 'text',
          name: 'exampleEn',
          className: 'cloze-input',
          maxLength: 240,
          value: formDraft.exampleEn,
          placeholder: 'VD: Please go to boarding gate B4.',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => { formDraft.exampleEn = e.target.value; },
        }),
      ]),
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Nghĩa câu ví dụ (tùy chọn)' }),
        el('input', {
          type: 'text',
          name: 'exampleVi',
          className: 'cloze-input',
          maxLength: 240,
          value: formDraft.exampleVi,
          placeholder: 'VD: Vui lòng đến cổng lên máy bay B4.',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => { formDraft.exampleVi = e.target.value; },
        }),
      ]),
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Ghi chú (tùy chọn)' }),
        el('input', {
          type: 'text',
          name: 'notes',
          className: 'cloze-input',
          maxLength: 240,
          value: formDraft.notes,
          placeholder: 'VD: Dùng tại sân bay',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => { formDraft.notes = e.target.value; },
        }),
      ]),
      el('label', { style: { display: 'grid', gap: '4px' } }, [
        el('span', { style: { fontSize: '0.875rem', fontWeight: '600' }, textContent: 'Cấp độ CEFR (tùy chọn)' }),
        el('select', {
          name: 'level',
          className: 'cloze-input',
          style: { fontSize: '16px', minHeight: '44px' },
          onChange: (e) => { formDraft.level = e.target.value; },
        }, [
          el('option', { value: '', textContent: 'Không chọn' }),
          ...['A1', 'A2', 'B1', 'B2', 'C1'].map((lvl) =>
            el('option', { value: lvl, textContent: lvl, selected: formDraft.level === lvl })
          ),
        ]),
      ]),
    ]);

    form.appendChild(grid);
    form.appendChild(
      el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          textContent: 'Hủy',
          onClick: () => {
            showAddForm = false;
            addErrorVi = '';
            renderAddForm();
          },
        }),
        el('button', {
          type: 'submit',
          className: 'btn btn-primary',
          textContent: 'Lưu từ vào Sổ tay',
        }),
      ])
    );

    addFormHost.appendChild(form);
  }

  function renderList() {
    if (!listHost) return;
    listHost.replaceChildren();

    const entries = applyFilters(buildCombinedEntries());
    if (entries.length === 0) {
      listHost.appendChild(
        el('div', { className: 'card', style: { textAlign: 'center', color: 'var(--text-secondary)' } }, [
          el('p', {
            style: { margin: '0 0 8px' },
            textContent:
              'Chưa có từ vựng nào khớp bộ lọc. Hãy chơi các chặng ở Singapore hoặc bấm "+ Thêm từ mới"!',
          }),
        ])
      );
      return;
    }

    for (const item of entries) {
      const card = el('article', {
        className: 'card vocab-card',
        style: { display: 'grid', gap: '8px' },
      });

      const topRow = el('div', {
        style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' },
      }, [
        el('div', { style: { minWidth: '0', flex: '1 1 200px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
            el('strong', { style: { fontSize: '1.1rem' }, textContent: item.term }),
            item.ipa
              ? el('span', { style: { fontFamily: 'monospace', fontSize: '0.88rem', color: 'var(--text-secondary)' }, textContent: item.ipa })
              : null,
            item.partOfSpeech ? el('span', { className: 'chip', textContent: item.partOfSpeech }) : null,
          ]),
          el('div', { style: { fontWeight: '600', color: 'var(--brand-primary)', marginTop: '2px' }, textContent: item.meaningVi }),
        ]),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
          item.level
            ? el('span', { className: `level-badge level-${item.level.toLowerCase()}`, textContent: item.level })
            : null,
          el('span', {
            className: `status-pill status-${item.status}`,
            textContent: STATUS_LABELS[item.status] || item.status,
          }),
          el('span', { className: 'badge', textContent: item.cityLabel }),
        ]),
      ]);

      card.appendChild(topRow);

      if (item.exampleEn) {
        card.appendChild(
          el('div', { style: { fontSize: '0.9375rem', paddingLeft: '10px', borderLeft: '3px solid var(--border-default)' } }, [
            el('div', { textContent: item.exampleEn }),
            item.exampleVi
              ? el('div', { style: { color: 'var(--text-secondary)', fontSize: '0.875rem' }, textContent: item.exampleVi })
              : null,
          ])
        );
      }

      if (item.notes) {
        card.appendChild(
          el('div', { style: { fontSize: '0.85rem', color: 'var(--text-secondary)' }, textContent: `Ghi chú: ${item.notes}` })
        );
      }

      const footerRow = el('div', {
        style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' },
      }, [
        el('span', {
          style: { fontSize: '0.82rem', color: 'var(--text-muted)' },
          textContent: `Đúng: ${item.correctCount} · Sai: ${item.wrongCount}`,
        }),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            'aria-label': `Nghe phát âm từ ${item.term}`,
            disabled: !isTtsSupported(),
            textContent: '🔊 Nghe từ',
            onClick: () => speak(item.term, { lang: item.ttsLang || 'en-US', rate: getTtsRate() }),
          }),
          item.exampleEn
            ? el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                'aria-label': `Nghe câu ví dụ của ${item.term}`,
                disabled: !isTtsSupported(),
                textContent: '🔊 Ví dụ',
                onClick: () => speak(item.exampleEn, { lang: item.ttsLang || 'en-US', rate: getTtsRate() }),
              })
            : null,
          item.kind === 'custom'
            ? el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                textContent: 'Xóa',
                onClick: () => {
                  const next = deleteCustomVocab(ctx.store.getState().save, item.id);
                  ctx.store.updateSave(() => next);
                  playSound('click', getSoundEnabled());
                  ctx.toast('Đã xóa từ tự thêm.', 'info');
                  renderHeaderStats();
                  renderList();
                },
              })
            : null,
        ]),
      ]);

      card.appendChild(footerRow);
      listHost.appendChild(card);
    }
  }

  function renderAll() {
    container.replaceChildren();
    const wrapper = el('div', { className: 'phrasebook-view', style: { display: 'grid', gap: '16px' } });

    // Top Header + Review CTAs
    headerStatsHost = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' } });
    const headerCard = el('section', {
      className: 'card',
      style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' },
    }, [
      el('div', { style: { minWidth: '0', flex: '1 1 240px' } }, [
        el('h1', { style: { margin: '0 0 4px' }, textContent: 'Sổ tay Từ vựng & Mẫu câu' }),
        el('p', {
          style: { margin: '0', color: 'var(--text-secondary)' },
          textContent: 'Tự động lưu từ hành trình hoặc tự thêm mẫu câu mới. Ôn tập nhận +5 Xu/thẻ (tối đa 50 Xu/ngày).',
        }),
        headerStatsHost,
      ]),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          textContent: '⌨️ Ôn tập gõ từ (Write-in)',
          onClick: () => startReview('writein'),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: '🃏 Ôn nhanh Flashcard',
          onClick: () => startReview('flashcard'),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: showAddForm ? 'Đóng form thêm từ' : '➕ Thêm từ mới',
          onClick: () => {
            showAddForm = !showAddForm;
            renderAddForm();
          },
        }),
      ]),
    ]);

    wrapper.appendChild(headerCard);

    reviewHost = el('div', {});
    wrapper.appendChild(reviewHost);

    addFormHost = el('div', {});
    wrapper.appendChild(addFormHost);

    // Search & Filters Toolbar
    const state = ctx.store.getState();
    const cityOptions = (state.manifest?.cities || []).filter((c) => c.available);
    const toolbar = el('section', {
      className: 'card phrasebook-toolbar',
      style: { display: 'grid', gap: '10px' },
    }, [
      el('div', {
        style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' },
      }, [
        el('input', {
          type: 'search',
          className: 'cloze-input',
          value: searchQuery,
          placeholder: 'Tìm từ tiếng Anh hoặc nghĩa tiếng Việt...',
          'aria-label': 'Tìm kiếm từ vựng',
          style: { fontSize: '16px', minHeight: '44px' },
          onInput: (e) => {
            searchQuery = e.target.value;
            renderList();
          },
        }),
        el('select', {
          className: 'cloze-input',
          'aria-label': 'Lọc theo thành phố',
          style: { fontSize: '16px', minHeight: '44px' },
          onChange: (e) => {
            filterCity = e.target.value;
            renderList();
          },
        }, [
          el('option', { value: 'all', textContent: 'Tất cả thành phố', selected: filterCity === 'all' }),
          ...cityOptions.map((c) =>
            el('option', { value: c.cityId, textContent: c.nameVi, selected: filterCity === c.cityId })
          ),
          el('option', { value: 'custom', textContent: 'Tự thêm', selected: filterCity === 'custom' }),
        ]),
        el('select', {
          className: 'cloze-input',
          'aria-label': 'Lọc theo cấp độ CEFR',
          style: { fontSize: '16px', minHeight: '44px' },
          onChange: (e) => {
            filterLevel = e.target.value;
            renderList();
          },
        }, [
          el('option', { value: 'all', textContent: 'Tất cả cấp độ', selected: filterLevel === 'all' }),
          ...['A1', 'A2', 'B1', 'B2', 'C1'].map((lvl) =>
            el('option', { value: lvl, textContent: lvl, selected: filterLevel === lvl })
          ),
        ]),
        el('select', {
          className: 'cloze-input',
          'aria-label': 'Lọc theo trạng thái nhớ',
          style: { fontSize: '16px', minHeight: '44px' },
          onChange: (e) => {
            filterStatus = e.target.value;
            renderList();
          },
        }, [
          el('option', { value: 'all', textContent: 'Tất cả trạng thái', selected: filterStatus === 'all' }),
          el('option', { value: 'review', textContent: 'Cần ôn', selected: filterStatus === 'review' }),
          el('option', { value: 'new', textContent: 'Mới', selected: filterStatus === 'new' }),
          el('option', { value: 'mastered', textContent: 'Đã thuộc', selected: filterStatus === 'mastered' }),
        ]),
        el('select', {
          className: 'cloze-input',
          'aria-label': 'Lọc theo nguồn từ vựng',
          style: { fontSize: '16px', minHeight: '44px' },
          onChange: (e) => {
            filterSource = e.target.value;
            renderList();
          },
        }, [
          el('option', { value: 'all', textContent: 'Tất cả nguồn', selected: filterSource === 'all' }),
          el('option', { value: 'city', textContent: 'Từ hành trình', selected: filterSource === 'city' }),
          el('option', { value: 'custom', textContent: 'Tự thêm', selected: filterSource === 'custom' }),
        ]),
      ]),
      el('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', minHeight: '44px' } }, [
        el('input', {
          type: 'checkbox',
          checked: showUncollectedCityVocab,
          onChange: (e) => {
            showUncollectedCityVocab = e.target.checked;
            renderHeaderStats();
            renderList();
          },
        }),
        el('span', { textContent: 'Hiện cả từ vựng Singapore chưa gặp trong chặng chơi' }),
      ]),
    ]);

    wrapper.appendChild(toolbar);

    listHost = el('div', { className: 'phrasebook-list' });
    wrapper.appendChild(listHost);
    container.appendChild(wrapper);

    renderHeaderStats();
    renderReviewSection();
    renderAddForm();
    renderList();
  }

  renderAll();

  return () => {
    stopSpeaking();
  };
}
