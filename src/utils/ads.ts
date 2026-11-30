import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  BannerAdPluginEvents,
} from '@capacitor-community/admob';
import { BUILD } from './build';
import { track } from './analytics';

// Тестовый баннер Google. Боевой ID задаётся при сборке: VITE_ADMOB_BANNER_ID.
// Во внутреннем тестировании — всегда тестовая реклама: правила AdMob запрещают
// показы и клики по своей боевой рекламе.
const TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';
const BANNER_ID = import.meta.env.VITE_ADMOB_BANNER_ID as string | undefined;
const TESTING = !BANNER_ID || BUILD.env === 'internal';
const RETRY_MS = 60_000;

const root = () => document.documentElement.style;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let showing = false;

async function show() {
  clearTimeout(retryTimer);
  try {
    if (showing) await AdMob.removeBanner().catch(() => {});
    await AdMob.showBanner({
      adId: TESTING ? TEST_BANNER_ID : BANNER_ID!,
      isTesting: TESTING,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
    });
    showing = true;
  } catch (e) {
    console.warn('Баннер не показан:', e);
    retry();
  }
}

// Не загрузился (нет сети, нет рекламы) — место под баннер не держим, пробуем снова
function retry() {
  root().setProperty('--ad-h', '0px');
  root().setProperty('--ad-gap', '0px');
  clearTimeout(retryTimer);
  retryTimer = setTimeout(show, RETRY_MS);
}

/**
 * Баннер внизу экрана на всё время работы приложения. Обновляется сам (частота — в настройках
 * рекламного блока AdMob), поэтому показы идут всю партию, пока экран включён.
 * Под баннер резервируется место (--ad-h) и отступ от кнопок (--ad-gap), он не перекрывает игру.
 */
export async function initBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await AdMob.initialize();
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
      root().setProperty('--ad-h', `${size.height}px`);
      root().setProperty('--ad-gap', size.height > 0 ? '10px' : '0px');
    });
    await AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
      clearTimeout(retryTimer);
      track('ad_banner_loaded', { testing: TESTING });
    });
    await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (err) => {
      track('ad_banner_failed', { code: String(err?.code ?? ''), message: String(err?.message ?? '').slice(0, 90) });
      retry();
    });
    window.addEventListener('online', () => { if (retryTimer) show(); });
    await show();
  } catch (e) {
    console.warn('Реклама не инициализирована:', e);
  }
}
