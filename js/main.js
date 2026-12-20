import { loadSaveData } from './state/storage.js';
import { createStore } from './state/store.js';
import { loadAvailableCities, loadCosmetics, loadManifest } from './services/dataLoader.js';
import { stopSpeaking } from './services/speechService.js';
import { playSound } from './services/soundFx.js';
import { getTravelerLevel } from './engine/gameEngine.js';
import { renderWorldMapView } from './ui/worldMapView.js';
import { renderExplore3dView } from './ui/explore3dView.js';
import { renderStageView } from './ui/stageView.js';
import { renderPhrasebookView } from './ui/phrasebookView.js';
import { renderWardrobeView } from './ui/wardrobeView.js';
import { renderSettingsView } from './ui/settingsView.js';

const NAV_ITEMS = [
  { tab: 'explore', label: 'Chơi 3D', icon: '🎮' },
  { tab: 'map', label: 'Bản đồ', icon: '🗺️' },
  { tab: 'phrasebook', label: 'Sổ tay', icon: '📖' },
  { tab: 'wardrobe', label: 'Tủ đồ', icon: '🎒' },
  { tab: 'settings', label: 'Cài đặt', icon: '⚙️' }
];

const systemThemeQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

let currentThemePref = 'system';

function resolveTheme(themePref) {
  if (themePref === 'light' || themePref === 'dark') {
    return themePref;
  }
  return systemThemeQuery?.matches ? 'dark' : 'light';
}

function applyTheme(themePref) {
  currentThemePref = themePref || 'system';
  const resolved = resolveTheme(currentThemePref);
  document.documentElement.setAttribute('data-theme', resolved);
}

if (systemThemeQuery) {
  const onSystemThemeChange = () => {
    if (currentThemePref === 'system') {
      applyTheme('system');
    }
  };
  if (typeof systemThemeQuery.addEventListener === 'function') {
    systemThemeQuery.addEventListener('change', onSystemThemeChange);
  } else if (typeof systemThemeQuery.addListener === 'function') {
    systemThemeQuery.addListener(onSystemThemeChange);
  }
}

function createToastManager(toastRoot) {
  return function toast(messageVi, variant = 'info') {
    if (!toastRoot || !messageVi) return;
    const item = document.createElement('div');
    item.className = `toast${variant === 'success' ? ' toast-success' : variant === 'error' ? ' toast-error' : ''}`;
    item.setAttribute('role', 'status');
    item.textContent = String(messageVi);
    toastRoot.appendChild(item);

    setTimeout(() => {
      item.remove();
    }, 3400);
  };
}

function buildNavButton(item, activeTab, navigate, soundEnabled) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `nav-item${activeTab === item.tab ? ' active' : ''}`;
  btn.setAttribute('aria-current', activeTab === item.tab ? 'page' : 'false');

  const iconSpan = document.createElement('span');
  iconSpan.setAttribute('aria-hidden', 'true');
  iconSpan.textContent = item.icon;

  const labelSpan = document.createElement('span');
  labelSpan.textContent = item.label;

  btn.append(iconSpan, labelSpan);
  btn.addEventListener('click', () => {
    playSound('click', soundEnabled);
    navigate(item.tab);
  });
  return btn;
}

function renderTopHud(topHudEl, state, ctx) {
  if (!topHudEl) return;
  const { save, route } = state;
  const activeNavTab = route.tab === 'stage' ? 'map' : route.tab;
  const levelInfo = getTravelerLevel(save.player.xp);
  const currentResolvedTheme = resolveTheme(save.settings.theme);

  topHudEl.replaceChildren();

  // Brand button
  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'hud-brand';
  brandBtn.setAttribute('aria-label', 'Chibi Passport — Về Bản đồ Thế giới');

  const logo = document.createElement('span');
  logo.className = 'hud-brand-logo';
  logo.setAttribute('aria-hidden', 'true');
  logo.textContent = 'CP';

  const brandTextWrap = document.createElement('span');
  brandTextWrap.className = 'hud-brand-text';
  const brandTitle = document.createElement('span');
  brandTitle.textContent = 'Chibi Passport';
  const brandSub = document.createElement('span');
  brandSub.className = 'hud-brand-sub';
  brandSub.textContent = save.player.name || 'Du khách';
  brandTextWrap.append(brandTitle, brandSub);

  brandBtn.append(logo, brandTextWrap);
  brandBtn.addEventListener('click', () => {
    playSound('click', save.settings.soundFx);
    ctx.navigate('explore');
  });

  // Desktop Navigation
  const desktopNav = document.createElement('nav');
  desktopNav.className = 'desktop-nav';
  desktopNav.setAttribute('aria-label', 'Điều hướng máy tính');
  for (const item of NAV_ITEMS) {
    desktopNav.appendChild(buildNavButton(item, activeNavTab, ctx.navigate, save.settings.soundFx));
  }

  // Stats + Theme toggle
  const stats = document.createElement('div');
  stats.className = 'hud-stats';

  const levelPill = document.createElement('span');
  levelPill.className = 'hud-stat-pill hud-stat-level';
  levelPill.title = `${levelInfo.titleVi} (${save.player.xp} XP)`;
  levelPill.textContent = `Lv.${levelInfo.level} · ${levelInfo.titleVi}`;

  const coinsPill = document.createElement('span');
  coinsPill.className = 'hud-stat-pill';
  coinsPill.setAttribute('aria-label', `Số Xu Du lịch: ${save.player.coins}`);
  coinsPill.textContent = `🪙 ${save.player.coins}`;

  const streakPill = document.createElement('span');
  streakPill.className = 'hud-stat-pill';
  streakPill.setAttribute('aria-label', `Chuỗi ngày học: ${save.player.dailyStreak}`);
  streakPill.textContent = `🔥 ${save.player.dailyStreak}`;

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'btn btn-icon';
  themeBtn.setAttribute(
    'aria-label',
    currentResolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'
  );
  themeBtn.textContent = currentResolvedTheme === 'dark' ? '☀️' : '🌙';
  themeBtn.addEventListener('click', () => {
    const nextTheme = currentResolvedTheme === 'dark' ? 'light' : 'dark';
    playSound('click', save.settings.soundFx);
    ctx.store.updateSave((draft) => {
      draft.settings.theme = nextTheme;
    });
    ctx.applyTheme(nextTheme);
  });

  stats.append(levelPill, coinsPill, streakPill, themeBtn);
  topHudEl.append(brandBtn, desktopNav, stats);
}

function renderMobileNav(mobileNavEl, state, ctx) {
  if (!mobileNavEl) return;
  const { save, route } = state;
  const activeNavTab = route.tab === 'stage' ? 'map' : route.tab;

  mobileNavEl.classList.toggle('is-hidden', route.tab === 'stage');
  mobileNavEl.replaceChildren();
  for (const item of NAV_ITEMS) {
    mobileNavEl.appendChild(buildNavButton(item, activeNavTab, ctx.navigate, save.settings.soundFx));
  }
}

function renderFatalError(container, error) {
  if (!container) return;
  container.replaceChildren();
  const box = document.createElement('div');
  box.className = 'card';

  const banner = document.createElement('div');
  banner.className = 'banner-error';
  banner.textContent = `Không thể tải dữ liệu trò chơi: ${error?.message || 'Lỗi không xác định'}`;

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn btn-primary';
  retryBtn.style.marginTop = '12px';
  retryBtn.textContent = 'Tải lại trang';
  retryBtn.addEventListener('click', () => window.location.reload());

  box.append(banner, retryBtn);
  container.appendChild(box);
}

async function bootstrap() {
  const topHudEl = document.getElementById('top-hud');
  const appMainEl = document.getElementById('app-main');
  const mobileNavEl = document.getElementById('mobile-nav');
  const toastRootEl = document.getElementById('toast-root');
  const modalRootEl = document.getElementById('modal-root');

  const initialSave = loadSaveData();
  applyTheme(initialSave.settings.theme);

  const store = createStore(initialSave);
  const toast = createToastManager(toastRootEl);

  window.addEventListener('error', (event) => {
    console.error('[ChibiPassport] Unhandled error:', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('[ChibiPassport] Unhandled rejection:', event.reason);
  });

  function navigate(tab, params = {}) {
    stopSpeaking();
    if (modalRootEl) {
      modalRootEl.replaceChildren();
    }
    store.setState((prev) => ({
      route: {
        tab: tab || 'map',
        cityId: params.cityId ?? null,
        stageId: params.stageId ?? null
      },
      activeStageSession: tab === 'stage' ? prev.activeStageSession : null
    }));
  }

  const ctx = {
    store,
    navigate,
    applyTheme,
    toast
  };

  if (appMainEl) {
    appMainEl.textContent = 'Đang tải dữ liệu hành trình...';
  }

  try {
    const [manifest, cosmetics, availableCities] = await Promise.all([
      loadManifest(),
      loadCosmetics(),
      loadAvailableCities()
    ]);

    const citiesById = {};
    for (const city of availableCities) {
      citiesById[city.cityId] = city;
    }

    store.setState({ manifest, cosmetics, citiesById });
  } catch (err) {
    renderTopHud(topHudEl, store.getState(), ctx);
    renderMobileNav(mobileNavEl, store.getState(), ctx);
    renderFatalError(appMainEl, err);
    toast('Lỗi tải dữ liệu. Vui lòng chạy qua máy chủ HTTP cục bộ hoặc kiểm tra kết nối.', 'error');
    return;
  }

  let activeRouteKey = null;
  let activeCleanup = null;

  function mountRouteView(state) {
    const { route } = state;
    const nextRouteKey = `${route.tab}:${route.cityId ?? ''}:${route.stageId ?? ''}`;
    if (nextRouteKey === activeRouteKey) {
      return;
    }

    if (typeof activeCleanup === 'function') {
      try {
        activeCleanup();
      } catch {
        // Ignore view cleanup errors during route switch
      }
      activeCleanup = null;
    }

    activeRouteKey = nextRouteKey;
    appMainEl.replaceChildren();
    appMainEl.classList.toggle('is-explore-mode', route.tab === 'explore');

    let cleanupFn;
    switch (route.tab) {
      case 'explore':
        cleanupFn = renderExplore3dView(appMainEl, ctx);
        break;
      case 'stage':
        cleanupFn = renderStageView(appMainEl, ctx);
        break;
      case 'phrasebook':
        cleanupFn = renderPhrasebookView(appMainEl, ctx);
        break;
      case 'wardrobe':
        cleanupFn = renderWardrobeView(appMainEl, ctx);
        break;
      case 'settings':
        cleanupFn = renderSettingsView(appMainEl, ctx);
        break;
      case 'map':
      default:
        cleanupFn = renderWorldMapView(appMainEl, ctx);
        break;
    }

    if (typeof cleanupFn === 'function') {
      activeCleanup = cleanupFn;
    }

    appMainEl.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function syncChrome(state) {
    applyTheme(state.save.settings.theme);
    renderTopHud(topHudEl, state, ctx);
    renderMobileNav(mobileNavEl, state, ctx);
  }

  store.subscribe((state) => {
    syncChrome(state);
    mountRouteView(state);
  });

  const initialState = store.getState();
  syncChrome(initialState);
  mountRouteView(initialState);
}

bootstrap();
