/* global monogatari */

'use strict';

/**
 * =============================================================================
 * Google Analytics (GA4) + Google AdSense integration
 * =============================================================================
 *
 * This file loads Google's tags in a way that is compatible with Monogatari's
 * strict Content-Security-Policy (no inline scripts) and its service worker,
 * and keeps ads out of the gameplay screens.
 *
 * ── CONFIGURATION ──────────────────────────────────────────────────────────
 * The only place you need to edit is the GOOGLE object right below:
 *
 *  - `ANALYTICS_ID`: your GA4 Measurement ID ('G-XXXXXXXXXX').
 *    Leave the placeholder to disable Analytics.
 *  - `ADSENSE_CLIENT`: your AdSense publisher ID ('ca-pub-XXXXXXXXXXXXXXXX').
 *    Leave the placeholder to disable AdSense.
 *  - `AD_SLOT`: optional manual responsive ad unit ('1234567890'). The banner
 *    shows on the main menu and language selection screens, never in game.
 *    Leave empty to rely on Auto ads alone.
 *  - `AUTO_ADS`: load the Auto ads script (anchor ads, vignettes...). Requires
 *    Auto ads to be enabled in your AdSense account.
 *  - `CONSENT_BANNER`: show the built-in consent banner and only load AdSense
 *    after the player accepts. If you integrate a Google-certified CMP instead,
 *    set this to false and call `window.monogatariGoogle.consent(true/false)`
 *    from your CMP's callbacks.
 *
 * Both tags are skipped in the desktop (Electron/Electrobun) builds and when
 * the page is opened as a local file.
 * =============================================================================
 * */

const GOOGLE = {

  // Replace with your own values (see the comment above).
  'ANALYTICS_ID': 'G-XXXXXXXXXX',
  'ADSENSE_CLIENT': 'ca-pub-XXXXXXXXXXXXXXXX',
  'AD_SLOT': '',

  'AUTO_ADS': true,
  'CONSENT_BANNER': true,
};

(() => {
  // Key used to remember the consent choice.
  const CONSENT_KEY = 'monogatari-google-consent';

  // Consent mode v2: ad_storage and analytics_storage control the cookies
  // Google is allowed to set.
  const CONSENT_STATE = (granted) => ({
    'ad_storage': granted ? 'granted' : 'denied',
    'ad_user_data': granted ? 'granted' : 'denied',
    'ad_personalization': granted ? 'granted' : 'denied',
    'analytics_storage': granted ? 'granted' : 'denied',
  });

  const isConfigured = (value) => (
    typeof value === 'string' && value.trim() !== '' && !/[X]{6,}/i.test(value)
  );

  // The tags only make sense on a real web page (http/https), not in the
  // desktop builds (file://) or a file opened straight from the disk.
  const isWeb = () => ['http:', 'https:'].includes(window.location.protocol);

  let gtagLoaded = false;
  let adsLoaded = false;
  let bannerElement = null;

  // Google's recommended dataLayer setup. The inline config call is kept out
  // of the HTML on purpose: Monogatari's CSP doesn't allow inline scripts.
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };

  const loadScript = (src, attributes = {}) => new Promise((resolve, reject) => {
    const script = document.createElement('script');

    script.src = src;
    script.async = true;

    for (const [name, value] of Object.entries(attributes)) {
      script.setAttribute(name, value);
    }

    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error(`Could not load ${src}`)), { once: true });

    document.head.appendChild(script);
  });

  const warnPlaceholders = () => {
    if (GOOGLE.ANALYTICS_ID && !isConfigured(GOOGLE.ANALYTICS_ID)) {
      console.warn('[Google] ANALYTICS_ID in js/google.js is still a placeholder; Analytics is disabled.');
    }

    if (GOOGLE.ADSENSE_CLIENT && !isConfigured(GOOGLE.ADSENSE_CLIENT)) {
      console.warn('[Google] ADSENSE_CLIENT in js/google.js is still a placeholder; AdSense is disabled.');
    }
  };

  /**
   * Sends an event to Google Analytics when the tag is loaded. Safe to call
   * any time: it silently does nothing when Analytics is not configured.
   */
  const track = (eventName, parameters = {}) => {
    if (!gtagLoaded) {
      return;
    }

    window.gtag('event', eventName, parameters);
  };

  /**
   * Loads gtag.js and starts Google Analytics with consent mode.
   */
  const loadAnalytics = async () => {
    if (gtagLoaded || !isConfigured(GOOGLE.ANALYTICS_ID)) {
      return;
    }

    // Default everything to denied; the consent banner (or an integrated CMP)
    // upgrades the consent later. Hits sent before consent are cookieless.
    window.gtag('consent', 'default', {
      ...CONSENT_STATE(false),
      'wait_for_update': 500,
    });

    await loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GOOGLE.ANALYTICS_ID)}`);

    gtagLoaded = true;

    window.gtag('js', new Date());
    window.gtag('config', GOOGLE.ANALYTICS_ID, {
      // Monogatari never navigates between pages, so screen changes are
      // tracked manually as `screen_view` events instead.
      'send_page_view': false,
    });

    track('page_view', {
      'page_title': document.title,
      'page_location': window.location.href,
    });
  };

  /**
   * Creates the manual responsive banner slot inside the game's root element.
   * CSS (style/main.css) only shows it while the main menu or the language
   * selection screen is active, so it never covers the gameplay.
   */
  const createAdSlot = () => {
    if (!isConfigured(GOOGLE.AD_SLOT) || document.getElementById('google-ad')) {
      return;
    }

    const host = document.getElementById('monogatari');

    if (!host) {
      return;
    }

    const container = document.createElement('div');

    container.id = 'google-ad';

    const slot = document.createElement('ins');

    slot.id = 'google-ad-slot';
    slot.className = 'adsbygoogle';
    slot.style.display = 'block';
    slot.dataset.adClient = GOOGLE.ADSENSE_CLIENT;
    slot.dataset.adSlot = GOOGLE.AD_SLOT;
    slot.dataset.adFormat = 'auto';
    slot.dataset.fullWidthResponsive = 'true';

    container.appendChild(slot);
    host.appendChild(container);
  };

  /**
   * Asks AdSense to fill the manual slot (if any). Called when the ad script
   * loads, and again whenever the slot becomes visible: a slot that was hidden
   * while the ad script loaded would otherwise stay empty forever.
   */
  const refreshAds = () => {
    if (!adsLoaded || typeof window.adsbygoogle === 'undefined') {
      return;
    }

    const container = document.getElementById('google-ad');

    if (!container || getComputedStyle(container).display === 'none') {
      return;
    }

    const slot = container.querySelector('ins.adsbygoogle');

    if (slot && slot.innerHTML.trim() === '') {
      try {
        window.adsbygoogle.push({});
      } catch (error) {
        console.warn('[Google] AdSense push failed:', error);
      }
    }
  };

  /**
   * Loads the AdSense script (Auto ads and/or the manual slot). Only ever
   * called once consent has been granted.
   */
  const loadAds = async () => {
    if (adsLoaded || !isConfigured(GOOGLE.ADSENSE_CLIENT)) {
      return;
    }

    adsLoaded = true;

    if (isConfigured(GOOGLE.AD_SLOT)) {
      createAdSlot();
    }

    try {
      await loadScript(
        `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(GOOGLE.ADSENSE_CLIENT)}`,
        {
          'crossorigin': 'anonymous',
          'data-ad-client': GOOGLE.ADSENSE_CLIENT,
        },
      );

      refreshAds();
    } catch (error) {
      console.warn('[Google] AdSense script failed to load:', error);
    }
  };

  /**
   * Records and applies a consent decision. Call this from your own CMP's
   * callbacks (see the header comment) when CONSENT_BANNER is set to false.
   */
  const applyConsent = (granted) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
    } catch {
      // Storage unavailable (private browsing, disabled cookies...).
    }

    window.gtag('consent', 'update', CONSENT_STATE(granted));

    track('consent_update', {
      'consent_status': granted ? 'granted' : 'denied',
    });
  };

  const hideBanner = () => {
    if (bannerElement) {
      bannerElement.remove();
      bannerElement = null;
    }
  };

  const decide = (granted) => {
    applyConsent(granted);

    if (granted) {
      loadAds();
    }

    hideBanner();
  };

  /**
   * Shows the built-in consent banner. Exposed so you can reopen it from a
   * settings screen ("Cookie settings" button).
   */
  const showConsentBanner = () => {
    if (bannerElement) {
      return;
    }

    bannerElement = document.createElement('div');

    bannerElement.id = 'google-consent';
    bannerElement.setAttribute('role', 'dialog');
    bannerElement.setAttribute('aria-modal', 'true');
    bannerElement.setAttribute('aria-label', 'Privacy choices');
    bannerElement.innerHTML = `
      <p>
        This game uses cookies from Google to measure how players use it and
        to show ads.
        <a href="https://policies.google.com/technologies/cookies" target="_blank" rel="noopener noreferrer">Learn more</a>
        about how Google uses data.
      </p>
      <div id="google-consent-buttons">
        <button id="google-consent-accept" type="button">Accept</button>
        <button id="google-consent-decline" type="button">Decline</button>
      </div>
    `;

    bannerElement.querySelector('#google-consent-accept').addEventListener('click', () => decide(true));
    bannerElement.querySelector('#google-consent-decline').addEventListener('click', () => decide(false));

    document.body.appendChild(bannerElement);
  };

  /**
   * Tracks the screen the player is on (main menu, game, save...). Monogatari
   * toggles screens with the `.active` class, so a MutationObserver on the
   * game root catches every change.
   */
  const observeScreens = () => {
    const host = document.getElementById('monogatari');

    if (!host || typeof MutationObserver === 'undefined') {
      return;
    }

    let lastScreen = null;

    const currentScreen = () => {
      const active = document.querySelectorAll('#monogatari [data-screen].active');

      if (active.length === 0) {
        return null;
      }

      // The last one in document order wins when a modal screen stays open
      // over another one.
      return active[active.length - 1].getAttribute('data-screen');
    };

    const report = () => {
      const screen = currentScreen();

      if (screen && screen !== lastScreen) {
        lastScreen = screen;

        track('screen_view', { 'screen_name': screen });
        refreshAds();
      }
    };

    const observer = new MutationObserver(report);

    observer.observe(host, { attributes: true, attributeFilter: ['class'], subtree: true });

    // The initial screen may already be active by the time the observer
    // starts (Monogatari shows it during init).
    setTimeout(report, 1000);
  };

  const storedConsent = () => {
    try {
      return window.localStorage.getItem(CONSENT_KEY);
    } catch {
      return null;
    }
  };

  const init = async () => {
    warnPlaceholders();

    if (!isWeb()) {
      console.info('[Google] Analytics and AdSense are disabled in desktop builds and on local files.');
      return;
    }

    const analytics = isConfigured(GOOGLE.ANALYTICS_ID);
    const adsense = isConfigured(GOOGLE.ADSENSE_CLIENT);

    if (!analytics && !adsense) {
      return;
    }

    if (analytics) {
      try {
        await loadAnalytics();
      } catch (error) {
        console.warn('[Google] Analytics failed to load:', error);
      }
    }

    observeScreens();

    const stored = storedConsent();

    if (stored === 'denied') {
      // Analytics stays in cookieless mode; ads never load unless the player
      // changes the decision through a CMP or the banner is reopened.
      return;
    }

    if (stored === 'granted' || !GOOGLE.CONSENT_BANNER) {
      applyConsent(true);

      if (adsense) {
        loadAds();
      }

      return;
    }

    // No decision recorded yet: ask. Analytics is already sending cookieless
    // hits in the background; AdSense waits for an accept.
    showConsentBanner();
  };

  // Public API for the rest of the game (see js/main.js) and for a custom CMP.
  window.monogatariGoogle = {
    'track': track,
    'consent': (granted) => {
      applyConsent(granted);

      if (granted) {
        loadAds();
      }
    },
    'showConsentBanner': showConsentBanner,
    'refreshAds': refreshAds,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
