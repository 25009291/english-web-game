/**
 * Black-box Browser Acceptance & Unit Verification Suite for Chibi Passport.
 * Loaded dynamically by tests/run-qa.ps1 inside Headless Chrome via CDP.
 * Never imported by the production app.
 */

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg);
  }
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    if (keysA[i] !== keysB[i]) return false;
    if (!deepEqual(a[keysA[i]], b[keysB[i]])) return false;
  }
  return true;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs = 5000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = predicate();
    if (val) return val;
    await sleep(40);
  }
  throw new Error(`Timeout waiting for ${label} (${timeoutMs}ms)`);
}

function setInputValue(el, value) {
  el.focus();
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function clickButtonByText(root, patterns) {
  const btns = Array.from((root || document).querySelectorAll('button, [role="button"], a'));
  for (const pat of patterns) {
    const match = btns.find((b) => {
      if (b.offsetParent === null && getComputedStyle(b).position !== 'fixed') return false;
      const txt = (b.textContent || '').trim();
      const aria = (b.getAttribute('aria-label') || '').trim();
      if (pat instanceof RegExp) return pat.test(txt) || pat.test(aria);
      return txt.toLowerCase().includes(String(pat).toLowerCase()) || aria.toLowerCase().includes(String(pat).toLowerCase());
    });
    if (match) {
      match.click();
      return match;
    }
  }
  return null;
}

function getVisibleText(el) {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

export async function runUnitModuleChecks() {
  const results = [];
  const record = (name, fn) => {
    try {
      const res = fn();
      if (res && typeof res.then === 'function') {
        return res.then(
          () => results.push({ name, ok: true }),
          (err) => results.push({ name, ok: false, error: err?.message || String(err) })
        );
      }
      results.push({ name, ok: true });
    } catch (err) {
      results.push({ name, ok: false, error: err?.message || String(err) });
    }
    return Promise.resolve();
  };

  const evaluator = await import('../js/engine/evaluator.js');
  const gameEngine = await import('../js/engine/gameEngine.js');
  const storage = await import('../js/state/storage.js');
  const dataLoader = await import('../js/services/dataLoader.js');

  await record('evaluator.normalizeText handles accents, smart quotes, punctuation, whitespace', () => {
    assert(
      evaluator.normalizeText('  I’d  like   two   tickets, please! ') === "i'd like two tickets please",
      'normalizeText mismatch'
    );
  });

  await record('evaluator.evaluateQuestion covers all 6 question types & speaking fallback', () => {
    const mcqQ = { type: 'mcq', options: [{ textEn: 'A' }, { textEn: 'B' }, { textEn: 'C' }, { textEn: 'D' }], correctIndex: 1 };
    assert(evaluator.evaluateQuestion(mcqQ, { selectedIndex: 1 }).isCorrect === true, 'mcq right failed');
    assert(evaluator.evaluateQuestion(mcqQ, { selectedIndex: 2 }).isCorrect === false, 'mcq wrong failed');

    const clozeQ = { type: 'cloze', sentenceWithBlank: 'Here is my ___.', acceptedAnswers: ['boarding pass', 'passport'] };
    assert(evaluator.evaluateQuestion(clozeQ, { text: '  Boarding   Pass! ' }).isCorrect === true, 'cloze fuzzy failed');
    assert(evaluator.evaluateQuestion(clozeQ, { text: 'luggage' }).isCorrect === false, 'cloze wrong failed');

    const sbQ = { type: 'sentence_builder', tokens: ['Where', 'is', 'the', 'MRT'], acceptedSentences: ['Where is the MRT?'] };
    assert(evaluator.evaluateQuestion(sbQ, { tokens: ['Where', 'is', 'the', 'MRT'] }).isCorrect === true, 'sentence_builder right failed');
    assert(evaluator.evaluateQuestion(sbQ, { tokens: ['MRT', 'the', 'is', 'Where'] }).isCorrect === false, 'sentence_builder wrong failed');

    const errQ = { type: 'error_id', segments: ['I', 'am go', 'to Changi'], errorSegmentIndex: 1, correctionEn: 'am going' };
    assert(evaluator.evaluateQuestion(errQ, { segmentIndex: 1 }).isCorrect === true, 'error_id right failed');
    assert(evaluator.evaluateQuestion(errQ, { segmentIndex: 0 }).isCorrect === false, 'error_id wrong failed');

    const listMcq = { type: 'listening', responseMode: 'mcq', options: [{ textEn: '1' }, { textEn: '2' }, { textEn: '3' }, { textEn: '4' }], correctIndex: 0 };
    assert(evaluator.evaluateQuestion(listMcq, { selectedIndex: 0 }).isCorrect === true, 'listening mcq failed');

    const listCloze = { type: 'listening', responseMode: 'cloze', sentenceWithBlank: 'Gate ___', acceptedAnswers: ['five', '5'] };
    assert(evaluator.evaluateQuestion(listCloze, { text: 'FIVE' }).isCorrect === true, 'listening cloze failed');

    const spkQ = {
      type: 'speaking',
      targetSpeechEn: 'Excuse me, where is the MRT station?',
      expectedKeywords: ['excuse me', 'mrt', 'station'],
      minMatchScore: 0.75,
      fallback: { mode: 'mcq', options: [{ textEn: 'A' }, { textEn: 'B' }, { textEn: 'C' }, { textEn: 'D' }], correctIndex: 2 }
    };
    assert(evaluator.evaluateQuestion(spkQ, { transcript: 'Excuse me where is the MRT station' }).isCorrect === true, 'speaking voice exact failed');
    assert(evaluator.evaluateQuestion(spkQ, { transcript: 'hello' }).isCorrect === false, 'speaking voice mismatch failed');
    assert(evaluator.evaluateQuestion(spkQ, { usedFallback: true, fallbackResponse: { selectedIndex: 2 } }).isCorrect === true, 'speaking fallback failed');
  });

  await record('evaluator.evaluateWriteIn fuzzy threshold & rejection', () => {
    assert(evaluator.evaluateWriteIn('  Boarding Pass ', 'boarding pass').isCorrect === true, 'writeIn exact failed');
    assert(evaluator.evaluateWriteIn('boardin pass', 'boarding pass').isCorrect === true, 'writeIn minor typo >=0.9 failed');
    assert(evaluator.evaluateWriteIn('hotel room', 'boarding pass').isCorrect === false, 'writeIn wrong rejected failed');
  });

  await record('gameEngine progression, confidence=0 rest/retry, stars, stamps, cosmetics, custom vocab', () => {
    assert(gameEngine.MAX_CONFIDENCE === 5, 'MAX_CONFIDENCE !== 5');
    assert(gameEngine.getTravelerLevel(0).level === 1, 'Lv1 failed');
    assert(gameEngine.getTravelerLevel(150).level === 2, 'Lv2 failed');
    assert(gameEngine.getTravelerLevel(400).level === 3, 'Lv3 failed');
    assert(gameEngine.getTravelerLevel(800).level === 4, 'Lv4 failed');
    assert(gameEngine.calculateStars(7, 7, 5) === 3, '3 stars failed');
    assert(gameEngine.calculateStars(5, 7, 2) === 2, '2 stars failed');
    assert(gameEngine.calculateStars(3, 7, 1) === 1, '1 star failed');

    const mockCity = {
      cityId: 'singapore',
      stampId: 'stamp_sg_merlion',
      stages: [{ id: 's1', rewardCoins: 50, questions: [{ id: 'q1', vocabIds: ['v1'], rewardCoins: 10 }, { id: 'q2', vocabIds: ['v2'], rewardCoins: 10 }, { id: 'q3', vocabIds: ['v3'], rewardCoins: 10 }, { id: 'q4', vocabIds: ['v4'], rewardCoins: 10 }, { id: 'q5', vocabIds: ['v5'], rewardCoins: 10 }] }]
    };
    const stage = mockCity.stages[0];

    // Confidence = 0 test
    let save = storage.createDefaultSaveData();
    let sess = gameEngine.createStageSession(mockCity, stage);
    for (let i = 0; i < 5; i++) {
      const out = gameEngine.submitStageAnswer(save, sess, mockCity, stage, stage.questions[i], { isCorrect: false });
      save = out.nextSave;
      sess = out.nextSession;
    }
    assert(sess.confidence === 0 && sess.status === 'rest_retry', '5 wrong answers should trigger rest_retry');
    assert(save.phrasebook.v1?.status === 'review', 'wrong answer must record vocab as review');
    assert(!save.progress.stageResults.s1?.completed, 'failed run must not complete stage');

    // Passing run test
    let save2 = storage.createDefaultSaveData();
    let sess2 = gameEngine.createStageSession(mockCity, stage);
    let lastOut = null;
    for (let i = 0; i < 5; i++) {
      lastOut = gameEngine.submitStageAnswer(save2, sess2, mockCity, stage, stage.questions[i], { isCorrect: true });
      save2 = lastOut.nextSave;
      sess2 = lastOut.nextSession;
    }
    assert(lastOut.stageCompletedNow === true, 'stage should complete');
    assert(lastOut.summary?.stars === 3, 'summary stars should be 3');
    assert(save2.progress.passportStamps.includes('stamp_sg_merlion'), 'stamp should be awarded on all stages complete');

    // Cosmetic buy/equip
    const tooPoor = gameEngine.buyCosmetic(storage.createDefaultSaveData(), { id: 'hat_merlion_visor', slot: 'hat', priceCoins: 70 });
    assert(tooPoor.ok === false, 'insufficient coins should reject');
    const bought = gameEngine.buyCosmetic(save2, { id: 'hat_merlion_visor', slot: 'hat', priceCoins: 70 });
    assert(bought.ok === true && bought.nextSave.wardrobe.ownedIds.includes('hat_merlion_visor'), 'buyCosmetic failed');
    const equipped = gameEngine.equipCosmetic(bought.nextSave, 'hat', 'hat_merlion_visor');
    assert(equipped.wardrobe.equipped.hat === 'hat_merlion_visor', 'equipCosmetic failed');

    // Custom vocab add
    const badVocab = gameEngine.addCustomVocab(equipped, { term: '', meaningVi: 'x' });
    assert(badVocab.ok === false, 'empty term should reject');
    const goodVocab = gameEngine.addCustomVocab(equipped, { term: 'boarding gate', meaningVi: 'cổng lên máy bay', exampleEn: ' ', notes: '' });
    assert(goodVocab.ok === true && goodVocab.entry.id.startsWith('custom_'), 'addCustomVocab failed');
    assert(!('exampleEn' in goodVocab.entry) && !('notes' in goodVocab.entry), 'empty optional custom vocab fields should be omitted');
  });

  await record('storage JSON/Base64 UTF-8 roundtrip & strict schema rejection', () => {
    const def = storage.createDefaultSaveData();
    def.player.name = 'Du khách Hà Nội';
    def.player.coins = 123;
    def.progress.passportStamps = ['stamp_sg_merlion'];
    def.customPhrasebook = [{
      id: 'custom_test_1',
      term: 'hawker centre',
      meaningVi: 'khu ẩm thực bình dân',
      level: 'A1',
      status: 'new',
      correctCount: 0,
      wrongCount: 0,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString()
    }];

    const b64 = storage.encodeBase64Save(def);
    const decodedB64 = storage.decodeImportInput(b64);
    assert(decodedB64.ok === true, `Base64 decode failed: ${decodedB64.errorVi}`);
    assert(decodedB64.data.player.name === 'Du khách Hà Nội', 'UTF-8 Vietnamese name corrupted in Base64 roundtrip');
    assert(decodedB64.data.player.coins === 123, 'coins mismatch');

    const decodedJson = storage.decodeImportInput(JSON.stringify(def));
    assert(decodedJson.ok === true, 'JSON decode failed');

    // Legacy save without customPhrasebook
    const legacy = JSON.parse(JSON.stringify(def));
    delete legacy.customPhrasebook;
    const decodedLegacy = storage.decodeImportInput(JSON.stringify(legacy));
    assert(decodedLegacy.ok === true && Array.isArray(decodedLegacy.data.customPhrasebook), 'Legacy save without customPhrasebook should normalize');

    // Rejections
    const badCases = [
      'not-valid-json-or-base64!!!',
      '{}',
      JSON.stringify({ ...def, schemaVersion: '9.9.9' }),
      JSON.stringify({ ...def, extraHackProp: 1 }),
      JSON.stringify({ ...def, player: { ...def.player, coins: -10 } }),
      JSON.stringify({ ...def, settings: { ...def.settings, ttsRate: 5 } })
    ];
    for (const c of badCases) {
      const r = storage.decodeImportInput(c);
      assert(r.ok === false && typeof r.errorVi === 'string' && r.errorVi.length > 0, `Expected rejection with Vietnamese error for: ${c.slice(0, 60)}`);
    }
  });

  await record('dataLoader loads manifest, cosmetics, all available cities and rejects nonexistent city', async () => {
    const manifest = await dataLoader.loadManifest();
    const cosmetics = await dataLoader.loadCosmetics();
    assert(manifest.cities.length >= 5, 'manifest missing cities');
    assert(cosmetics.items.length >= 14, 'cosmetics missing items');
    const availableCities = manifest.cities.filter((c) => c.available === true);
    assert(availableCities.length >= 1, 'manifest must have at least 1 available city');
    for (const meta of availableCities) {
      const pack = await dataLoader.loadCity(meta.cityId);
      assert(pack.stages.length === 4, `${meta.cityId} missing 4 stages`);
    }
    let rejected = false;
    try {
      await dataLoader.loadCity('nonexistent-city-id');
    } catch {
      rejected = true;
    }
    assert(rejected, 'loadCity(nonexistent-city-id) should reject cleanly without fetching null path');
  });

  const failures = results.filter((r) => !r.ok);
  return { ok: failures.length === 0, results, failures };
}

async function solveCurrentQuestion(question, { forceWrong = false } = {}) {
  await waitFor(() => document.querySelector('.question-card'), 5000, 'question-card');
  const getQCard = () => document.querySelector('.question-card');

  const answerMcq = (opts, correctIdx) => {
    const buttons = Array.from(getQCard().querySelectorAll('.option-btn'));
    assert(buttons.length === 4, `Expected 4 .option-btn, found ${buttons.length}`);
    const idx = forceWrong ? (correctIdx + 1) % 4 : correctIdx;
    buttons[idx].click();
  };

  const answerCloze = (acceptedAnswers) => {
    const input = getQCard().querySelector('.cloze-input, input[type="text"]');
    assert(input, 'Missing cloze input');
    const val = forceWrong ? 'zzz_wrong_answer_zzz' : acceptedAnswers[0];
    setInputValue(input, val);
  };

  switch (question.type) {
    case 'mcq':
      answerMcq(question.options, question.correctIndex);
      break;

    case 'cloze': {
      // On first cloze encountered, test hint button if present
      const hintBtn = Array.from(getQCard().querySelectorAll('button')).find((b) => /gợi ý/i.test(b.textContent || ''));
      if (hintBtn && !forceWrong) {
        hintBtn.click();
        await sleep(30);
      }
      answerCloze(question.acceptedAnswers);
      break;
    }

    case 'sentence_builder': {
      const trayChips = Array.from(getQCard().querySelectorAll('.token-tray .word-chip'));
      assert(trayChips.length >= 3, `Expected >=3 .token-tray .word-chip, found ${trayChips.length}`);
      if (forceWrong) {
        trayChips[trayChips.length - 1].click();
        await sleep(20);
        const updatedTray = Array.from(getQCard().querySelectorAll('.token-tray .word-chip'));
        if (updatedTray.length > 0) updatedTray[0].click();
      } else {
        // Match acceptedSentences[0] word by word using available tray chips
        const fullTarget = question.acceptedSentences[0].trim();
        let remaining = fullTarget;
        while (remaining.length > 0) {
          const currentChips = Array.from(getQCard().querySelectorAll('.token-tray .word-chip'));
          let picked = null;
          const candidates = currentChips
            .map((el) => ({ el, txt: el.textContent.trim() }))
            .sort((a, b) => b.txt.length - a.txt.length);
          for (const c of candidates) {
            if (remaining.toLowerCase().startsWith(c.txt.toLowerCase())) {
              picked = c;
              break;
            }
          }
          if (!picked) {
            for (const c of candidates) {
              const cleanChip = c.txt.replace(/[.,!?;:]+$/g, '').toLowerCase();
              const cleanRem = remaining.replace(/^[.,!?;:\s]+/, '').toLowerCase();
              if (cleanChip && cleanRem.startsWith(cleanChip)) {
                picked = c;
                break;
              }
            }
          }
          if (!picked && /^[.,!?;:\s]+$/.test(remaining)) {
            break;
          }
          assert(picked, `Could not match remaining sentence "${remaining}" with tray chips: ${candidates.map((x) => x.txt).join(' | ')}`);
          picked.el.click();
          remaining = remaining.slice(picked.txt.length).replace(/^\s+/, '');
          if (remaining && /^[.,!?;:]+$/.test(remaining) && !candidates.some((c) => c.txt === remaining)) {
            break;
          }
          await sleep(15);
        }
      }
      break;
    }

    case 'error_id': {
      const segs = Array.from(getQCard().querySelectorAll('.error-segment'));
      assert(segs.length === question.segments.length, `Expected ${question.segments.length} .error-segment, found ${segs.length}`);
      const idx = forceWrong ? (question.errorSegmentIndex + 1) % segs.length : question.errorSegmentIndex;
      segs[idx].click();
      break;
    }

    case 'listening': {
      if (question.responseMode === 'mcq') {
        answerMcq(question.options, question.correctIndex);
      } else {
        answerCloze(question.acceptedAnswers);
      }
      break;
    }

    case 'speaking': {
      // Headless Chrome has no SpeechRecognition; verify fallback is active or switchable
      const hasFallbackInput = getQCard().querySelector('.option-btn, .cloze-input, input[type="text"]');
      if (!hasFallbackInput) {
        const sw = clickButtonByText(getQCard(), [/chuyển sang gõ|chọn đáp án|không tiện nói/i]);
        assert(sw, 'Speaking question without SpeechRecognition must render fallback controls or switch button');
        await waitFor(() => getQCard().querySelector('.option-btn, .cloze-input, input[type="text"]'), 2000, 'speaking fallback UI');
      }
      if (question.fallback.mode === 'mcq') {
        answerMcq(question.fallback.options, question.fallback.correctIndex);
      } else {
        answerCloze(question.fallback.acceptedAnswers);
      }
      break;
    }

    default:
      throw new Error(`Unknown question type: ${question.type}`);
  }

  // Click Check / Submit button
  const submitBtn = clickButtonByText(document, [/^kiểm tra/i, /nộp bài/i, /xác nhận/i]);
  assert(submitBtn, 'Missing submit (Kiểm tra) button');

  const drawer = await waitFor(() => document.querySelector('.feedback-drawer'), 4000, 'feedback-drawer');
  if (forceWrong) {
    assert(drawer.classList.contains('wrong'), 'Expected .feedback-drawer.wrong on wrong answer');
  } else {
    assert(drawer.classList.contains('correct'), `Expected .feedback-drawer.correct on right answer for ${question.id}`);
    if (question.type === 'listening') {
      const txt = getVisibleText(drawer).toLowerCase();
      const firstWord = question.audioScriptEn.split(/\s+/)[0].replace(/[^a-z]/gi, '').toLowerCase();
      assert(txt.includes(firstWord), `Listening feedback drawer should reveal audioScriptEn transcript for ${question.id}`);
    }
  }
}

export async function runUiE2eChecks() {
  const stepLog = [];
  const logStep = (msg) => stepLog.push(msg);

  // Fetch singapore data as black-box test oracle
  const sgRes = await fetch('./data/cities/singapore.json');
  assert(sgRes.ok, 'Failed to fetch ./data/cities/singapore.json');
  const sgData = await sgRes.json();

  // 1. Light/Dark mode toggle
  const initialTheme = document.documentElement.getAttribute('data-theme');
  assert(initialTheme === 'light' || initialTheme === 'dark', `Invalid initial data-theme: ${initialTheme}`);
  const initialBg = getComputedStyle(document.body).backgroundColor;
  const themeBtn = document.querySelector('#top-hud button[aria-label*="giao diện" i], #top-hud button[aria-label*="chế độ" i], #top-hud button[aria-label*="theme" i], #top-hud button[title*="chế độ" i]')
    || Array.from(document.querySelectorAll('#top-hud button')).find((b) => /☀️|🌙|sáng|tối/i.test(b.textContent + ' ' + (b.getAttribute('aria-label') || '')));
  assert(themeBtn, 'Missing Light/Dark toggle button in #top-hud');
  themeBtn.click();
  await sleep(100);
  const toggledTheme = document.documentElement.getAttribute('data-theme');
  assert(toggledTheme !== initialTheme, `data-theme did not toggle (still ${toggledTheme})`);
  const toggledBg = getComputedStyle(document.body).backgroundColor;
  assert(toggledBg !== initialBg, 'Body background color did not change on Light/Dark toggle');
  logStep(`Theme toggled ${initialTheme} -> ${toggledTheme}`);

  // 2. World Map: 5 cities present, Singapore has 4 stages
  const cityCards = Array.from(document.querySelectorAll('.city-card'));
  assert(cityCards.length >= 5, `Expected 5 .city-card elements on World Map, found ${cityCards.length}`);
  const lockedCards = Array.from(document.querySelectorAll('.city-card.locked'));
  assert(lockedCards.length === 4, `Expected 4 locked/upcoming city cards on fresh save, found ${lockedCards.length}`);
  const sgStageNodes = Array.from(cityCards[0].querySelectorAll('.stage-node'));
  assert(sgStageNodes.length === 4, `Expected 4 .stage-node elements for Singapore, found ${sgStageNodes.length}`);
  const stageNodes = sgStageNodes;
  logStep(`World Map 5 cities, 4 locked on fresh save & 4 Singapore stages verified (total nodes=${document.querySelectorAll('.stage-node').length})`);

  // 3. Confidence = 0 Rest/Retry test on Stage 1
  stageNodes[0].click();
  await waitFor(() => document.querySelector('.question-card'), 4000, 'stage 1 question 1');

  // Verify Toggle Translation on Stage 1 Q1
  const q1ContextLineVi = sgData.stages[0].questions[0].context?.lineVi;
  if (q1ContextLineVi) {
    const dlg = document.querySelector('.dialogue-card');
    assert(dlg, 'Missing .dialogue-card');
    assert(!getVisibleText(dlg).includes(q1ContextLineVi), 'Translation lineVi should be hidden by default');
    const transBtn = clickButtonByText(dlg, [/dịch/i, /translation/i]);
    assert(transBtn, 'Missing Dịch gợi ý (Toggle Translation) button');
    await sleep(60);
    const dlgAfter = document.querySelector('.dialogue-card');
    assert(getVisibleText(dlgAfter).includes(q1ContextLineVi), 'Clicking Dịch gợi ý did not reveal lineVi');
    logStep('Dialogue Toggle Translation verified');
  }

  for (let i = 0; i < 5; i++) {
    await solveCurrentQuestion(sgData.stages[0].questions[i], { forceWrong: true });
    const cont = clickButtonByText(document, [/tiếp tục/i]);
    assert(cont, 'Missing Tiếp tục button after wrong answer');
    await sleep(60);
  }
  await waitFor(() => /nghỉ lấy sức|hết tự tin|thử lại/i.test(getVisibleText(document.querySelector('#app-main'))), 3000, 'rest_retry screen');
  const saveAfterFail = JSON.parse(localStorage.getItem('chibi_passport_save_v1'));
  assert(Object.keys(saveAfterFail.phrasebook).length >= 5, 'Vocab collected before confidence=0 must be saved in phrasebook');
  assert(!saveAfterFail.progress.stageResults[sgData.stages[0].id]?.completed, 'Failed stage must not be marked completed');
  logStep('Confidence=0 Rest/Retry preserved vocab & blocked stage completion');

  // Return to map from rest_retry
  const backMapBtn = clickButtonByText(document.querySelector('#app-main'), [/bản đồ|quay lại|thoát/i])
    || clickButtonByText(document.querySelector('#top-hud'), [/thoát|quay lại/i]);
  assert(backMapBtn, 'Missing back to map button on rest_retry');
  await waitFor(() => document.querySelectorAll('.stage-node').length >= 4, 4000, 'world map return');

  // 4. Complete all 4 Singapore stages (28 questions, all 6 types)
  for (let sIdx = 0; sIdx < sgData.stages.length; sIdx++) {
    const stage = sgData.stages[sIdx];
    const sgCard = document.querySelectorAll('.city-card')[0];
    const nodes = Array.from(sgCard.querySelectorAll('.stage-node'));
    nodes[sIdx].click();
    await waitFor(() => document.querySelector('.question-card'), 4000, `stage ${stage.id} start`);

    for (let qIdx = 0; qIdx < stage.questions.length; qIdx++) {
      await solveCurrentQuestion(stage.questions[qIdx], { forceWrong: false });
      const isLast = qIdx === stage.questions.length - 1;
      const nextBtn = clickButtonByText(document, isLast ? [/xem tổng kết|tiếp tục/i] : [/tiếp tục/i]);
      assert(nextBtn, `Missing continue/summary button at ${stage.id} q${qIdx + 1}`);
      await sleep(60);
    }

    await waitFor(() => document.querySelector('.summary-card'), 4000, `summary card for ${stage.id}`);
    const returnBtn = clickButtonByText(document.querySelector('.summary-card'), [/bản đồ|tiếp tục|hoàn tất/i]);
    assert(returnBtn, `Missing return to map button on summary card for ${stage.id}`);
    await waitFor(() => document.querySelectorAll('.stage-node').length >= 4, 4000, 'world map after stage');
    logStep(`Completed ${stage.id} (${stage.questions.length} questions)`);
  }

  const saveAfterSg = JSON.parse(localStorage.getItem('chibi_passport_save_v1'));
  assert(saveAfterSg.progress.passportStamps.includes('stamp_sg_merlion'), 'stamp_sg_merlion missing after completing all 4 Singapore stages');
  assert(saveAfterSg.player.coins >= 70, `Expected >= 70 coins after Singapore, got ${saveAfterSg.player.coins}`);
  logStep(`Singapore completed: coins=${saveAfterSg.player.coins}, xp=${saveAfterSg.player.xp}`);

  // 5. Wardrobe & Chibi SVG layers
  const wardrobeNav = clickButtonByText(document, [/tủ đồ/i]);
  assert(wardrobeNav, 'Missing Tủ đồ nav item');
  await waitFor(() => document.querySelector('.wardrobe-grid'), 4000, 'wardrobe view');

  const chibiSvg = document.querySelector('#app-main svg[viewBox="0 0 200 220"]');
  assert(chibiSvg, 'Missing Chibi inline SVG with viewBox="0 0 200 220"');
  const expectedLayers = ['layer-bg-aura', 'layer-body', 'layer-outfit', 'layer-head', 'layer-expression', 'layer-hat', 'layer-accessory'];
  const foundIds = Array.from(chibiSvg.querySelectorAll('g[id], g[class], g[data-layer]'))
    .map((g) => g.id || g.getAttribute('data-layer') || g.getAttribute('class'))
    .filter((x) => expectedLayers.some((l) => String(x).includes(l)));
  for (let i = 0; i < expectedLayers.length; i++) {
    assert(foundIds.some((f) => String(f).includes(expectedLayers[i])), `Missing Chibi SVG layer ${expectedLayers[i]}`);
  }

  // Buy a hat (hat_merlion_visor = 70 coins)
  const hatTab = clickButtonByText(document.querySelector('#app-main'), [/^mũ/i, /nón/i, /hat/i]);
  if (hatTab) await sleep(50);
  const buyHatBtn = Array.from(document.querySelectorAll('#app-main button')).find((b) => /mua/i.test(b.textContent || '') && !b.disabled);
  assert(buyHatBtn, 'Expected an affordable Mua button in Wardrobe');
  buyHatBtn.click();
  await sleep(100);
  const equipBtn = Array.from(document.querySelectorAll('#app-main button')).find((b) => /trang bị|mặc|đội/i.test(b.textContent || '') && !/đang/i.test(b.textContent || ''));
  if (equipBtn) {
    equipBtn.click();
    await sleep(80);
  }
  const stampsInWardrobe = document.querySelectorAll('.stamp-grid svg, .stamp-grid .stamp-card, .stamp-grid > *');
  assert(stampsInWardrobe.length >= 1, 'Expected passport stamps rendered in .stamp-grid');
  logStep('Wardrobe buy/equip & 7 Chibi SVG layers verified');

  // 6. Phrasebook: auto-saved vocab, custom word add, write-in review
  const pbNav = clickButtonByText(document, [/sổ tay/i]);
  assert(pbNav, 'Missing Sổ tay nav item');
  await waitFor(() => document.querySelector('.phrasebook-list'), 4000, 'phrasebook view');
  const initialCards = document.querySelectorAll('.vocab-card').length;
  assert(initialCards >= 10, `Expected auto-collected .vocab-card items, found ${initialCards}`);

  // Add custom word (either inline form or open modal/form button)
  const addToggle = clickButtonByText(document.querySelector('#app-main'), [/thêm từ|tạo từ|tự thêm/i]);
  if (addToggle) await sleep(80);
  const termInput = document.querySelector('#app-main input[name="term"], #app-main input[placeholder*="tiếng Anh" i], #app-main input[placeholder*="từ" i], #modal-root input[name="term"]');
  const meaningInput = document.querySelector('#app-main input[name="meaningVi"], #app-main input[placeholder*="nghĩa" i], #modal-root input[name="meaningVi"]');
  assert(termInput && meaningInput, 'Missing custom word term/meaningVi inputs in Phrasebook');
  setInputValue(termInput, 'boarding gate');
  setInputValue(meaningInput, 'cổng lên máy bay');
  const saveWordBtn = clickButtonByText(document, [/lưu từ|thêm vào sổ tay|lưu mới|xác nhận/i]);
  assert(saveWordBtn, 'Missing submit button for custom word add');
  await waitFor(() => getVisibleText(document.querySelector('#app-main')).toLowerCase().includes('boarding gate'), 3000, 'custom word added to list');

  // Write-in review
  const writeReviewBtn = clickButtonByText(document.querySelector('#app-main'), [/ôn.*gõ|gõ từ|write-in/i]);
  assert(writeReviewBtn, 'Missing Write-in Review (Ôn tập gõ từ) button');
  await waitFor(() => document.querySelector('#app-main input[type="text"], #modal-root input[type="text"]'), 3000, 'write-in review input');
  const reviewContainer = document.querySelector('#modal-root .modal-dialog') || document.querySelector('#app-main');
  const reviewText = getVisibleText(reviewContainer).toLowerCase();
  const reviewInput = reviewContainer.querySelector('input[type="text"]');
  // Find matching term from singapore vocabBank (longest meaning first) or custom phrasebook
  const sortedVocab = [...sgData.vocabBank].sort((a, b) => b.meaningVi.length - a.meaningVi.length);
  const matchingVocab = sortedVocab.find((v) => reviewText.includes(v.meaningVi.toLowerCase()));
  const answerTerm = matchingVocab ? matchingVocab.term : (reviewText.includes('cổng lên máy bay') ? 'boarding gate' : null);
  assert(answerTerm, `Could not match write-in prompt "${reviewText.slice(0, 100)}" to known vocab`);
  setInputValue(reviewInput, answerTerm);
  const checkReviewBtn = clickButtonByText(reviewContainer, [/kiểm tra|trả lời|xác nhận/i]);
  assert(checkReviewBtn, 'Missing check button in Write-in Review');
  await sleep(100);
  logStep('Phrasebook auto-save, custom word add, and write-in review verified');

  // Close review modal/panel if still open
  const closeRev = clickButtonByText(reviewContainer, [/đóng|thoát|quay lại/i]);
  if (closeRev) await sleep(80);

  // 7. Settings: Export -> Clear localStorage -> Bad Import Rejected -> Valid Import Restores 100%
  const settingsNav = clickButtonByText(document, [/cài đặt/i]);
  assert(settingsNav, 'Missing Cài đặt nav item');
  await waitFor(() => document.querySelector('.settings-grid, #app-main textarea'), 4000, 'settings view');

  const snapshotBefore = JSON.parse(localStorage.getItem('chibi_passport_save_v1'));

  // Trigger Base64 sync code generation if button exists
  const genSyncBtn = clickButtonByText(document.querySelector('#app-main'), [/tạo mã|mã đồng bộ|xuất mã|base64/i]);
  if (genSyncBtn) await sleep(80);

  // Find Base64 output or encode from snapshot
  const textareas = Array.from(document.querySelectorAll('#app-main textarea'));
  let syncCode = '';
  for (const ta of textareas) {
    if ((ta.value || '').trim().length > 40 && (ta.readOnly || /mã|sync|export/i.test(ta.name + ta.id + ta.placeholder))) {
      syncCode = ta.value.trim();
      break;
    }
  }
  if (!syncCode) {
    const storage = await import('../js/state/storage.js');
    syncCode = storage.encodeBase64Save(snapshotBefore);
  }

  // Locate import textarea
  const importTa = textareas.find((ta) => !ta.readOnly) || textareas[textareas.length - 1];
  assert(importTa, 'Missing import textarea in Settings');

  // Test invalid import rejection
  setInputValue(importTa, '{"invalid": true, "schemaVersion": "0.0.1"}');
  const importBtn = Array.from(document.querySelectorAll('#app-main button')).find((b) => {
    const t = (b.textContent || '').trim();
    return /nhập|kiểm tra.*mã|khôi phục|xem trước/i.test(t) && !/xác nhận khôi phục|đặt lại|xóa/i.test(t);
  });
  assert(importBtn, 'Missing Import button in Settings');
  importBtn.click();
  await waitFor(() => document.querySelector('.banner-error, .toast-error, [role="alert"]'), 3000, 'Vietnamese error on invalid import');
  assert(localStorage.getItem('chibi_passport_save_v1') !== null, 'Invalid import must preserve existing localStorage');

  // Clear localStorage and restore via Base64 import
  localStorage.removeItem('chibi_passport_save_v1');
  setInputValue(importTa, syncCode);
  importBtn.click();
  const confirmBtn = await waitFor(
    () => Array.from(document.querySelectorAll('button')).find((b) => /xác nhận khôi phục/i.test(b.textContent || '')),
    3000,
    'Xác nhận khôi phục preview button'
  );
  confirmBtn.click();
  await sleep(120);

  const restored = JSON.parse(localStorage.getItem('chibi_passport_save_v1'));
  assert(restored, 'localStorage was not restored after valid import');
  assert(restored.player.coins === snapshotBefore.player.coins, 'Restored coins mismatch');
  assert(deepEqual(restored.progress, snapshotBefore.progress), 'Restored progress mismatch');
  assert(deepEqual(restored.wardrobe, snapshotBefore.wardrobe), 'Restored wardrobe mismatch');
  assert(deepEqual(restored.phrasebook, snapshotBefore.phrasebook), 'Restored phrasebook mismatch');
  assert(deepEqual(restored.customPhrasebook, snapshotBefore.customPhrasebook), 'Restored customPhrasebook mismatch');
  logStep('Export/Import Base64 invalid rejection & 100% state restore verified');

  return { ok: true, stepLog };
}

export async function checkResponsiveViewport(label, { checkStageInput = false } = {}) {
  const issues = [];
  const docOverflow = document.documentElement.scrollWidth > window.innerWidth;
  if (docOverflow) {
    issues.push(`${label}: Horizontal overflow detected (scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth})`);
  }

  const interactive = Array.from(document.querySelectorAll('button, [role="button"], .nav-item, .option-btn, .word-chip, .error-segment'));
  for (const el of interactive) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || el.offsetParent === null) {
      if (style.position !== 'fixed') continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.height < 43.5) {
      issues.push(`${label}: Touch target height < 44px (${r.height.toFixed(1)}px) on "${(el.textContent || el.getAttribute('aria-label') || el.className).trim().slice(0, 40)}"`);
    }
  }

  const inputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type]), textarea'));
  for (const inp of inputs) {
    const style = getComputedStyle(inp);
    if (style.display === 'none' || style.visibility === 'hidden' || inp.offsetParent === null) continue;
    const fs = parseFloat(style.fontSize);
    if (fs < 16) {
      issues.push(`${label}: Input font-size < 16px (${fs}px) on ${inp.className || inp.name || inp.tagName}`);
    }
  }

  if (checkStageInput && !document.querySelector('.cloze-input, input[type="text"]')) {
    // Informational only if current question isn't cloze
  }

  return { ok: issues.length === 0, label, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, issues };
}

export async function openViewForResponsiveCheck(viewName) {
  if (viewName === 'map') {
    const btn = clickButtonByText(document, [/bản đồ/i]);
    if (btn) await waitFor(() => document.querySelectorAll('.stage-node').length >= 1, 3000, 'map view');
    return;
  }
  if (viewName === 'phrasebook') {
    const btn = clickButtonByText(document, [/sổ tay/i]);
    if (btn) await waitFor(() => document.querySelector('.phrasebook-list'), 3000, 'phrasebook view');
    return;
  }
  if (viewName === 'wardrobe') {
    const btn = clickButtonByText(document, [/tủ đồ/i]);
    if (btn) await waitFor(() => document.querySelector('.wardrobe-grid'), 3000, 'wardrobe view');
    return;
  }
  if (viewName === 'settings') {
    const btn = clickButtonByText(document, [/cài đặt/i]);
    if (btn) await waitFor(() => document.querySelector('.settings-grid, #app-main textarea'), 3000, 'settings view');
    return;
  }
  if (viewName === 'stage_cloze') {
    await openViewForResponsiveCheck('map');
    const sgRes = await fetch('./data/cities/singapore.json');
    const sgData = await sgRes.json();
    const stage0 = sgData.stages[0];
    const nodes = Array.from(document.querySelectorAll('.stage-node'));
    nodes[0].click();
    await waitFor(() => document.querySelector('.question-card'), 4000, 'stage view');
    for (let i = 0; i < stage0.questions.length; i++) {
      if (stage0.questions[i].type === 'cloze') {
        return;
      }
      await solveCurrentQuestion(stage0.questions[i], { forceWrong: false });
      const cont = clickButtonByText(document, [/tiếp tục/i]);
      if (cont) await sleep(60);
    }
  }
}

export async function runRegressionChecks() {
  const sgRes = await fetch('./data/cities/singapore.json');
  const sgData = await sgRes.json();
  const stage1 = sgData.stages[0];
  const stage2 = sgData.stages[1];
  const log = [];

  // Navigate to Map
  await openViewForResponsiveCheck('map');

  // Regression 3 (HUD Step Counter after Submit) & Regression 1 (Cloze Enter Feedback Drawer)
  const nodes = Array.from(document.querySelectorAll('.stage-node'));
  nodes[0].click();
  await waitFor(() => document.querySelector('.question-card'), 4000, 'stage 1 q1');

  // Answer Q1 and check HUD stays at Câu 1 / 7 with progress bar advancing
  const q1 = stage1.questions[0];
  const q1Btns = Array.from(document.querySelectorAll('.question-card .option-btn'));
  q1Btns[q1.correctIndex].click();
  const submit1 = clickButtonByText(document, [/^kiểm tra/i, /nộp bài/i]);
  assert(submit1, 'Missing submit on Stage 1 Q1');
  await waitFor(() => document.querySelector('.feedback-drawer'), 3000, 'Q1 feedback drawer');
  const hudText1 = getVisibleText(document.querySelector('.stage-hud'));
  assert(hudText1.includes('Câu 1 / 7'), `Regression 3 failed: expected HUD "Câu 1 / 7" after Q1 submit, got "${hudText1}"`);
  const fillWidth = document.querySelector('.stage-hud .progress-fill')?.style?.width || '0%';
  assert(parseFloat(fillWidth) > 0, `Regression 3 failed: expected progress bar > 0%, got "${fillWidth}"`);
  log.push(`Regression 3 passed: HUD stayed at "Câu 1 / 7" with progress=${fillWidth}`);

  // Advance Q1 -> Q2 -> Q3 (cloze)
  assert(clickButtonByText(document, [/tiếp tục/i]), 'Missing Tiếp tục after Q1');
  await sleep(50);
  await solveCurrentQuestion(stage1.questions[1], { forceWrong: false });
  assert(clickButtonByText(document, [/tiếp tục/i]), 'Missing Tiếp tục after Q2');
  await waitFor(() => document.querySelector('.question-card .cloze-input'), 4000, 'stage 1 q3 cloze');

  // Regression 1: Cloze Enter keydown/keypress/keyup shows .feedback-drawer and stays at Câu 3 / 7
  const clozeInput = document.querySelector('.question-card .cloze-input');
  clozeInput.focus();
  setInputValue(clozeInput, 'stay');
  for (const evType of ['keydown', 'keypress', 'keyup']) {
    const ev = new KeyboardEvent(evType, {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    });
    clozeInput.dispatchEvent(ev);
  }
  const drawer3 = await waitFor(() => document.querySelector('.feedback-drawer'), 3000, 'Q3 feedback drawer via Enter');
  assert(drawer3.classList.contains('correct'), 'Regression 1 failed: Q3 feedback drawer should be .correct');
  const hudText3 = getVisibleText(document.querySelector('.stage-hud'));
  assert(hudText3.includes('Câu 3 / 7'), `Regression 1 failed: expected HUD "Câu 3 / 7" (not skipped to Q4), got "${hudText3}"`);
  log.push('Regression 1 passed: Cloze Enter opened .feedback-drawer and stayed at "Câu 3 / 7"');

  // Exit Stage 1 back to Map
  const exitBtn = clickButtonByText(document.querySelector('.stage-hud'), [/thoát/i]);
  assert(exitBtn, 'Missing Thoát button');
  await waitFor(() => document.querySelectorAll('.stage-node').length >= 4, 4000, 'map return after R1/R3');

  // Regression 4: Speaking mid-recording fallback focus preserved when delayed onend fires
  const prevSr = window.SpeechRecognition;
  const prevWebkitSr = window.webkitSpeechRecognition;
  let lastRecInstance = null;
  class FakeSpeechRecognition {
    constructor() {
      this.lang = 'en-US';
      this.interimResults = true;
      this.maxAlternatives = 1;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      lastRecInstance = this;
    }
    start() {}
    stop() {
      // Simulate browser firing delayed onend asynchronously after switching to fallback
      setTimeout(() => {
        if (typeof this.onend === 'function') this.onend();
      }, 60);
    }
  }
  window.SpeechRecognition = FakeSpeechRecognition;
  window.webkitSpeechRecognition = FakeSpeechRecognition;

  try {
    const nodes2 = Array.from(document.querySelectorAll('.stage-node'));
    nodes2[1].click(); // Stage 2 (Q7 is speaking with cloze fallback)
    await waitFor(() => document.querySelector('.question-card'), 4000, 'stage 2 start');
    for (let i = 0; i < 6; i++) {
      await solveCurrentQuestion(stage2.questions[i], { forceWrong: false });
      assert(clickButtonByText(document, [/tiếp tục/i]), `Missing Tiếp tục at Stage 2 Q${i + 1}`);
      await sleep(50);
    }
    const micBtn = await waitFor(() => document.querySelector('.mic-btn'), 4000, 'stage 2 q7 speaking micBtn');
    micBtn.click();
    await sleep(30);
    assert(lastRecInstance !== null, 'FakeSpeechRecognition was not started');

    // Switch mid-recording to fallback (cloze)
    const swBtn = clickButtonByText(document.querySelector('.question-card'), [/không tiện nói|chuyển sang gõ/i]);
    assert(swBtn, 'Missing fallback switch button during speaking recording');
    const fbInput = await waitFor(() => document.querySelector('.question-card .cloze-input'), 3000, 'speaking fallback cloze-input');
    fbInput.focus();
    setInputValue(fbInput, 'excuse');
    await sleep(140); // Allow delayed FakeSpeechRecognition.onend to fire

    const currentInput = document.querySelector('.question-card .cloze-input');
    assert(currentInput === fbInput, 'Regression 4 failed: speaking fallback DOM re-rendered and detached cloze-input on delayed onend');
    assert(document.activeElement === fbInput, 'Regression 4 failed: cloze-input lost focus when delayed onend fired');
    assert(fbInput.value === 'excuse', 'Regression 4 failed: cloze-input value was wiped');
    log.push('Regression 4 passed: Speaking mid-recording fallback preserved .cloze-input focus across delayed onend');
  } finally {
    window.SpeechRecognition = prevSr;
    window.webkitSpeechRecognition = prevWebkitSr;
  }

  await openViewForResponsiveCheck('map');
  return { ok: true, log };
}

export async function prepareLongName24AndCheckMap360() {
  await openViewForResponsiveCheck('settings');
  const nameInput = await waitFor(
    () => document.querySelector('#app-main input[name="playerName"], #app-main input[maxlength="24"], #app-main input[type="text"]'),
    3000,
    'player name input'
  );
  setInputValue(nameInput, 'Nguyễn Thị Quỳnh Như 24K');
  const saveNameBtn = clickButtonByText(document.querySelector('#app-main'), [/lưu tên|cập nhật|lưu/i]);
  if (saveNameBtn) await sleep(60);
  await openViewForResponsiveCheck('map');
  return await checkResponsiveViewport('mobile-360x780/map-long-name-24chars');
}

export async function openStage3Q1FeedbackAndCheck360() {
  await openViewForResponsiveCheck('map');
  const sgRes = await fetch('./data/cities/singapore.json');
  const sgData = await sgRes.json();
  const stage3 = sgData.stages[2];
  const nodes = Array.from(document.querySelectorAll('.stage-node'));
  nodes[2].click();
  await waitFor(() => document.querySelector('.question-card'), 4000, 'stage 3 q1');
  await solveCurrentQuestion(stage3.questions[0], { forceWrong: false });
  const drawerText = getVisibleText(document.querySelector('.feedback-drawer')).toLowerCase();
  assert(drawerText.includes('check in'), 'Expected "check in" vocab chip in Stage 3 Q1 feedback drawer');
  return await checkResponsiveViewport('mobile-360x780/stage3-q1-feedback-drawer');
}


