# Monogatari + Google AdSense & Google Analytics

This is a standard [Monogatari](https://monogatari.io) project updated to work with
**Google AdSense** and **Google Analytics (GA4)** out of the box.

- Ads and analytics are loaded from a single configuration file: [`js/google.js`](js/google.js).
- The page's Content-Security-Policy (in [`index.html`](index.html)) already allows the
  Google domains, so no inline scripts are needed.
- The service worker ([`service-worker.js`](service-worker.js)) leaves Google's requests
  to the browser (all Google tags load from other origins, which it never caches), so
  ads and analytics keep working even though the game works offline.
- A banner ad is shown on the main menu and language selection screens only — never
  during gameplay.
- A built-in consent banner gives players a choice before AdSense loads.

## 1. Get your IDs

### Google Analytics (GA4)

1. Go to [analytics.google.com](https://analytics.google.com) and create a property for
   your game.
2. Choose **Web** as the platform and copy the **Measurement ID**
   (looks like `G-XXXXXXXXXX`).

### Google AdSense

1. Sign up at [adsense.google.com](https://adsense.google.com) and add your game's site.
   Google reviews new sites; approval can take days to weeks.
2. Your **publisher ID** is shown in the AdSense UI (looks like
   `ca-pub-1234567890123456`).
3. (Optional) Create a **Display ad unit** if you want the manual menu banner; you get a
   **slot ID** (a number like `1234567890`). You can skip this and rely on Auto ads
   alone — in that case leave `AD_SLOT` empty.
4. (Optional) Enable **Auto ads** on your site to let Google place anchor ads and
   vignettes automatically. Keep `AUTO_ADS: true` for that.

## 2. Configure the game

Open [`js/google.js`](js/google.js) and fill in the `GOOGLE` object at the top:

```js
const GOOGLE = {
  'ANALYTICS_ID': 'G-XXXXXXXXXX',          // your GA4 Measurement ID
  'ADSENSE_CLIENT': 'ca-pub-XXXXXXXXXXXXXXXX', // your AdSense publisher ID
  'AD_SLOT': '',                           // optional ad unit ID, e.g. '1234567890'
  'AUTO_ADS': true,                        // Auto ads (anchor ads, vignettes...)
  'CONSENT_BANNER': true,                  // built-in consent banner
};
```

That's it. With the placeholders untouched nothing loads, so you can develop without
errors and without sending test traffic to Google.

## 3. What gets tracked in Analytics

| Event             | When                                                          |
| ----------------- | ------------------------------------------------------------- |
| `page_view`       | The page (the game) is opened                                 |
| `screen_view`     | The player changes screen: `main`, `game`, `save`, `settings`, ... |
| `game_launch`     | The engine finishes loading                                   |
| `game_start`      | A game starts or a save is loaded                             |
| `game_end`        | The game reaches an `end` statement                           |
| `scene_change`    | The background scene changes                                  |
| `choice_presented`| A choice is shown to the player                               |
| `choice_made`     | The player picks an option                                    |
| `consent_update`  | The player accepts or declines the consent banner             |

The hooks live in [`js/main.js`](js/main.js); add your own events with
`window.monogatariGoogle.track('event_name', { param: value })`.

## 4. Ads placement

- **Menu banner** — when `AD_SLOT` is set, a responsive banner appears at the bottom of
  the main menu and the language selection screen (see the CSS rules in
  [`style/main.css`](style/main.css)). It is hidden as soon as the game starts.
- **Auto ads** — with `AUTO_ADS: true`, Google may also place anchor ads and vignettes
  between screens. In-page Auto ads can interfere with the game's layout; if that
  happens, turn that format off in your AdSense settings and keep the manual menu
  banner.

## 5. Consent and privacy

Consent mode v2 is wired up: Google's tags default to *denied* for ad and analytics
storage, and the built-in banner upgrades the consent when the player accepts. AdSense
is only loaded after an accept.

> ⚠️ **Important for EEA/UK visitors:** Google requires a *certified* Consent Management
> Platform (CMP) integrated with the IAB TCF to serve AdSense ads in the EEA/UK. The
> banner included here is a basic starting point, not a certified CMP. For production
> traffic from the EEA/UK, integrate a Google-certified CMP, set `CONSENT_BANNER: false`
> and call `window.monogatariGoogle.consent(true/false)` from your CMP's callbacks.
> You can reopen the built-in banner from your own UI with
> `window.monogatariGoogle.showConsentBanner()`.

## 6. CSP notes

The Content-Security-Policy in [`index.html`](index.html) allows:

- `script-src`: `'self'`, `blob:`, `'unsafe-eval'` (Monogatari needs these) plus the
  Google tag/ad domains;
- `frame-src`: Google's ad iframe domains (`googleads.g.doubleclick.net`,
  `securepubads.g.doubleclick.net`, `tpc.googlesyndication.com`) and Google's consent
  messages (`fundingchoicesmessages.google.com`);
- `img-src` / `connect-src`: any `https:` source.

If you add other third-party scripts later, extend `script-src`/`script-src-elem` with
their domains. Google's tags themselves are loaded by [`js/google.js`](js/google.js), so
inline scripts stay blocked.

## 6. Feedback & Share screen

A **"Feedback & Share"** screen is registered as a native Monogatari screen and gets a
button on the main menu. It offers:

- a **5-star rating** of the player's experience;
- a **feedback form** with an optional email field (`you@example.com (optional)`
  placeholder);
- **share buttons** so players can promote the game on external social media (X,
  Facebook, Reddit, WhatsApp, Telegram, copy link);
- optional **"Follow us" links** to your own social profiles.

Configure it in [`js/feedback.js`](js/feedback.js):

```js
const FEEDBACK = {
  'SERVICE': 'mailto',       // 'formspree' | 'web3forms' | 'custom' | 'mailto'
  'ID': '',                  // Formspree form id / Web3Forms access key
  'ENDPOINT': '',            // your own JSON endpoint (SERVICE: 'custom')
  'RECIPIENT_EMAIL': '',     // mailto target (SERVICE: 'mailto')
  'SHARE': { 'URL': '', 'TITLE': '', 'TAGLINE': 'Check out this visual novel!',
             'HASHTAGS': ['visualnovel', 'indiegame'] },
  'SOCIAL': {                // "Follow us" links; empty = hidden
    'x': '', 'facebook': '', 'reddit': '',
    'discord': '', 'itchio': '', 'youtube': '',
  },
};
```

**Where does the feedback go?** Pick one:

- `'formspree'` (recommended, no backend): create a free form at
  [formspree.io](https://formspree.io), then set `ID` to your form id. Feedback arrives
  in your inbox as email.
- `'web3forms'`: create an access key at [web3forms.com](https://web3forms.com) and put it
  in `ID`.
- `'custom'`: point `ENDPOINT` at your own URL that accepts a JSON POST
  (`{ rating, email, message, game, version, page }`).
- `'mailto'` (default, zero setup): opens the player's email app with the rating and
  feedback pre-filled. Good for testing; less smooth for players.

`SHARE.URL`/`SHARE.TITLE` fall back to the game's name and the page's current URL, so
sharing works even on an itch.io page or any other host you deploy to. Social profile
links appear only for the networks you fill in.

Feedback and sharing send Analytics events when GA4 is configured: `feedback_submitted`
(with the rating) and `share_click` (with the network).

## 7. Development and building

```sh
bun run serve        # dev server with live reload (http://localhost:5100)
bun run build:web    # production web build in build/web
bun run build        # desktop installers (Electron)
```

- In the desktop builds (Electron/Electrobun) and when opening `index.html` as a local
  file, both tags are skipped automatically.
- The web build (`build:web`) strips the debug library but keeps the Google integration.
- AdSense serves blanks while your site is under review; use AdSense's preview tools in
  the AdSense UI to verify placements. For GA4, enable [DebugView](https://support.google.com/analytics/answer/7201382)
  to watch your game's events arrive in real time.
