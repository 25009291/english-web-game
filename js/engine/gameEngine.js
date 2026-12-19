import { claimDailyReviewCoins, getLocalDateString } from '../state/storage.js';

export const MAX_CONFIDENCE = 5;

const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
const VALID_SLOTS = new Set(['hat', 'outfit', 'accessory']);

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function updateDailyStreak(player, now = new Date()) {
  const today = getLocalDateString(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterday = getLocalDateString(yesterdayDate);

  if (player.lastActiveDate === today) {
    return;
  }
  if (player.lastActiveDate === yesterday) {
    player.dailyStreak = (player.dailyStreak || 0) + 1;
  } else {
    player.dailyStreak = 1;
  }
  player.lastActiveDate = today;
}

export function getTravelerLevel(xp) {
  const safeXp = Math.max(0, Number(xp) || 0);
  if (safeXp < 150) {
    return { level: 1, titleVi: 'Du khách Tập sự', titleEn: 'Novice Backpacker', nextLevelXp: 150 };
  }
  if (safeXp < 400) {
    return { level: 2, titleVi: 'Người bay Thường xuyên', titleEn: 'Frequent Flyer', nextLevelXp: 400 };
  }
  if (safeXp < 800) {
    return { level: 3, titleVi: 'Nhà thám hiểm Toàn cầu', titleEn: 'Global Explorer', nextLevelXp: 800 };
  }
  return { level: 4, titleVi: 'Nhà ngoại giao Lưu loát', titleEn: 'Fluent Diplomat', nextLevelXp: null };
}

export function getComboMultiplier(combo) {
  if (combo >= 5) return 2.0;
  if (combo >= 3) return 1.5;
  if (combo >= 2) return 1.2;
  return 1.0;
}

export function calculateStars(correctCount, totalQuestions, confidenceRemaining) {
  const accuracy = totalQuestions > 0 ? correctCount / totalQuestions : 0;
  if (accuracy >= 0.85 && confidenceRemaining >= 3) return 3;
  if (accuracy >= 0.65 && confidenceRemaining >= 2) return 2;
  return 1;
}

export function createStageSession(city, stage) {
  const totalQuestions = Array.isArray(stage?.questions) ? stage.questions.length : 0;
  return {
    cityId: city?.cityId ?? '',
    stageId: stage?.id ?? '',
    currentIndex: 0,
    totalQuestions,
    confidence: MAX_CONFIDENCE,
    combo: 0,
    maxCombo: 0,
    correctCount: 0,
    earnedCoins: 0,
    earnedXp: 0,
    status: 'playing',
    collectedVocabIds: [],
    lastOutcome: null
  };
}

export function submitStageAnswer(saveData, session, city, stage, question, evalResult) {
  const nextSave = cloneData(saveData);
  const nextSession = cloneData(session);
  const nowIso = new Date().toISOString();
  const isCorrect = Boolean(evalResult?.isCorrect);

  // Auto-save vocabulary encountered in this question
  const vocabIds = Array.isArray(question?.vocabIds) ? question.vocabIds : [];
  for (const vocabId of vocabIds) {
    const prev = nextSave.phrasebook[vocabId];
    if (isCorrect) {
      const nextCorrect = (prev?.correctCount ?? 0) + 1;
      const nextStatus =
        nextCorrect >= 3 ? 'mastered' : prev?.status === 'review' ? 'review' : 'new';
      nextSave.phrasebook[vocabId] = {
        status: nextStatus,
        correctCount: nextCorrect,
        wrongCount: prev?.wrongCount ?? 0,
        lastSeenAt: nowIso
      };
    } else {
      nextSave.phrasebook[vocabId] = {
        status: 'review',
        correctCount: prev?.correctCount ?? 0,
        wrongCount: (prev?.wrongCount ?? 0) + 1,
        lastSeenAt: nowIso
      };
    }

    if (!nextSession.collectedVocabIds.includes(vocabId)) {
      nextSession.collectedVocabIds.push(vocabId);
    }
  }

  let deltaCoins = 0;
  let deltaXp = 0;

  if (isCorrect) {
    nextSession.combo += 1;
    nextSession.maxCombo = Math.max(nextSession.maxCombo, nextSession.combo);
    nextSession.correctCount += 1;
    const multiplier = getComboMultiplier(nextSession.combo);
    deltaCoins = Math.round((question?.rewardCoins ?? 15) * multiplier);
    deltaXp = 10 + Math.min(nextSession.combo, 5) * 2;
    nextSave.player.coins += deltaCoins;
    nextSave.player.xp += deltaXp;
    nextSession.earnedCoins += deltaCoins;
    nextSession.earnedXp += deltaXp;
  } else {
    nextSession.combo = 0;
    nextSession.confidence = Math.max(0, nextSession.confidence - 1);
  }

  nextSession.lastOutcome = {
    questionId: question?.id ?? '',
    isCorrect,
    score: evalResult?.score ?? (isCorrect ? 1 : 0),
    canonicalAnswerEn: evalResult?.canonicalAnswerEn ?? '',
    feedbackDetailVi: evalResult?.feedbackDetailVi,
    deltaCoins,
    deltaXp,
    confidenceRemaining: nextSession.confidence,
    combo: nextSession.combo
  };

  if (nextSession.confidence === 0) {
    nextSession.status = 'rest_retry';
    return {
      nextSave,
      nextSession,
      deltaCoins,
      deltaXp,
      stageCompletedNow: false,
      stampAwarded: null,
      summary: null
    };
  }

  const questions = Array.isArray(stage?.questions) ? stage.questions : [];
  const totalQuestions = nextSession.totalQuestions || questions.length;
  const matchedIdx = questions.findIndex((q) => q.id === question?.id);
  const answeredIdx = matchedIdx >= 0 ? matchedIdx : nextSession.currentIndex;
  const isFinalQuestion = totalQuestions > 0 && answeredIdx >= totalQuestions - 1;

  if (!isFinalQuestion) {
    return {
      nextSave,
      nextSession,
      deltaCoins,
      deltaXp,
      stageCompletedNow: false,
      stampAwarded: null,
      summary: null
    };
  }

  // Stage Completed!
  nextSession.status = 'completed';
  const accuracy = totalQuestions > 0 ? nextSession.correctCount / totalQuestions : 0;
  const stars = calculateStars(nextSession.correctCount, totalQuestions, nextSession.confidence);
  const prevResult = nextSave.progress.stageResults[stage.id];
  const isFirstClear = !(prevResult && prevResult.completed);
  const baseStageCoins = stage?.rewardCoins ?? 50;

  let bonusCoins = 0;
  let bonusXp = 0;
  if (isFirstClear) {
    bonusCoins = baseStageCoins + stars * 10;
    bonusXp = 30 + stars * 10;
  } else {
    const starGain = Math.max(0, stars - (prevResult?.bestStars ?? 0));
    bonusCoins = Math.round(baseStageCoins * 0.25) + starGain * 10;
    bonusXp = 15;
  }

  nextSave.player.coins += bonusCoins;
  nextSave.player.xp += bonusXp;
  nextSession.earnedCoins += bonusCoins;
  nextSession.earnedXp += bonusXp;

  nextSave.progress.stageResults[stage.id] = {
    completed: true,
    bestStars: Math.max(prevResult?.bestStars ?? 0, stars),
    bestAccuracy: Math.max(prevResult?.bestAccuracy ?? 0, Number(accuracy.toFixed(4)))
  };

  let stampAwarded = null;
  const cityStages = Array.isArray(city?.stages) ? city.stages : [];
  const completedStagesInCity = cityStages.filter(
    (st) => nextSave.progress.stageResults[st.id]?.completed === true
  ).length;
  const bossCompleted = cityStages.some(
    (st) => st.isBossStage && nextSave.progress.stageResults[st.id]?.completed === true
  );

  if (cityStages.length > 0 && completedStagesInCity === cityStages.length && city?.stampId) {
    if (!nextSave.progress.passportStamps.includes(city.stampId)) {
      nextSave.progress.passportStamps.push(city.stampId);
      stampAwarded = city.stampId;
    }
  }

  // Record city-level unlock flag if threshold reached (80% or boss stage cleared)
  if (cityStages.length > 0 && (completedStagesInCity >= Math.ceil(cityStages.length * 0.8) || bossCompleted)) {
    const unlockMarker = `${city.cityId}:completed`;
    if (!nextSave.progress.unlockedCityIds.includes(city.cityId)) {
      nextSave.progress.unlockedCityIds.push(city.cityId);
    }
    void unlockMarker;
  }

  updateDailyStreak(nextSave.player);

  return {
    nextSave,
    nextSession,
    deltaCoins,
    deltaXp,
    stageCompletedNow: true,
    stampAwarded,
    summary: {
      stars,
      accuracy,
      correctCount: nextSession.correctCount,
      totalQuestions,
      confidenceRemaining: nextSession.confidence,
      maxCombo: nextSession.maxCombo,
      totalCoinsEarned: nextSession.earnedCoins,
      totalXpEarned: nextSession.earnedXp,
      isFirstClear,
      stampAwarded
    }
  };
}

export function buyCosmetic(saveData, item) {
  if (!item || typeof item.id !== 'string') {
    return { ok: false, errorVi: 'Vật phẩm không hợp lệ.' };
  }
  if (saveData.wardrobe.ownedIds.includes(item.id)) {
    return { ok: false, errorVi: 'Bạn đã sở hữu món đồ này rồi.' };
  }
  const price = Math.max(0, Number(item.priceCoins) || 0);
  if (saveData.player.coins < price) {
    return {
      ok: false,
      errorVi: `Bạn cần thêm ${price - saveData.player.coins} Xu Du lịch để mua món đồ này.`
    };
  }

  const nextSave = cloneData(saveData);
  nextSave.player.coins -= price;
  nextSave.wardrobe.ownedIds.push(item.id);
  return { ok: true, nextSave };
}

export function equipCosmetic(saveData, slot, itemId) {
  const nextSave = cloneData(saveData);
  if (!VALID_SLOTS.has(slot)) {
    return nextSave;
  }
  if (itemId === null) {
    nextSave.wardrobe.equipped[slot] = null;
    return nextSave;
  }
  if (typeof itemId === 'string' && nextSave.wardrobe.ownedIds.includes(itemId)) {
    nextSave.wardrobe.equipped[slot] = itemId;
  }
  return nextSave;
}

export function addCustomVocab(saveData, input = {}) {
  const term = String(input.term ?? '').trim();
  const meaningVi = String(input.meaningVi ?? '').trim();

  if (!term) {
    return { ok: false, errorVi: 'Vui lòng nhập từ hoặc mẫu câu tiếng Anh.' };
  }
  if (term.length > 120) {
    return { ok: false, errorVi: 'Từ hoặc mẫu câu tiếng Anh tối đa 120 ký tự.' };
  }
  if (!meaningVi) {
    return { ok: false, errorVi: 'Vui lòng nhập nghĩa tiếng Việt.' };
  }
  if (meaningVi.length > 200) {
    return { ok: false, errorVi: 'Nghĩa tiếng Việt tối đa 200 ký tự.' };
  }

  const nowIso = new Date().toISOString();
  const randSuffix = Math.random().toString(36).slice(2, 7);
  const entry = {
    id: `custom_${Date.now().toString(36)}_${randSuffix}`,
    term,
    meaningVi,
    status: 'new',
    correctCount: 0,
    wrongCount: 0,
    createdAt: nowIso,
    lastSeenAt: nowIso
  };

  for (const field of ['exampleEn', 'exampleVi', 'notes']) {
    const val = String(input[field] ?? '').trim();
    if (val) {
      if (val.length > 240) {
        return { ok: false, errorVi: 'Ví dụ hoặc ghi chú không được vượt quá 240 ký tự.' };
      }
      entry[field] = val;
    }
  }

  const level = String(input.level ?? '').trim();
  if (level) {
    if (!CEFR_LEVELS.has(level)) {
      return { ok: false, errorVi: 'Cấp độ CEFR không hợp lệ (chọn A1–C1).' };
    }
    entry.level = level;
  }

  const nextSave = cloneData(saveData);
  if (!Array.isArray(nextSave.customPhrasebook)) {
    nextSave.customPhrasebook = [];
  }
  nextSave.customPhrasebook.unshift(entry);

  return { ok: true, nextSave, entry };
}

export function deleteCustomVocab(saveData, entryId) {
  const nextSave = cloneData(saveData);
  if (!Array.isArray(nextSave.customPhrasebook)) {
    nextSave.customPhrasebook = [];
    return nextSave;
  }
  nextSave.customPhrasebook = nextSave.customPhrasebook.filter((item) => item.id !== entryId);
  return nextSave;
}

export function recordPhrasebookReview(saveData, { kind, id, isCorrect }) {
  const nextSave = cloneData(saveData);
  const nowIso = new Date().toISOString();
  let coinsAwarded = 0;

  if (kind === 'custom') {
    if (!Array.isArray(nextSave.customPhrasebook)) {
      nextSave.customPhrasebook = [];
    }
    const idx = nextSave.customPhrasebook.findIndex((item) => item.id === id);
    if (idx !== -1) {
      const target = nextSave.customPhrasebook[idx];
      if (isCorrect) {
        target.correctCount += 1;
        if (target.status === 'review' || target.correctCount >= 3) {
          target.status = 'mastered';
        }
      } else {
        target.wrongCount += 1;
        target.status = 'review';
      }
      target.lastSeenAt = nowIso;
    }
  } else if (kind === 'city' && id) {
    const prev = nextSave.phrasebook[id] ?? {
      status: 'new',
      correctCount: 0,
      wrongCount: 0,
      lastSeenAt: nowIso
    };
    if (isCorrect) {
      const nextCorrect = prev.correctCount + 1;
      const nextStatus =
        prev.status === 'review' || nextCorrect >= 3 ? 'mastered' : prev.status;
      nextSave.phrasebook[id] = {
        status: nextStatus,
        correctCount: nextCorrect,
        wrongCount: prev.wrongCount,
        lastSeenAt: nowIso
      };
    } else {
      nextSave.phrasebook[id] = {
        status: 'review',
        correctCount: prev.correctCount,
        wrongCount: prev.wrongCount + 1,
        lastSeenAt: nowIso
      };
    }
  }

  if (isCorrect) {
    const { awarded } = claimDailyReviewCoins(5);
    coinsAwarded = awarded;
    nextSave.player.coins += awarded;
    updateDailyStreak(nextSave.player);
  }

  return { nextSave, coinsAwarded };
}

export function isCityUnlocked(saveData, manifest, cityMeta) {
  if (!cityMeta) return false;
  if (cityMeta.available !== true) return false;

  if (saveData?.progress?.unlockedCityIds?.includes(cityMeta.cityId)) {
    return true;
  }

  const req = cityMeta.unlockRequirement;
  if (!req || !req.previousCityId) {
    return true;
  }

  const prevMeta = manifest?.cities?.find((c) => c.cityId === req.previousCityId);
  if (!prevMeta) return false;

  const prefixMap = {
    singapore: 'sg_',
    sydney: 'sy_',
    london: 'ld_',
    'new-york': 'ny_',
    oxford: 'ox_'
  };
  const prefix = prefixMap[prevMeta.cityId] ?? `${prevMeta.cityId}_`;
  const completedCount = Object.entries(saveData?.progress?.stageResults ?? {}).filter(
    ([stageId, res]) => res?.completed === true && (stageId.startsWith(prefix) || stageId.startsWith(prevMeta.cityId))
  ).length;

  const minNeeded =
    typeof req.minCompletedStages === 'number' && req.minCompletedStages > 0
      ? req.minCompletedStages
      : Math.ceil((prevMeta.stageCount || 4) * 0.8);

  return completedCount >= minNeeded || Boolean(prevMeta.stampId && saveData?.progress?.passportStamps?.includes(prevMeta.stampId));
}
