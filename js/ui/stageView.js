import { evaluateQuestion, normalizeText } from '../engine/evaluator.js';
import {
  MAX_CONFIDENCE,
  createStageSession,
  getComboMultiplier,
  submitStageAnswer,
} from '../engine/gameEngine.js';
import { loadCity } from '../services/dataLoader.js';
import { playSound } from '../services/soundFx.js';
import {
  isSttSupported,
  isTtsSupported,
  speak,
  startListening,
  stopSpeaking,
} from '../services/speechService.js';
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

const QUESTION_TYPE_LABELS_VI = {
  mcq: 'Trắc nghiệm',
  cloze: 'Điền từ',
  sentence_builder: 'Xếp câu',
  error_id: 'Tìm lỗi',
  listening: 'Nghe hiểu',
  speaking: 'Luyện nói',
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildShuffledTokens(question) {
  const rawTokens = Array.isArray(question.tokens) ? question.tokens : [];
  const indexed = rawTokens.map((text, idx) => ({ origIndex: idx, text }));
  if (indexed.length <= 1) return indexed;

  // Deterministic Fisher-Yates seeded by question.id
  const arr = [...indexed];
  let seed = hashSeed(String(question.id || 'sb'));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }

  // Ensure shuffled order doesn't accidentally match acceptedSentences[0]
  const canonical = normalizeText(question.acceptedSentences?.[0] || '');
  const joined = normalizeText(arr.map((t) => t.text).join(' '));
  if (joined === canonical && arr.length > 1) {
    const first = arr.shift();
    arr.push(first);
  }
  return arr;
}

function renderPromptWithBlank(sentenceWithBlank) {
  const parts = String(sentenceWithBlank || '').split('___');
  const p = el('p', {
    className: 'cloze-sentence',
    style: { fontSize: '1.125rem', fontWeight: '600', lineHeight: '1.6', margin: '0 0 12px' },
  });
  parts.forEach((part, idx) => {
    p.appendChild(document.createTextNode(part));
    if (idx < parts.length - 1) {
      p.appendChild(
        el('span', {
          className: 'badge',
          style: {
            margin: '0 4px',
            borderBottom: '2px dashed var(--brand-primary)',
            backgroundColor: 'var(--bg-surface-subtle)',
            color: 'var(--brand-primary)',
            fontWeight: '700',
          },
          textContent: '_____',
        })
      );
    }
  });
  return p;
}

export function renderStageView(container, ctx) {
  let disposed = false;
  let activeStt = null;

  const stopActiveAudio = () => {
    stopSpeaking();
    if (activeStt) {
      try {
        activeStt.stop();
      } catch (_) {
        // Ignore stop errors
      }
      activeStt = null;
    }
  };

  let state = ctx.store.getState();
  const cityId = state.route?.cityId || 'singapore';
  let city = state.citiesById?.[cityId] || null;

  // Per-view interactive state
  let session = null;
  let stage = null;
  let vocabById = new Map();

  // Question-level UI state
  let expression = 'neutral';
  let showTranslation = false;
  let selectedIndex = null; // mcq, listening/mcq, speaking-fallback-mcq
  let clozeText = ''; // cloze, listening/cloze, speaking-fallback-cloze
  let clozeHintCount = 0;
  let displayTokens = []; // sentence_builder
  let selectedTokenIndices = []; // sentence_builder (indices into displayTokens)
  let selectedSegmentIndex = null; // error_id
  let isAudioPlaying = false;
  let speakingMode = 'voice'; // 'voice' | 'fallback'
  let speakingBannerVi = '';
  let isRecording = false;
  let voiceTranscript = '';
  let submittedState = null; // { evalResult, result, question }
  let showingRestRetry = false;
  let showingSummary = false;
  let finalSummary = null;

  const getSoundEnabled = () => ctx.store.getState().save?.settings?.soundFx ?? true;
  const getTtsRate = () => ctx.store.getState().save?.settings?.ttsRate ?? 1.0;

  function initQuestionState(q) {
    stopActiveAudio();
    isAudioPlaying = false;
    isRecording = false;
    expression = 'neutral';
    showTranslation = false;
    selectedIndex = null;
    clozeText = '';
    clozeHintCount = 0;
    selectedTokenIndices = [];
    selectedSegmentIndex = null;
    voiceTranscript = '';
    submittedState = null;

    if (q?.type === 'sentence_builder') {
      displayTokens = buildShuffledTokens(q);
    } else {
      displayTokens = [];
    }

    if (q?.type === 'speaking') {
      const sttOk = isSttSupported();
      const preferTyping = Boolean(ctx.store.getState().save?.settings?.preferTypingOverVoice);
      if (!sttOk || preferTyping) {
        speakingMode = 'fallback';
        speakingBannerVi = !sttOk
          ? 'Trình duyệt này chưa hỗ trợ Micro nhận diện giọng nói. Đã chuyển sẵn sang chế độ gõ phím / chọn đáp án.'
          : 'Bạn đang bật ưu tiên gõ phím thay giọng nói trong Cài đặt.';
      } else {
        speakingMode = 'voice';
        speakingBannerVi = '';
      }
    } else {
      speakingMode = 'voice';
      speakingBannerVi = '';
    }
  }

  function startSession(targetCity, targetStage) {
    city = targetCity;
    stage = targetStage;
    vocabById = new Map((city.vocabBank || []).map((v) => [v.id, v]));
    session = createStageSession(city, stage);
    showingRestRetry = false;
    showingSummary = false;
    finalSummary = null;
    initQuestionState(stage.questions[0]);
    render();
  }

  async function speakText(text, lang, rateOverride) {
    if (!text || disposed) return;
    const rate = rateOverride ?? getTtsRate();
    isAudioPlaying = true;
    render();
    try {
      await speak(text, { lang: lang || city?.defaultTtsLang || 'en-US', rate });
    } finally {
      if (!disposed) {
        isAudioPlaying = false;
        render();
      }
    }
  }

  function getActiveSubMode(q) {
    if (q.type === 'mcq') return 'mcq';
    if (q.type === 'cloze') return 'cloze';
    if (q.type === 'sentence_builder') return 'sentence_builder';
    if (q.type === 'error_id') return 'error_id';
    if (q.type === 'listening') return q.responseMode === 'cloze' ? 'cloze' : 'mcq';
    if (q.type === 'speaking') {
      if (speakingMode === 'voice') return 'voice';
      return q.fallback?.mode === 'cloze' ? 'cloze' : 'mcq';
    }
    return 'mcq';
  }

  function canSubmitCurrent(q) {
    if (!q || submittedState) return false;
    const subMode = getActiveSubMode(q);
    if (subMode === 'mcq') return selectedIndex !== null;
    if (subMode === 'cloze') return clozeText.trim().length > 0;
    if (subMode === 'sentence_builder') return selectedTokenIndices.length > 0;
    if (subMode === 'error_id') return selectedSegmentIndex !== null;
    if (subMode === 'voice') return voiceTranscript.trim().length > 0;
    return false;
  }

  function handleSubmit() {
    if (!stage || !session || submittedState) return;
    const q = stage.questions[session.currentIndex];
    if (!canSubmitCurrent(q)) return;

    stopActiveAudio();
    isRecording = false;
    isAudioPlaying = false;

    let userResponse;
    if (q.type === 'mcq') {
      userResponse = { selectedIndex };
    } else if (q.type === 'cloze') {
      userResponse = { text: clozeText };
    } else if (q.type === 'sentence_builder') {
      userResponse = { tokens: selectedTokenIndices.map((idx) => displayTokens[idx].text) };
    } else if (q.type === 'error_id') {
      userResponse = { segmentIndex: selectedSegmentIndex };
    } else if (q.type === 'listening') {
      userResponse = q.responseMode === 'cloze' ? { text: clozeText } : { selectedIndex };
    } else if (q.type === 'speaking') {
      if (speakingMode === 'voice') {
        userResponse = { transcript: voiceTranscript, usedFallback: false };
      } else {
        userResponse = {
          usedFallback: true,
          fallbackResponse:
            q.fallback?.mode === 'cloze' ? { text: clozeText } : { selectedIndex },
        };
      }
    }

    const evalResult = evaluateQuestion(q, userResponse);
    const currentSave = ctx.store.getState().save;
    const result = submitStageAnswer(currentSave, session, city, stage, q, evalResult);

    // Persist immediately on every answered question
    ctx.store.updateSave(() => result.nextSave);
    session = result.nextSession;

    playSound(evalResult.isCorrect ? 'correct' : 'wrong', getSoundEnabled());

    if (session.confidence <= 0 || session.status === 'rest_retry') {
      expression = 'tired';
    } else if (evalResult.isCorrect) {
      expression = session.combo >= 3 || result.stageCompletedNow ? 'proud' : 'happy';
    } else {
      expression = 'surprised';
    }

    submittedState = { evalResult, result, question: q };
    if (result.stageCompletedNow) {
      finalSummary = result.summary;
    }

    render();
  }

  function handleNextOrFinish() {
    if (!submittedState) return;
    playSound('click', getSoundEnabled());

    if (submittedState.result.stageCompletedNow) {
      showingSummary = true;
      expression = 'proud';
      playSound('victory', getSoundEnabled());
      render();
      return;
    }

    if (session.status === 'rest_retry' || session.confidence <= 0) {
      showingRestRetry = true;
      expression = 'tired';
      render();
      return;
    }

    session.currentIndex += 1;
    initQuestionState(stage.questions[session.currentIndex]);
    render();
  }

  function toggleRecording(q) {
    if (submittedState) return;
    if (isRecording && activeStt) {
      const prevStt = activeStt;
      activeStt = null;
      isRecording = false;
      try {
        prevStt.stop();
      } catch (_) {
        // Ignore stop errors
      }
      render();
      return;
    }

    stopSpeaking();
    isRecording = true;
    expression = 'thinking';
    speakingBannerVi = '';
    render();

    let sttCancelled = false;
    const ctrl = startListening({
      lang: q.ttsLang || city?.defaultTtsLang || 'en-US',
      onInterim: (text) => {
        if (disposed || sttCancelled || speakingMode === 'fallback') return;
        voiceTranscript = text;
        const transcriptNode = container.querySelector('[data-voice-transcript]');
        if (transcriptNode) {
          transcriptNode.textContent = text || 'Đang lắng nghe...';
        }
      },
      onResult: (text) => {
        if (disposed || sttCancelled || speakingMode === 'fallback') return;
        voiceTranscript = text;
        isRecording = false;
        activeStt = null;
        render();
      },
      onError: (err) => {
        if (disposed || sttCancelled || speakingMode === 'fallback') return;
        isRecording = false;
        activeStt = null;
        if (err?.shouldFallback) {
          speakingMode = 'fallback';
          speakingBannerVi =
            err.messageVi ||
            'Không thu được giọng nói. Đã chuyển sang chế độ gõ phím / chọn đáp án.';
          selectedIndex = null;
          clozeText = '';
        } else {
          speakingBannerVi = err?.messageVi || 'Có lỗi Micro. Bạn có thể thử lại hoặc chuyển chế độ.';
        }
        render();
      },
      onEnd: () => {
        if (disposed || sttCancelled || speakingMode === 'fallback') return;
        isRecording = false;
        activeStt = null;
        render();
      },
    });

    if (isRecording && speakingMode === 'voice') {
      activeStt = {
        stop: () => {
          sttCancelled = true;
          ctrl.stop();
        },
      };
    }
  }

  function onKeyDown(e) {
    if (e.defaultPrevented || e.repeat) return;
    if (disposed || !stage || !session || showingSummary || showingRestRetry) return;

    const activeTag = document.activeElement?.tagName;
    if (
      activeTag === 'INPUT' ||
      activeTag === 'TEXTAREA' ||
      activeTag === 'SELECT' ||
      document.activeElement?.isContentEditable
    ) {
      return;
    }

    const q = stage.questions[session.currentIndex];
    if (!q) return;

    if (e.key >= '1' && e.key <= '6' && !submittedState) {
      const idx = Number(e.key) - 1;
      const subMode = getActiveSubMode(q);
      if (subMode === 'mcq' && idx >= 0 && idx < 4) {
        e.preventDefault();
        selectedIndex = idx;
        expression = 'thinking';
        render();
      } else if (q.type === 'error_id' && idx >= 0 && idx < (q.segments?.length || 0)) {
        e.preventDefault();
        selectedSegmentIndex = idx;
        expression = 'thinking';
        render();
      }
      return;
    }

    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      const textToRead =
        q.type === 'listening'
          ? q.audioScriptEn
          : q.type === 'speaking'
            ? q.targetSpeechEn
            : q.context?.lineEn || q.promptEn;
      speakText(textToRead, q.ttsLang || q.context?.ttsLang || city?.defaultTtsLang);
      return;
    }

    if (e.key === 'Enter') {
      if (activeTag === 'BUTTON' || activeTag === 'A') return;
      if (submittedState) {
        e.preventDefault();
        handleNextOrFinish();
      } else if (canSubmitCurrent(q)) {
        e.preventDefault();
        handleSubmit();
      }
    }
  }

  window.addEventListener('keydown', onKeyDown);

  function renderHud() {
    const total = session.totalQuestions || stage.questions.length;
    const displayStep = Math.min(total, session.currentIndex + 1);
    const answeredCount = Math.min(total, session.currentIndex + (submittedState ? 1 : 0));
    const pct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
    const mult = getComboMultiplier(session.combo);

    const hud = el('div', {
      className: 'card stage-hud',
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 16px',
      },
    });

    const backBtn = el('button', {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      textContent: '← Thoát',
      onClick: () => {
        playSound('click', getSoundEnabled());
        ctx.navigate('map');
      },
    });

    const progressWrap = el('div', { style: { flex: '1 1 160px', minWidth: '120px', display: 'grid', gap: '4px' } }, [
      el('div', {
        style: { display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: '600' },
      }, [
        el('span', { textContent: `Câu ${displayStep} / ${total}` }),
        el('span', { style: { color: 'var(--brand-accent)' }, textContent: `+${session.earnedCoins} Xu` }),
      ]),
      el('div', { className: 'progress-bar' }, [
        el('div', { className: 'progress-fill', style: { width: `${pct}%` } }),
      ]),
    ]);

    const hearts = el('div', {
      className: 'confidence-hearts',
      'aria-label': `Điểm tự tin: ${session.confidence} trên ${MAX_CONFIDENCE}`,
      title: `Tự tin ${session.confidence}/${MAX_CONFIDENCE}`,
      style: { display: 'flex', alignItems: 'center', gap: '2px', fontWeight: '700' },
    });
    for (let i = 0; i < MAX_CONFIDENCE; i += 1) {
      hearts.appendChild(
        el('span', {
          style: { color: i < session.confidence ? 'var(--semantic-error)' : 'var(--text-muted)' },
          textContent: i < session.confidence ? '♥' : '♡',
        })
      );
    }
    hearts.appendChild(
      el('span', {
        style: { marginLeft: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' },
        textContent: `${session.confidence}/${MAX_CONFIDENCE}`,
      })
    );

    const comboBadge = el('span', {
      className: 'combo-badge',
      textContent: session.combo >= 2 ? `Combo ${session.combo} (x${mult})` : `Combo x${mult}`,
    });

    hud.appendChild(backBtn);
    hud.appendChild(progressWrap);
    hud.appendChild(
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } }, [
        hearts,
        comboBadge,
      ])
    );

    return hud;
  }

  function renderSceneColumn(q) {
    const equipped = ctx.store.getState().save?.wardrobe?.equipped;
    const col = el('aside', { className: 'stage-scene-col', style: { display: 'grid', gap: '14px', alignContent: 'start' } });

    const chibiAnimClass =
      expression === 'happy' || expression === 'proud'
        ? ' chibi-anim-happy'
        : expression === 'surprised' || expression === 'tired'
          ? ' chibi-anim-wrong'
          : '';

    const chibiCard = el('div', {
      className: `card chibi-stage-box expr-${expression}`,
      style: { flexDirection: 'column', textAlign: 'center', gap: '8px' },
    }, [
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' } }, [
        el('span', { className: `level-badge level-${String(stage.level || 'a1').toLowerCase()}`, textContent: `${city.nameVi} · ${stage.level}` }),
        el('span', { className: 'chip', textContent: stage.titleVi }),
      ]),
      el('div', { className: `chibi-figure-wrap${chibiAnimClass}` }, [
        renderChibiSvg({
          equipped,
          expression,
          accentColor: city.accentColor || '#10B981',
          size: 148,
        }),
      ]),
    ]);

    col.appendChild(chibiCard);

    if (q.context) {
      const ttsSupported = isTtsSupported();
      const lang = q.context.ttsLang || q.ttsLang || city.defaultTtsLang || 'en-US';
      const dialogueCard = el('div', { className: 'card dialogue-card', style: { display: 'grid', gap: '10px' } }, [
        el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' } }, [
          el('div', {}, [
            el('strong', { textContent: q.context.npcName }),
            el('div', {
              style: { fontSize: '0.82rem', color: 'var(--text-secondary)' },
              textContent: `${q.context.npcRole} · ${q.context.location}`,
            }),
          ]),
          el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              'aria-label': 'Nghe lời thoại NPC tốc độ chuẩn',
              disabled: !ttsSupported,
              textContent: '🔊 Nghe',
              onClick: () => speakText(q.context.lineEn, lang, getTtsRate()),
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              'aria-label': 'Nghe lời thoại NPC tốc độ chậm 0.75x',
              disabled: !ttsSupported,
              textContent: '🐢 0.75x',
              onClick: () => speakText(q.context.lineEn, lang, 0.75),
            }),
          ]),
        ]),
        el('p', {
          style: { margin: '0', fontSize: '1.05rem', fontWeight: '600', lineHeight: '1.5' },
          textContent: `“${q.context.lineEn}”`,
        }),
        el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            textContent: showTranslation ? '🌐 Ẩn dịch gợi ý' : '🌐 Dịch gợi ý',
            onClick: () => {
              showTranslation = !showTranslation;
              render();
            },
          }),
        ]),
        showTranslation
          ? el('p', {
              style: {
                margin: '0',
                padding: '8px 10px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '0.9375rem',
              },
              textContent: q.context.lineVi,
            })
          : null,
      ]);
      col.appendChild(dialogueCard);
    }

    return col;
  }

  function renderMcqOptions(options, correctIndex) {
    const list = el('div', { className: 'option-list', style: { display: 'grid', gap: '10px' } });
    (options || []).forEach((opt, idx) => {
      let extraClass = '';
      if (submittedState) {
        if (idx === correctIndex) extraClass = ' correct';
        else if (idx === selectedIndex && !submittedState.evalResult.isCorrect) extraClass = ' wrong';
      } else if (idx === selectedIndex) {
        extraClass = ' selected';
      }

      const btn = el('button', {
        type: 'button',
        className: `option-btn${extraClass}`,
        disabled: Boolean(submittedState),
        style: {
          width: '100%',
          minHeight: '48px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          textAlign: 'left',
        },
        onClick: () => {
          if (submittedState) return;
          selectedIndex = idx;
          expression = 'thinking';
          playSound('click', getSoundEnabled());
          render();
        },
      }, [
        el('span', { style: { display: 'flex', alignItems: 'center', gap: '10px', minWidth: '0' } }, [
          el('span', {
            className: 'option-key',
            textContent: String(idx + 1),
          }),
          el('span', { textContent: opt.textEn }),
        ]),
        submittedState && opt.noteVi
          ? el('span', {
              style: { fontSize: '0.82rem', color: 'var(--text-secondary)' },
              textContent: opt.noteVi,
            })
          : null,
      ]);

      list.appendChild(btn);
    });
    return list;
  }

  function renderClozeInteraction(sentenceWithBlank, acceptedAnswers, wordBankHint) {
    const box = el('div', { style: { display: 'grid', gap: '12px' } });
    box.appendChild(renderPromptWithBlank(sentenceWithBlank));

    const input = el('input', {
      type: 'text',
      className: 'cloze-input',
      value: clozeText,
      placeholder: 'Nhập từ hoặc cụm từ tiếng Anh...',
      autocomplete: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      disabled: Boolean(submittedState),
      style: { fontSize: '16px', width: '100%', minHeight: '48px' },
      onInput: (e) => {
        clozeText = e.target.value;
        if (!submittedState) expression = clozeText.trim() ? 'thinking' : 'neutral';
        const submitBtn = container.querySelector('[data-submit-answer]');
        if (submitBtn) submitBtn.disabled = !canSubmitCurrent(stage.questions[session.currentIndex]);
      },
      onKeydown: (e) => {
        if (e.key === 'Enter' && !submittedState && canSubmitCurrent(stage.questions[session.currentIndex])) {
          e.preventDefault();
          e.stopPropagation();
          handleSubmit();
        }
      },
    });
    box.appendChild(input);

    const primaryTarget = String(acceptedAnswers?.[0] || '');
    const hintRow = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' } });

    if (primaryTarget && !submittedState) {
      hintRow.appendChild(
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          textContent: '💡 Gợi ý 1 chữ cái',
          disabled: clozeHintCount >= primaryTarget.length,
          onClick: () => {
            clozeHintCount = Math.min(primaryTarget.length, clozeHintCount + 1);
            render();
          },
        })
      );
    }

    if (clozeHintCount > 0 && primaryTarget) {
      const revealed = primaryTarget.slice(0, clozeHintCount);
      hintRow.appendChild(
        el('span', {
          className: 'chip',
          style: { fontFamily: 'monospace', fontWeight: '700' },
          textContent: `Gợi ý: ${revealed}${clozeHintCount < primaryTarget.length ? '...' : ''}`,
        })
      );
    }

    if (hintRow.childNodes.length > 0) box.appendChild(hintRow);

    if (Array.isArray(wordBankHint) && wordBankHint.length > 0 && !submittedState) {
      const bank = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
        el('span', { style: { fontSize: '0.85rem', color: 'var(--text-secondary)' }, textContent: 'Gợi ý từ:' }),
        ...wordBankHint.map((word) =>
          el('button', {
            type: 'button',
            className: 'word-chip',
            textContent: word,
            onClick: () => {
              clozeText = word;
              expression = 'thinking';
              playSound('click', getSoundEnabled());
              render();
            },
          })
        ),
      ]);
      box.appendChild(bank);
    }

    return box;
  }

  function renderQuestionBody(q) {
    if (q.type === 'mcq') {
      return renderMcqOptions(q.options, q.correctIndex);
    }

    if (q.type === 'cloze') {
      return renderClozeInteraction(q.sentenceWithBlank, q.acceptedAnswers, q.wordBankHint);
    }

    if (q.type === 'sentence_builder') {
      const box = el('div', { style: { display: 'grid', gap: '14px' } });

      // Answer drop zone
      const answerZone = el('div', {
        className: 'token-answer',
        style: {
          minHeight: '58px',
          padding: '10px',
          borderRadius: 'var(--radius-md)',
          border: '2px dashed var(--border-default)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          alignItems: 'center',
        },
      });

      if (selectedTokenIndices.length === 0) {
        answerZone.appendChild(
          el('span', {
            style: { color: 'var(--text-muted)', fontSize: '0.9375rem' },
            textContent: 'Chạm vào các thẻ từ bên dưới để ghép câu hoàn chỉnh...',
          })
        );
      } else {
        selectedTokenIndices.forEach((tokenIdx, pos) => {
          const item = displayTokens[tokenIdx];
          answerZone.appendChild(
            el('button', {
              type: 'button',
              className: 'word-chip selected',
              disabled: Boolean(submittedState),
              'aria-label': `Bỏ từ ${item.text}`,
              textContent: item.text,
              onClick: () => {
                if (submittedState) return;
                selectedTokenIndices = selectedTokenIndices.filter((_, i) => i !== pos);
                expression = selectedTokenIndices.length > 0 ? 'thinking' : 'neutral';
                playSound('click', getSoundEnabled());
                render();
              },
            })
          );
        });
      }
      box.appendChild(answerZone);

      // Tray of remaining tokens (tracked by displayTokens index so duplicates work)
      const selectedSet = new Set(selectedTokenIndices);
      const tray = el('div', {
        className: 'token-tray',
        style: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
      });

      displayTokens.forEach((item, idx) => {
        if (selectedSet.has(idx)) return;
        tray.appendChild(
          el('button', {
            type: 'button',
            className: 'word-chip',
            disabled: Boolean(submittedState),
            textContent: item.text,
            onClick: () => {
              if (submittedState) return;
              selectedTokenIndices = [...selectedTokenIndices, idx];
              expression = 'thinking';
              playSound('click', getSoundEnabled());
              render();
            },
          })
        );
      });
      box.appendChild(tray);

      if (selectedTokenIndices.length > 0 && !submittedState) {
        box.appendChild(
          el('div', {}, [
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              textContent: '↺ Xếp lại từ đầu',
              onClick: () => {
                selectedTokenIndices = [];
                expression = 'neutral';
                render();
              },
            }),
          ])
        );
      }

      return box;
    }

    if (q.type === 'error_id') {
      const box = el('div', { style: { display: 'grid', gap: '12px' } });
      const segWrap = el('div', {
        className: 'error-segments',
        style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' },
      });

      (q.segments || []).forEach((seg, idx) => {
        let cls = 'error-segment';
        if (submittedState) {
          if (idx === q.errorSegmentIndex) cls += ' correct';
          else if (idx === selectedSegmentIndex && !submittedState.evalResult.isCorrect) cls += ' wrong';
        } else if (idx === selectedSegmentIndex) {
          cls += ' selected';
        }

        segWrap.appendChild(
          el('button', {
            type: 'button',
            className: cls,
            disabled: Boolean(submittedState),
            textContent: seg,
            onClick: () => {
              if (submittedState) return;
              selectedSegmentIndex = idx;
              expression = 'thinking';
              playSound('click', getSoundEnabled());
              render();
            },
          })
        );
      });

      box.appendChild(segWrap);
      if (submittedState && q.correctionEn) {
        box.appendChild(
          el('div', { className: 'banner-info' }, [
            el('strong', { textContent: 'Câu sửa tự nhiên: ' }),
            el('span', { textContent: q.correctionEn }),
          ])
        );
      }
      return box;
    }

    if (q.type === 'listening') {
      const box = el('div', { style: { display: 'grid', gap: '14px' } });
      const lang = q.ttsLang || city.defaultTtsLang || 'en-US';
      const ttsSupported = isTtsSupported();

      const audioBar = el('div', {
        style: {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '10px',
          padding: '12px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--bg-surface-subtle)',
        },
      }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          'aria-label': 'Phát âm thanh câu nghe tốc độ chuẩn',
          disabled: !ttsSupported,
          textContent: '🔊 Nghe câu hỏi (1.0x)',
          onClick: () => speakText(q.audioScriptEn, lang, getTtsRate()),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          'aria-label': 'Phát âm thanh câu nghe tốc độ chậm',
          disabled: !ttsSupported,
          textContent: '🐢 Nghe chậm (0.75x)',
          onClick: () => speakText(q.audioScriptEn, lang, 0.75),
        }),
        isAudioPlaying
          ? el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
              el('div', { className: 'sound-wave active', 'aria-label': 'Đang phát âm thanh' }, [
                el('span', {}),
                el('span', {}),
                el('span', {}),
                el('span', {}),
              ]),
              el('span', { style: { fontSize: '0.85rem', color: 'var(--semantic-info)', fontWeight: '600' }, textContent: 'Đang phát...' }),
            ])
          : null,
      ]);

      box.appendChild(audioBar);
      if (!ttsSupported) {
        box.appendChild(
          el('div', {
            className: 'banner-info',
            textContent: `Trình duyệt không hỗ trợ TTS. Nội dung nghe: "${q.audioScriptEn}"`,
          })
        );
      }

      if (q.responseMode === 'cloze') {
        box.appendChild(renderClozeInteraction(q.sentenceWithBlank, q.acceptedAnswers, null));
      } else {
        box.appendChild(renderMcqOptions(q.options, q.correctIndex));
      }
      return box;
    }

    if (q.type === 'speaking') {
      const box = el('div', { style: { display: 'grid', gap: '14px' } });
      const lang = q.ttsLang || city.defaultTtsLang || 'en-US';

      // Target speech sample card
      box.appendChild(
        el('div', {
          style: {
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-surface-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          },
        }, [
          el('div', { style: { minWidth: '0', flex: '1 1 200px' } }, [
            el('div', { style: { fontSize: '0.82rem', color: 'var(--text-secondary)' }, textContent: 'Mẫu câu cần nói:' }),
            el('div', { style: { fontSize: '1.08rem', fontWeight: '700' }, textContent: q.targetSpeechEn }),
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            'aria-label': 'Nghe mẫu câu tiếng Anh',
            disabled: !isTtsSupported(),
            textContent: '🔊 Nghe mẫu',
            onClick: () => speakText(q.targetSpeechEn, lang, getTtsRate()),
          }),
        ])
      );

      if (speakingBannerVi) {
        box.appendChild(el('div', { className: 'banner-info', textContent: speakingBannerVi }));
      }

      if (speakingMode === 'voice') {
        const micSection = el('div', {
          className: 'mic-panel',
        }, [
          el('button', {
            type: 'button',
            className: `mic-btn${isRecording ? ' recording' : ''}`,
            'aria-label': isRecording ? 'Dừng thu âm giọng nói' : 'Nhấn để bắt đầu nói tiếng Anh',
            disabled: Boolean(submittedState),
            textContent: isRecording ? '⏹' : '🎤',
            onClick: () => toggleRecording(q),
          }),
          el('div', {
            style: { fontSize: '0.9rem', fontWeight: '700', color: isRecording ? 'var(--semantic-error)' : 'var(--text-secondary)' },
            textContent: isRecording ? 'Đang nghe... Nhấn để dừng' : 'Nhấn micro để nói câu mẫu',
          }),
          el('div', {
            style: {
              width: '100%',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              backgroundColor: 'var(--bg-surface)',
              minHeight: '44px',
              textAlign: 'left',
            },
          }, [
            el('div', { style: { fontSize: '0.78rem', color: 'var(--text-muted)' }, textContent: 'Hệ thống nghe được (Live Transcript):' }),
            el('div', {
              'data-voice-transcript': 'true',
              style: { fontWeight: '600', marginTop: '2px' },
              textContent: voiceTranscript || (isRecording ? 'Đang lắng nghe...' : 'Chưa có dữ liệu giọng nói'),
            }),
          ]),
        ]);

        box.appendChild(micSection);

        if (!submittedState) {
          box.appendChild(
            el('button', {
              type: 'button',
              className: 'btn btn-secondary',
              textContent: 'Không tiện nói? Chuyển sang gõ phím / chọn đáp án',
              onClick: () => {
                const prevStt = activeStt;
                activeStt = null;
                isRecording = false;
                speakingMode = 'fallback';
                speakingBannerVi = 'Đã chuyển sang chế độ gõ phím / chọn đáp án thay thế.';
                selectedIndex = null;
                clozeText = '';
                if (prevStt) {
                  try {
                    prevStt.stop();
                  } catch (_) {
                    // Ignore stop errors
                  }
                }
                stopSpeaking();
                render();
              },
            })
          );
        }
      } else {
        // Fallback mode (mcq or cloze)
        if (q.fallback?.mode === 'cloze') {
          box.appendChild(
            renderClozeInteraction(q.fallback.sentenceWithBlank, q.fallback.acceptedAnswers, null)
          );
        } else {
          box.appendChild(renderMcqOptions(q.fallback?.options, q.fallback?.correctIndex));
        }

        if (!submittedState && isSttSupported()) {
          box.appendChild(
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              textContent: '🎤 Chuyển lại sang chế độ nói (Micro)',
              onClick: () => {
                speakingMode = 'voice';
                speakingBannerVi = '';
                render();
              },
            })
          );
        }
      }

      return box;
    }

    return el('div', { className: 'banner-error', textContent: `Dạng câu hỏi chưa hỗ trợ: ${q.type}` });
  }

  function renderFeedbackDrawer() {
    if (!submittedState) return null;
    const { evalResult, result, question: q } = submittedState;
    const isCorrect = evalResult.isCorrect;

    const drawer = el('section', {
      className: `card feedback-drawer ${isCorrect ? 'correct' : 'wrong'}`,
      'aria-live': 'polite',
      style: { display: 'grid', gap: '10px', marginTop: '14px' },
    });

    const headerRow = el('div', {
      style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
    }, [
      el('strong', {
        style: {
          fontSize: '1.05rem',
          color: isCorrect ? 'var(--semantic-success)' : 'var(--semantic-error)',
        },
        textContent: isCorrect
          ? `Chính xác! +${result.deltaCoins} Xu · +${result.deltaXp} XP`
          : 'Chưa chính xác! (-1 Tự tin)',
      }),
      evalResult.canonicalAnswerEn
        ? el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            'aria-label': 'Nghe đáp án chuẩn tiếng Anh',
            disabled: !isTtsSupported(),
            textContent: '🔊 Nghe đáp án chuẩn',
            onClick: () =>
              speakText(q.ttsText || evalResult.canonicalAnswerEn, q.ttsLang || city.defaultTtsLang),
          })
        : null,
    ]);
    drawer.appendChild(headerRow);

    if (evalResult.canonicalAnswerEn) {
      drawer.appendChild(
        el('div', { style: { fontWeight: '600' } }, [
          el('span', { style: { color: 'var(--text-secondary)' }, textContent: 'Đáp án chuẩn: ' }),
          el('span', { textContent: evalResult.canonicalAnswerEn }),
        ])
      );
    }

    if (evalResult.feedbackDetailVi) {
      drawer.appendChild(
        el('p', { style: { margin: '0', fontSize: '0.9rem', color: 'var(--text-secondary)' }, textContent: evalResult.feedbackDetailVi })
      );
    }

    if (q.type === 'listening') {
      drawer.appendChild(
        el('div', {
          style: {
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            display: 'grid',
            gap: '4px',
          },
        }, [
          el('strong', { style: { fontSize: '0.85rem' }, textContent: 'Bản ghi (Transcript):' }),
          el('div', { style: { fontWeight: '600' }, textContent: q.audioScriptEn }),
          el('div', { style: { fontSize: '0.9rem', color: 'var(--text-secondary)' }, textContent: q.audioScriptVi }),
        ])
      );
    }

    drawer.appendChild(
      el('p', { style: { margin: '0', lineHeight: '1.55' }, textContent: q.explanationVi })
    );

    if (q.culturalTipVi) {
      drawer.appendChild(
        el('div', {
          className: 'banner-info',
          style: { fontSize: '0.88rem' },
          textContent: `Mẹo văn hóa: ${q.culturalTipVi}`,
        })
      );
    }

    // Collected vocab chips
    const vocabChips = (q.vocabIds || [])
      .map((vid) => vocabById.get(vid))
      .filter(Boolean);
    if (vocabChips.length > 0) {
      drawer.appendChild(
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } }, [
          el('span', { style: { fontSize: '0.85rem', color: 'var(--text-secondary)' }, textContent: 'Đã lưu vào Sổ tay:' }),
          ...vocabChips.map((v) =>
            el('span', { className: 'chip', textContent: `${v.term} — ${v.meaningVi}` })
          ),
        ])
      );
    }

    drawer.appendChild(
      el('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '4px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          textContent: result.stageCompletedNow ? 'Xem tổng kết' : 'Tiếp tục →',
          onClick: handleNextOrFinish,
        }),
      ])
    );

    return drawer;
  }

  function renderRestRetryScreen() {
    const equipped = ctx.store.getState().save?.wardrobe?.equipped;
    const restCard = el('section', {
      className: 'card summary-card rest-retry-card',
      style: { maxWidth: '560px', margin: '0 auto', display: 'grid', gap: '14px', textAlign: 'center', justifyItems: 'center', borderColor: 'var(--semantic-error)' },
    }, [
      renderChibiSvg({
        equipped,
        expression: 'tired',
        accentColor: city.accentColor || '#10B981',
        size: 140,
      }),
      el('span', { className: 'badge', textContent: 'Tự tin 0 / 5' }),
      el('h1', { style: { margin: '0', color: 'var(--semantic-error)' }, textContent: 'Nghỉ lấy sức một chút nhé!' }),
      el('p', {
        style: { margin: '0', color: 'var(--text-secondary)' },
        textContent: 'Bạn đã hết điểm Tự tin trong lượt này. Đừng lo — toàn bộ từ vựng đã gặp và trạng thái cần ôn đều đã được lưu vào Sổ tay!',
      }),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', marginTop: '6px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          textContent: 'Thử lại ngay',
          onClick: () => {
            playSound('click', getSoundEnabled());
            startSession(city, stage);
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          textContent: 'Ôn từ vựng trước',
          onClick: () => {
            playSound('click', getSoundEnabled());
            ctx.navigate('phrasebook');
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          textContent: 'Quay lại Bản đồ',
          onClick: () => {
            playSound('click', getSoundEnabled());
            ctx.navigate('map');
          },
        }),
      ]),
    ]);
    container.appendChild(restCard);
  }

  function renderSummary() {
    const s = finalSummary;
    const equipped = ctx.store.getState().save?.wardrobe?.equipped;
    const accPct = Math.round((s?.accuracy || 0) * 100);
    const starsStr = '★'.repeat(s?.stars || 1) + '☆'.repeat(3 - (s?.stars || 1));

    const summaryCard = el('section', {
      className: 'card summary-card',
      style: { maxWidth: '640px', margin: '0 auto', display: 'grid', gap: '16px', textAlign: 'center', justifyItems: 'center' },
    }, [
      renderChibiSvg({
        equipped,
        expression: 'proud',
        accentColor: city.accentColor || '#10B981',
        size: 144,
      }),
      el('div', { className: 'badge', textContent: s?.isFirstClear ? 'Hoàn thành chặng lần đầu!' : 'Hoàn thành chặng!' }),
      el('h1', { style: { margin: '0' }, textContent: stage.titleVi }),
      el('div', {
        style: { fontSize: '2rem', color: 'var(--brand-accent)', letterSpacing: '4px', fontWeight: '800' },
        'aria-label': `Đạt ${s?.stars || 1} trên 3 sao`,
        textContent: starsStr,
      }),
      el('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
          gap: '10px',
          width: '100%',
        },
      }, [
        el('div', { className: 'card', style: { padding: '10px' } }, [
          el('div', { style: { fontSize: '0.8rem', color: 'var(--text-muted)' }, textContent: 'Độ chính xác' }),
          el('strong', { style: { fontSize: '1.2rem' }, textContent: `${accPct}% (${s?.correctCount}/${s?.totalQuestions})` }),
        ]),
        el('div', { className: 'card', style: { padding: '10px' } }, [
          el('div', { style: { fontSize: '0.8rem', color: 'var(--text-muted)' }, textContent: 'Xu nhận được' }),
          el('strong', { style: { fontSize: '1.2rem', color: 'var(--brand-accent)' }, textContent: `+${s?.totalCoinsEarned || 0} Xu` }),
        ]),
        el('div', { className: 'card', style: { padding: '10px' } }, [
          el('div', { style: { fontSize: '0.8rem', color: 'var(--text-muted)' }, textContent: 'Kinh nghiệm' }),
          el('strong', { style: { fontSize: '1.2rem', color: 'var(--brand-primary)' }, textContent: `+${s?.totalXpEarned || 0} XP` }),
        ]),
      ]),
      s?.stampAwarded
        ? el('div', {
            className: 'card',
            style: { display: 'grid', justifyItems: 'center', gap: '8px', borderColor: 'var(--semantic-success)' },
          }, [
            el('strong', { style: { color: 'var(--semantic-success)' }, textContent: '🎉 Đã mở khóa Dấu hộ chiếu mới!' }),
            renderPassportStampSvg(s.stampAwarded, true),
          ])
        : null,
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', marginTop: '6px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          textContent: 'Quay lại Bản đồ',
          onClick: () => {
            playSound('click', getSoundEnabled());
            ctx.navigate('map');
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          textContent: 'Chơi lại chặng',
          onClick: () => {
            playSound('click', getSoundEnabled());
            startSession(city, stage);
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost',
          textContent: 'Xem Sổ tay Từ vựng',
          onClick: () => {
            playSound('click', getSoundEnabled());
            ctx.navigate('phrasebook');
          },
        }),
      ]),
    ]);

    container.appendChild(summaryCard);
  }

  function render() {
    if (disposed) return;
    container.replaceChildren();

    if (!city || !stage || !session) {
      container.appendChild(
        el('div', { className: 'card banner-info', textContent: 'Đang tải nội dung chặng chơi...' })
      );
      return;
    }

    if (showingRestRetry) {
      renderRestRetryScreen();
      return;
    }

    if (showingSummary) {
      renderSummary();
      return;
    }

    const q = stage.questions[session.currentIndex];
    const wrapper = el('div', { className: 'stage-view', style: { display: 'grid', gap: '16px' } });
    wrapper.appendChild(renderHud());

    const layout = el('div', { className: 'stage-layout' });
    layout.appendChild(renderSceneColumn(q));

    const workCol = el('section', { className: 'stage-work-col' });
    const qCard = el('div', { className: 'card question-card', style: { display: 'grid', gap: '14px' } }, [
      el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
        el('span', { className: 'badge', textContent: QUESTION_TYPE_LABELS_VI[q.type] || q.type.toUpperCase() }),
        el('span', { style: { fontSize: '0.85rem', color: 'var(--text-muted)' }, textContent: `+${q.rewardCoins ?? 15} Xu` }),
      ]),
      el('div', { style: { display: 'grid', gap: '4px' } }, [
        el('h2', { style: { margin: '0', fontSize: '1.15rem' }, textContent: q.promptVi }),
        q.promptEn && q.promptEn !== q.promptVi
          ? el('p', { style: { margin: '0', color: 'var(--text-secondary)', fontWeight: '500' }, textContent: q.promptEn })
          : null,
      ]),
      renderQuestionBody(q),
    ]);

    if (!submittedState) {
      qCard.appendChild(
        el('div', { className: 'stage-footer-bar', style: { display: 'flex', justifyContent: 'flex-end', marginTop: '6px' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            'data-submit-answer': 'true',
            disabled: !canSubmitCurrent(q),
            style: { minWidth: '150px', minHeight: '48px' },
            textContent: 'Kiểm tra',
            onClick: handleSubmit,
          }),
        ])
      );
    }

    workCol.appendChild(qCard);

    const feedback = renderFeedbackDrawer();
    if (feedback) {
      workCol.appendChild(feedback);
    }

    layout.appendChild(workCol);
    wrapper.appendChild(layout);
    container.appendChild(wrapper);
  }

  // Boot stage data
  const boot = async () => {
    try {
      if (!city) {
        city = await loadCity(cityId);
      }
      if (disposed) return;

      const requestedStageId = state.route?.stageId;
      const targetStage =
        city.stages?.find((s) => s.id === requestedStageId) || city.stages?.[0];

      if (!targetStage) {
        container.replaceChildren(
          el('div', { className: 'card banner-error', style: { display: 'grid', gap: '12px' } }, [
            el('p', { textContent: 'Không tìm thấy chặng chơi yêu cầu.' }),
            el('button', {
              type: 'button',
              className: 'btn btn-primary',
              textContent: 'Quay lại Bản đồ',
              onClick: () => ctx.navigate('map'),
            }),
          ])
        );
        return;
      }

      startSession(city, targetStage);
    } catch (err) {
      if (disposed) return;
      container.replaceChildren(
        el('div', { className: 'card banner-error', style: { display: 'grid', gap: '12px' } }, [
          el('p', { textContent: err?.message || 'Không thể tải dữ liệu thành phố.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            textContent: 'Quay lại Bản đồ',
            onClick: () => ctx.navigate('map'),
          }),
        ])
      );
    }
  };

  render();
  boot();

  return () => {
    disposed = true;
    window.removeEventListener('keydown', onKeyDown);
    stopActiveAudio();
  };
}
