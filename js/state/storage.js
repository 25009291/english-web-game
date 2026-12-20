export const SAVE_STORAGE_KEY = 'chibi_passport_save_v1';
const DAILY_REVIEW_STORAGE_KEY = 'chibi_passport_daily_review_v1';
const DAILY_REVIEW_COINS_CAP = 50;

const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
const VOCAB_STATUSES = new Set(['new', 'review', 'mastered']);
const THEME_OPTIONS = new Set(['light', 'dark', 'system']);
const ID_PATTERN = /^[a-z0-9_-]+$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(obj, allowedKeys) {
  return Object.keys(obj).every((key) => allowedKeys.includes(key));
}

function isNonNegativeInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidIsoDateTime(value) {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  return Number.isFinite(Date.parse(value));
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDefaultWorld3dState() {
  return {
    currentCityId: 'singapore',
    currentZoneId: 'sg_zone_airport',
    unlockedZoneIds: ['sg_zone_airport'],
    completedObjectives: [],
    inspectedPropIds: [],
    inventory: ['item_passport']
  };
}

export function createDefaultSaveData() {
  return {
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    player: {
      name: 'Du khách',
      xp: 0,
      coins: 0,
      dailyStreak: 0,
      lastActiveDate: null
    },
    progress: {
      unlockedCityIds: ['singapore'],
      passportStamps: [],
      stageResults: {}
    },
    wardrobe: {
      ownedIds: ['outfit_traveler_tee', 'hat_starter_cap', 'acc_starter_backpack'],
      equipped: {
        hat: 'hat_starter_cap',
        outfit: 'outfit_traveler_tee',
        accessory: 'acc_starter_backpack'
      }
    },
    phrasebook: {},
    customPhrasebook: [],
    world3d: createDefaultWorld3dState(),
    settings: {
      theme: 'system',
      soundFx: true,
      ttsRate: 1.0,
      preferTypingOverVoice: false
    }
  };
}

export function validateSaveData(candidate) {
  if (!isPlainObject(candidate)) {
    return { ok: false, errorVi: 'Dữ liệu khôi phục phải là một đối tượng JSON hợp lệ.' };
  }

  const topAllowed = [
    'schemaVersion',
    'exportedAt',
    'player',
    'progress',
    'wardrobe',
    'phrasebook',
    'customPhrasebook',
    'world3d',
    'settings'
  ];
  if (!hasOnlyKeys(candidate, topAllowed)) {
    return { ok: false, errorVi: 'Tệp sao lưu chứa trường dữ liệu lạ không thuộc chuẩn SaveData.' };
  }

  if (candidate.schemaVersion !== '1.0.0') {
    return { ok: false, errorVi: 'Phiên bản dữ liệu (schemaVersion) không khớp chuẩn "1.0.0".' };
  }

  if (!isValidIsoDateTime(candidate.exportedAt)) {
    return { ok: false, errorVi: 'Trường thời gian xuất dữ liệu (exportedAt) không hợp lệ.' };
  }

  // player
  const p = candidate.player;
  if (!isPlainObject(p) || !hasOnlyKeys(p, ['name', 'xp', 'coins', 'dailyStreak', 'lastActiveDate'])) {
    return { ok: false, errorVi: 'Thông tin người chơi (player) bị thiếu hoặc sai cấu trúc.' };
  }
  if (typeof p.name !== 'string' || p.name.length < 1 || p.name.length > 24) {
    return { ok: false, errorVi: 'Tên người chơi phải có độ dài từ 1 đến 24 ký tự.' };
  }
  if (!isNonNegativeInt(p.xp) || !isNonNegativeInt(p.coins) || !isNonNegativeInt(p.dailyStreak)) {
    return { ok: false, errorVi: 'Chỉ số XP, Xu hoặc Chuỗi ngày phải là số nguyên không âm.' };
  }
  if (p.lastActiveDate !== null && typeof p.lastActiveDate !== 'string') {
    return { ok: false, errorVi: 'Ngày hoạt động gần nhất (lastActiveDate) không hợp lệ.' };
  }

  // progress
  const prog = candidate.progress;
  if (!isPlainObject(prog) || !hasOnlyKeys(prog, ['unlockedCityIds', 'passportStamps', 'stageResults'])) {
    return { ok: false, errorVi: 'Dữ liệu tiến trình (progress) bị thiếu hoặc sai cấu trúc.' };
  }
  if (!Array.isArray(prog.unlockedCityIds) || !prog.unlockedCityIds.every((id) => typeof id === 'string')) {
    return { ok: false, errorVi: 'Danh sách thành phố đã mở khóa không hợp lệ.' };
  }
  if (!Array.isArray(prog.passportStamps) || !prog.passportStamps.every((id) => typeof id === 'string')) {
    return { ok: false, errorVi: 'Danh sách dấu hộ chiếu không hợp lệ.' };
  }
  if (!isPlainObject(prog.stageResults)) {
    return { ok: false, errorVi: 'Kết quả các chặng (stageResults) không đúng định dạng.' };
  }
  for (const [stageId, res] of Object.entries(prog.stageResults)) {
    if (!isPlainObject(res) || !hasOnlyKeys(res, ['completed', 'bestStars', 'bestAccuracy'])) {
      return { ok: false, errorVi: `Kết quả chặng "${stageId}" thiếu trường bắt buộc hoặc có trường dư.` };
    }
    if (typeof res.completed !== 'boolean') {
      return { ok: false, errorVi: `Trạng thái hoàn thành của chặng "${stageId}" không hợp lệ.` };
    }
    if (!isNonNegativeInt(res.bestStars) || res.bestStars > 3) {
      return { ok: false, errorVi: `Số sao của chặng "${stageId}" phải là số nguyên từ 0 đến 3.` };
    }
    if (typeof res.bestAccuracy !== 'number' || !Number.isFinite(res.bestAccuracy) || res.bestAccuracy < 0 || res.bestAccuracy > 1) {
      return { ok: false, errorVi: `Độ chính xác của chặng "${stageId}" phải nằm trong khoảng 0 đến 1.` };
    }
  }

  // wardrobe
  const w = candidate.wardrobe;
  if (!isPlainObject(w) || !hasOnlyKeys(w, ['ownedIds', 'equipped'])) {
    return { ok: false, errorVi: 'Dữ liệu tủ đồ (wardrobe) bị thiếu hoặc sai cấu trúc.' };
  }
  if (!Array.isArray(w.ownedIds) || !w.ownedIds.every((id) => typeof id === 'string')) {
    return { ok: false, errorVi: 'Danh sách vật phẩm đã sở hữu không hợp lệ.' };
  }
  const eq = w.equipped;
  if (!isPlainObject(eq) || !hasOnlyKeys(eq, ['hat', 'outfit', 'accessory'])) {
    return { ok: false, errorVi: 'Thông tin trang bị hiện tại (equipped) không đúng cấu trúc.' };
  }
  for (const slot of ['hat', 'outfit', 'accessory']) {
    if (eq[slot] !== null && typeof eq[slot] !== 'string') {
      return { ok: false, errorVi: `Giá trị trang bị ở vị trí "${slot}" không hợp lệ.` };
    }
  }

  // phrasebook
  const pb = candidate.phrasebook;
  if (!isPlainObject(pb)) {
    return { ok: false, errorVi: 'Dữ liệu sổ tay từ vựng (phrasebook) không hợp lệ.' };
  }
  for (const [vocabId, entry] of Object.entries(pb)) {
    if (!isPlainObject(entry) || !hasOnlyKeys(entry, ['status', 'correctCount', 'wrongCount', 'lastSeenAt'])) {
      return { ok: false, errorVi: `Mục từ vựng "${vocabId}" trong sổ tay sai cấu trúc.` };
    }
    if (!VOCAB_STATUSES.has(entry.status)) {
      return { ok: false, errorVi: `Trạng thái của từ "${vocabId}" không hợp lệ.` };
    }
    if (!isNonNegativeInt(entry.correctCount) || !isNonNegativeInt(entry.wrongCount)) {
      return { ok: false, errorVi: `Số lần đúng/sai của từ "${vocabId}" phải là số nguyên không âm.` };
    }
    if (typeof entry.lastSeenAt !== 'string' || entry.lastSeenAt.length === 0) {
      return { ok: false, errorVi: `Thời điểm học của từ "${vocabId}" không hợp lệ.` };
    }
  }

  // customPhrasebook (optional)
  if (candidate.customPhrasebook !== undefined) {
    if (!Array.isArray(candidate.customPhrasebook)) {
      return { ok: false, errorVi: 'Danh sách từ vựng tự thêm (customPhrasebook) phải là một mảng.' };
    }
    const customAllowed = [
      'id', 'term', 'meaningVi', 'exampleEn', 'exampleVi', 'notes', 'level',
      'status', 'correctCount', 'wrongCount', 'createdAt', 'lastSeenAt'
    ];
    for (let i = 0; i < candidate.customPhrasebook.length; i += 1) {
      const item = candidate.customPhrasebook[i];
      if (!isPlainObject(item) || !hasOnlyKeys(item, customAllowed)) {
        return { ok: false, errorVi: `Từ vựng tự thêm thứ ${i + 1} sai cấu trúc.` };
      }
      if (typeof item.id !== 'string' || !ID_PATTERN.test(item.id)) {
        return { ok: false, errorVi: `Mã ID của từ tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      if (typeof item.term !== 'string' || item.term.length < 1 || item.term.length > 120) {
        return { ok: false, errorVi: `Từ tiếng Anh ở mục tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      if (typeof item.meaningVi !== 'string' || item.meaningVi.length < 1 || item.meaningVi.length > 200) {
        return { ok: false, errorVi: `Nghĩa tiếng Việt ở mục tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      for (const optKey of ['exampleEn', 'exampleVi', 'notes']) {
        if (item[optKey] !== undefined && (typeof item[optKey] !== 'string' || item[optKey].length > 240)) {
          return { ok: false, errorVi: `Trường ${optKey} của từ tự thêm thứ ${i + 1} vượt quá độ dài cho phép.` };
        }
      }
      if (item.level !== undefined && !CEFR_LEVELS.has(item.level)) {
        return { ok: false, errorVi: `Cấp độ CEFR của từ tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      if (!VOCAB_STATUSES.has(item.status)) {
        return { ok: false, errorVi: `Trạng thái của từ tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      if (!isNonNegativeInt(item.correctCount) || !isNonNegativeInt(item.wrongCount)) {
        return { ok: false, errorVi: `Số lần ôn của từ tự thêm thứ ${i + 1} không hợp lệ.` };
      }
      if (!isValidIsoDateTime(item.createdAt) || !isValidIsoDateTime(item.lastSeenAt)) {
        return { ok: false, errorVi: `Ngày tạo hoặc ngày ôn của từ tự thêm thứ ${i + 1} không hợp lệ.` };
      }
    }
  }

  // world3d (optional for backwards compatibility with legacy v1 saves)
  if (candidate.world3d !== undefined) {
    const w3 = candidate.world3d;
    const w3Allowed = [
      'currentCityId',
      'currentZoneId',
      'unlockedZoneIds',
      'completedObjectives',
      'inspectedPropIds',
      'inventory'
    ];
    if (!isPlainObject(w3) || !hasOnlyKeys(w3, w3Allowed)) {
      return { ok: false, errorVi: 'Dữ liệu thế giới 3D (world3d) không đúng cấu trúc.' };
    }
    if (typeof w3.currentCityId !== 'string' || w3.currentCityId.length < 1) {
      return { ok: false, errorVi: 'Thành phố hiện tại trong thế giới 3D không hợp lệ.' };
    }
    if (typeof w3.currentZoneId !== 'string' || w3.currentZoneId.length < 1) {
      return { ok: false, errorVi: 'Khu vực hiện tại trong thế giới 3D không hợp lệ.' };
    }
    for (const arrKey of ['unlockedZoneIds', 'completedObjectives', 'inspectedPropIds', 'inventory']) {
      if (!Array.isArray(w3[arrKey]) || !w3[arrKey].every((id) => typeof id === 'string')) {
        return { ok: false, errorVi: `Danh sách ${arrKey} trong world3d không hợp lệ.` };
      }
    }
  }

  // settings
  const s = candidate.settings;
  if (!isPlainObject(s) || !hasOnlyKeys(s, ['theme', 'soundFx', 'ttsRate', 'preferTypingOverVoice'])) {
    return { ok: false, errorVi: 'Cài đặt hệ thống (settings) bị thiếu hoặc sai cấu trúc.' };
  }
  if (!THEME_OPTIONS.has(s.theme)) {
    return { ok: false, errorVi: 'Chế độ giao diện (theme) phải là light, dark hoặc system.' };
  }
  if (typeof s.soundFx !== 'boolean' || typeof s.preferTypingOverVoice !== 'boolean') {
    return { ok: false, errorVi: 'Tùy chọn âm thanh hoặc chế độ gõ phím phải là kiểu boolean.' };
  }
  if (typeof s.ttsRate !== 'number' || !Number.isFinite(s.ttsRate) || s.ttsRate < 0.6 || s.ttsRate > 1.25) {
    return { ok: false, errorVi: 'Tốc độ đọc (ttsRate) phải nằm trong khoảng từ 0.6 đến 1.25.' };
  }

  const normalized = JSON.parse(JSON.stringify(candidate));
  normalized.customPhrasebook = Array.isArray(normalized.customPhrasebook)
    ? normalized.customPhrasebook
    : [];
  if (!normalized.world3d) {
    normalized.world3d = createDefaultWorld3dState();
  }

  return { ok: true, data: normalized };
}

export function loadSaveData() {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return createDefaultSaveData();
    }
    const parsed = JSON.parse(raw);
    const result = validateSaveData(parsed);
    if (result.ok) {
      return result.data;
    }
  } catch {
    // Fall back to clean default save if storage is unavailable or corrupted
  }
  return createDefaultSaveData();
}

export function persistSaveData(saveData) {
  try {
    const payload = {
      ...saveData,
      exportedAt: saveData.exportedAt || new Date().toISOString()
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function encodeBase64Save(saveData) {
  const payload = {
    ...saveData,
    exportedAt: new Date().toISOString()
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export function decodeImportInput(rawText) {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    return { ok: false, errorVi: 'Vui lòng dán mã đồng bộ hoặc chọn tệp JSON để nhập tiến độ.' };
  }

  let jsonText = null;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    jsonText = trimmed;
  } else {
    try {
      const compact = trimmed.replace(/\s+/g, '');
      const binary = window.atob(compact);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, errorVi: 'Mã đồng bộ Base64 không hợp lệ hoặc bị cắt thiếu ký tự.' };
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, errorVi: 'Nội dung JSON bị lỗi cú pháp, không thể đọc được.' };
  }

  return validateSaveData(parsed);
}

export function downloadSaveJson(saveData) {
  const payload = {
    ...saveData,
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chibi-passport-save-${getLocalDateString()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function claimDailyReviewCoins(amount) {
  const safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
  const today = getLocalDateString();
  let earnedToday = 0;

  try {
    const raw = window.localStorage.getItem(DAILY_REVIEW_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === today && typeof parsed.earned === 'number' && parsed.earned >= 0) {
        earnedToday = Math.floor(parsed.earned);
      }
    }
  } catch {
    earnedToday = 0;
  }

  const available = Math.max(0, DAILY_REVIEW_COINS_CAP - earnedToday);
  const awarded = Math.min(safeAmount, available);
  const nextEarned = earnedToday + awarded;

  try {
    window.localStorage.setItem(
      DAILY_REVIEW_STORAGE_KEY,
      JSON.stringify({ date: today, earned: nextEarned })
    );
  } catch {
    // Ignore storage quota errors
  }

  return {
    awarded,
    remainingToday: Math.max(0, DAILY_REVIEW_COINS_CAP - nextEarned)
  };
}
