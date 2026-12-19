export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?;:"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array(n + 1);
  const curr = new Array(n + 1);

  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= n; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[n];
}

function similarityRatio(a, b) {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

function evaluateMcq(optionsList, correctIndex, selectedIndex) {
  const canonicalAnswerEn = optionsList?.[correctIndex]?.textEn ?? '';
  const isCorrect = typeof selectedIndex === 'number' && selectedIndex === correctIndex;
  return {
    isCorrect,
    score: isCorrect ? 1 : 0,
    canonicalAnswerEn
  };
}

function evaluateCloze(acceptedAnswers, userText) {
  const list = Array.isArray(acceptedAnswers) ? acceptedAnswers : [];
  const normInput = normalizeText(userText);
  const canonicalAnswerEn = list[0] ?? '';
  const isCorrect = normInput.length > 0 && list.some((ans) => normalizeText(ans) === normInput);
  return {
    isCorrect,
    score: isCorrect ? 1 : 0,
    canonicalAnswerEn
  };
}

function evaluateSentenceBuilder(acceptedSentences, selectedTokens) {
  const list = Array.isArray(acceptedSentences) ? acceptedSentences : [];
  const tokens = Array.isArray(selectedTokens) ? selectedTokens : [];
  const joined = normalizeText(tokens.join(' '));
  const canonicalAnswerEn = list[0] ?? '';
  const isCorrect = joined.length > 0 && list.some((s) => normalizeText(s) === joined);
  return {
    isCorrect,
    score: isCorrect ? 1 : 0,
    canonicalAnswerEn
  };
}

function evaluateErrorId(question, segmentIndex) {
  const isCorrect = typeof segmentIndex === 'number' && segmentIndex === question.errorSegmentIndex;
  const canonicalAnswerEn =
    question.correctionEn ||
    question.segments?.[question.errorSegmentIndex] ||
    '';
  return {
    isCorrect,
    score: isCorrect ? 1 : 0,
    canonicalAnswerEn
  };
}

function evaluateSpeakingVoice(question, transcript) {
  const normTranscript = normalizeText(transcript);
  const canonicalAnswerEn = question.targetSpeechEn ?? '';

  if (!normTranscript) {
    return {
      isCorrect: false,
      score: 0,
      canonicalAnswerEn,
      feedbackDetailVi: 'Chưa nhận được câu trả lời bằng giọng nói. Bạn có thể thử nói lại hoặc chuyển sang gõ phím.'
    };
  }

  const acceptedTranscripts = Array.isArray(question.acceptedTranscripts)
    ? question.acceptedTranscripts
    : [];
  if (acceptedTranscripts.some((t) => normalizeText(t) === normTranscript)) {
    return {
      isCorrect: true,
      score: 1,
      canonicalAnswerEn
    };
  }

  const keywords = Array.isArray(question.expectedKeywords) ? question.expectedKeywords : [];
  if (keywords.length === 0) {
    const fallbackScore = similarityRatio(normTranscript, normalizeText(canonicalAnswerEn));
    const threshold = question.minMatchScore ?? 0.75;
    return {
      isCorrect: fallbackScore >= threshold,
      score: fallbackScore,
      canonicalAnswerEn
    };
  }

  const transcriptTokens = normTranscript.split(' ').filter(Boolean);
  let matchedCount = 0;

  for (const kw of keywords) {
    const normKw = normalizeText(kw);
    if (!normKw) continue;
    if (normTranscript.includes(normKw)) {
      matchedCount += 1;
    } else if (!normKw.includes(' ') && transcriptTokens.some((tok) => similarityRatio(tok, normKw) >= 0.8)) {
      matchedCount += 1;
    }
  }

  const score = matchedCount / keywords.length;
  const minMatchScore = typeof question.minMatchScore === 'number' ? question.minMatchScore : 0.75;
  const isCorrect = score >= minMatchScore;

  return {
    isCorrect,
    score,
    canonicalAnswerEn,
    feedbackDetailVi: isCorrect
      ? undefined
      : `Bạn đã nói khớp ${Math.round(score * 100)}% từ khóa (cần tối thiểu ${Math.round(minMatchScore * 100)}%).`
  };
}

export function evaluateQuestion(question, userResponse = {}, options = {}) {
  if (!question || typeof question !== 'object') {
    return { isCorrect: false, score: 0, canonicalAnswerEn: '' };
  }

  switch (question.type) {
    case 'mcq':
      return evaluateMcq(question.options, question.correctIndex, userResponse.selectedIndex);

    case 'cloze':
      return evaluateCloze(question.acceptedAnswers, userResponse.text);

    case 'sentence_builder':
      return evaluateSentenceBuilder(question.acceptedSentences, userResponse.tokens);

    case 'error_id':
      return evaluateErrorId(question, userResponse.segmentIndex);

    case 'listening':
      if (question.responseMode === 'cloze') {
        return evaluateCloze(question.acceptedAnswers, userResponse.text);
      }
      return evaluateMcq(question.options, question.correctIndex, userResponse.selectedIndex);

    case 'speaking': {
      const useFallback = Boolean(userResponse.usedFallback || options.forceFallback);
      if (useFallback && question.fallback) {
        const fbResp = userResponse.fallbackResponse ?? userResponse;
        if (question.fallback.mode === 'cloze') {
          return evaluateCloze(question.fallback.acceptedAnswers, fbResp.text);
        }
        return evaluateMcq(question.fallback.options, question.fallback.correctIndex, fbResp.selectedIndex);
      }
      return evaluateSpeakingVoice(question, userResponse.transcript);
    }

    default:
      return { isCorrect: false, score: 0, canonicalAnswerEn: '' };
  }
}

export function evaluateWriteIn(userInput, targetTerm) {
  const normalizedInput = normalizeText(userInput);
  const normalizedTarget = normalizeText(targetTerm);

  if (!normalizedInput || !normalizedTarget) {
    return {
      isCorrect: false,
      normalizedInput,
      normalizedTarget
    };
  }

  let isCorrect = normalizedInput === normalizedTarget;
  if (!isCorrect && normalizedTarget.length >= 6) {
    isCorrect = similarityRatio(normalizedInput, normalizedTarget) >= 0.9;
  }

  return {
    isCorrect,
    normalizedInput,
    normalizedTarget
  };
}
