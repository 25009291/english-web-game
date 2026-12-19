function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isTtsSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function isSttSupported() {
  return typeof getSpeechRecognitionCtor() === 'function';
}

export function stopSpeaking() {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Safe no-op on restricted browsers
  }
}

export function speak(text, { lang = 'en-US', rate = 1.0 } = {}) {
  const cleanText = String(text ?? '').trim();
  if (!cleanText || !isTtsSupported()) {
    return Promise.resolve();
  }

  stopSpeaking();

  return new Promise((resolve) => {
    try {
      const utterance = new window.SpeechSynthesisUtterance(cleanText);
      utterance.lang = lang;
      const clampedRate = Math.min(1.5, Math.max(0.5, Number(rate) || 1.0));
      utterance.rate = clampedRate;

      const voices = window.speechSynthesis.getVoices?.() ?? [];
      if (voices.length > 0) {
        const exactVoice = voices.find((v) => v.lang === lang);
        const langPrefix = lang.split('-')[0];
        const fallbackVoice = voices.find((v) => v.lang && v.lang.startsWith(langPrefix));
        if (exactVoice || fallbackVoice) {
          utterance.voice = exactVoice || fallbackVoice;
        }
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);

      // Guard in case mobile Safari never fires onend
      setTimeout(finish, Math.max(3500, cleanText.length * 140));
    } catch {
      resolve();
    }
  });
}

function mapSttErrorMessage(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Quyền truy cập Micro bị từ chối. Bạn có thể chuyển sang gõ phím hoặc chọn đáp án.';
    case 'audio-capture':
      return 'Không tìm thấy Micro trên thiết bị. Hãy chuyển sang gõ phím hoặc chọn đáp án.';
    case 'no-speech':
      return 'Chưa nghe rõ giọng nói. Bạn có thể thử nói lại hoặc dùng chế độ gõ phím.';
    case 'network':
      return 'Kết nối nhận diện giọng nói bị gián đoạn. Hãy chuyển sang chế độ gõ phím để tiếp tục.';
    default:
      return 'Không thể nhận diện giọng nói lúc này. Hãy chuyển sang chế độ gõ phím hoặc chọn đáp án.';
  }
}

export function startListening({ lang = 'en-US', onInterim, onResult, onError, onEnd } = {}) {
  const RecognitionCtor = getSpeechRecognitionCtor();
  if (!RecognitionCtor) {
    if (typeof onError === 'function') {
      onError({
        code: 'unsupported',
        messageVi: 'Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy dùng chế độ gõ phím hoặc chọn đáp án.',
        shouldFallback: true
      });
    }
    if (typeof onEnd === 'function') {
      onEnd();
    }
    return { stop: () => {} };
  }

  let recognition;
  let stopped = false;

  try {
    recognition = new RecognitionCtor();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let interimText = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }
      if (interimText && typeof onInterim === 'function') {
        onInterim(interimText.trim());
      }
      if (finalText && typeof onResult === 'function') {
        onResult(finalText.trim());
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || 'unknown';
      if (typeof onError === 'function') {
        onError({
          code,
          messageVi: mapSttErrorMessage(code),
          shouldFallback: true
        });
      }
    };

    recognition.onend = () => {
      if (typeof onEnd === 'function') {
        onEnd();
      }
    };

    recognition.start();
  } catch {
    if (typeof onError === 'function') {
      onError({
        code: 'start-failed',
        messageVi: 'Không thể khởi động Micro. Hãy chuyển sang chế độ gõ phím hoặc chọn đáp án.',
        shouldFallback: true
      });
    }
    if (typeof onEnd === 'function') {
      onEnd();
    }
    return { stop: () => {} };
  }

  return {
    stop: () => {
      if (stopped || !recognition) return;
      stopped = true;
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
  };
}
