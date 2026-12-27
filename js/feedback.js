/* global Monogatari, monogatari */

'use strict';

/**
 * =============================================================================
 * Feedback & Share screen
 * =============================================================================
 *
 * Adds a "Feedback & Share" screen (registered as a Monogatari screen
 * component, reachable from the main menu) with:
 *
 *  1. A 5-star rating of the player's experience.
 *  2. A feedback form with an optional email field.
 *  3. Share buttons so players can promote the game on external social media
 *     (X, Facebook, Reddit, WhatsApp, Telegram, copy link).
 *  4. Optional "Follow us" links to your own social profiles.
 *
 * ── CONFIGURATION ──────────────────────────────────────────────────────────
 * Everything lives in the FEEDBACK and SOCIAL objects below.
 *
 *  Where the feedback goes (pick one):
 *   - SERVICE: 'formspree'   -> ID = your form id  (https://formspree.io, free
 *                                tier, no backend needed). Recommended.
 *   - SERVICE: 'web3forms'   -> ID = your access key (https://web3forms.com).
 *   - SERVICE: 'custom'      -> ENDPOINT = your own URL that accepts JSON POST.
 *   - SERVICE: 'mailto'      -> opens the player's email app with the feedback
 *                                pre-filled. Zero setup, but not a real form.
 *  If nothing is configured, the mailto fallback is used.
 *
 *  SHARE.URL and SHARE.TITLE fall back to the game's name and current URL.
 *  SOCIAL entries are "Follow us" links; leave them empty to hide them.
 * =============================================================================
 * */

const FEEDBACK = {

  // Where the feedback goes: 'formspree' | 'web3forms' | 'custom' | 'mailto'
  'SERVICE': 'mailto',

  // Formspree form id or Web3Forms access key (see above).
  'ID': '',

  // Full URL of your own endpoint when SERVICE is 'custom'. Overrides SERVICE.
  'ENDPOINT': '',

  // mailto target; leave empty to let the player fill it in.
  'RECIPIENT_EMAIL': '',

  // Text used by the share buttons. Empty values fall back to the game's
  // name and the page's current URL.
  'SHARE': {
    'URL': '',
    'TITLE': '',
    'TAGLINE': 'Check out this visual novel!',
    'HASHTAGS': ['visualnovel', 'indiegame'],
  },

  // "Follow us" links shown under the share buttons. Empty = hidden.
  'SOCIAL': {
    'x': '',
    'facebook': '',
    'reddit': '',
    'discord': '',
    'itchio': '',
    'youtube': '',
  },
};

(() => {
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const encode = encodeURIComponent;

  const gameName = () => monogatari.setting('Name') || document.title || 'This game';

  const shareUrl = () => FEEDBACK.SHARE.URL || window.location.href;

  const shareTitle = () => FEEDBACK.SHARE.TITLE || gameName();

  const shareText = () => {
    const hashtags = FEEDBACK.SHARE.HASHTAGS.filter(Boolean).map((tag) => `#${tag.replace(/^#/, '')}`).join(' ');
    const parts = [shareTitle(), FEEDBACK.SHARE.TAGLINE, hashtags].filter(Boolean);

    return parts.join(' ');
  };

  const track = (eventName, parameters = {}) => {
    const google = window.monogatariGoogle;

    if (google && typeof google.track === 'function') {
      google.track(eventName, parameters);
    }
  };

  // Share intent URLs for each network.
  const shareLink = (network) => {
    const url = shareUrl();
    const text = shareText();

    switch (network) {
      case 'x':
        return `https://twitter.com/intent/tweet?text=${encode(text)}&url=${encode(url)}&hashtags=${encode(FEEDBACK.SHARE.HASHTAGS.filter(Boolean).join(','))}`;
      case 'facebook':
        return `https://www.facebook.com/sharer/sharer.php?u=${encode(url)}&quote=${encode(text)}`;
      case 'reddit':
        return `https://www.reddit.com/submit?url=${encode(url)}&title=${encode(text)}`;
      case 'whatsapp':
        return `https://wa.me/?text=${encode(`${text} ${url}`)}`;
      case 'telegram':
        return `https://t.me/share/url?url=${encode(url)}&text=${encode(text)}`;
      default:
        return url;
    }
  };

  const openShareLink = (network) => {
    window.open(shareLink(network), '_blank', 'noopener,noreferrer');
  };

  // Where the feedback should be sent, based on the configuration.
  const submissionTarget = () => {
    if (FEEDBACK.ENDPOINT) {
      return { 'kind': 'endpoint', 'url': FEEDBACK.ENDPOINT };
    }

    if (FEEDBACK.SERVICE === 'formspree' && FEEDBACK.ID) {
      return { 'kind': 'formspree', 'url': `https://formspree.io/f/${FEEDBACK.ID}` };
    }

    if (FEEDBACK.SERVICE === 'web3forms' && FEEDBACK.ID) {
      return { 'kind': 'web3forms', 'url': 'https://api.web3forms.com/submit' };
    }

    return { 'kind': 'mailto', 'address': FEEDBACK.RECIPIENT_EMAIL };
  };

  // "Follow us" links markup; empty when no SOCIAL url is configured.
  const socialMarkup = () => {
    const labels = {
      'x': { 'icon': 'fa-brands fa-x-twitter', 'text': 'X (Twitter)' },
      'facebook': { 'icon': 'fa-brands fa-facebook-f', 'text': 'Facebook' },
      'reddit': { 'icon': 'fa-brands fa-reddit-alien', 'text': 'Reddit' },
      'discord': { 'icon': 'fa-brands fa-discord', 'text': 'Discord' },
      'itchio': { 'icon': 'fa-brands fa-itch-io', 'text': 'itch.io' },
      'youtube': { 'icon': 'fa-brands fa-youtube', 'text': 'YouTube' },
    };

    const links = Object.entries(FEEDBACK.SOCIAL)
      .filter(([, url]) => url)
      .map(([network, url]) => {
        const label = labels[network];

        return `<a href="${url}" target="_blank" rel="noopener noreferrer" data-social="${network}"><span class="${label.icon}"></span>${label.text}</a>`;
      })
      .join('');

    return links ? `<h4>Follow us</h4><div data-content="social-links" class="feedback__social">${links}</div>` : '';
  };

  class FeedbackScreen extends Monogatari.ScreenComponent {
    static tag = 'feedback-screen';

    static init() {
      const menu = this.engine.component('main-menu');

      if (menu && menu.addButton) {
        menu.addButton({
          'string': 'Feedback & Share',
          'icon': 'fas fa-envelope',
          'data': { 'action': 'open-screen', 'open': 'feedback' },
        });
      }

      return Promise.resolve();
    }

    constructor() {
      super();

      this.props = {};
      this.state = { 'open': false, 'rating': 0, 'sending': false };
    }

    render() {
      return `
        <button class="top left" data-action="back"><span class="fas fa-arrow-left"></span><span class="visually-hidden">Back</span></button>

        <h2>Feedback &amp; Share</h2>

        <div data-content="body" class="feedback__body">

          <section class="feedback__section">
            <h3>Rate your experience</h3>
            <div data-content="stars" class="feedback__stars" role="radiogroup" aria-label="Rate your experience">
              <button type="button" data-rating="1" aria-label="1 star"><span class="fas fa-star"></span></button>
              <button type="button" data-rating="2" aria-label="2 stars"><span class="fas fa-star"></span></button>
              <button type="button" data-rating="3" aria-label="3 stars"><span class="fas fa-star"></span></button>
              <button type="button" data-rating="4" aria-label="4 stars"><span class="fas fa-star"></span></button>
              <button type="button" data-rating="5" aria-label="5 stars"><span class="fas fa-star"></span></button>
            </div>
            <p data-content="rating-label" class="feedback__rating-label">Tap a star to rate</p>
          </section>

          <section class="feedback__section">
            <h3>Your feedback</h3>
            <input data-content="email" type="email" placeholder="you@example.com (optional)" autocomplete="email" aria-label="Email (optional)">
            <textarea data-content="message" rows="4" placeholder="What did you enjoy? What could be better?"></textarea>
            <button type="button" data-content="submit" class="feedback__submit">Send feedback</button>
            <p data-content="status" class="feedback__status" role="status" aria-live="polite"></p>
          </section>

          <section class="feedback__section">
            <h3>Share this game</h3>
            <div data-content="share-buttons" class="feedback__share">
              <button type="button" data-share="x" aria-label="Share on X" title="Share on X"><span class="fa-brands fa-x-twitter"></span></button>
              <button type="button" data-share="facebook" aria-label="Share on Facebook" title="Share on Facebook"><span class="fa-brands fa-facebook-f"></span></button>
              <button type="button" data-share="reddit" aria-label="Share on Reddit" title="Share on Reddit"><span class="fa-brands fa-reddit-alien"></span></button>
              <button type="button" data-share="whatsapp" aria-label="Share on WhatsApp" title="Share on WhatsApp"><span class="fa-brands fa-whatsapp"></span></button>
              <button type="button" data-share="telegram" aria-label="Share on Telegram" title="Share on Telegram"><span class="fa-brands fa-telegram"></span></button>
              <button type="button" data-share="copy" aria-label="Copy link" title="Copy link"><span class="fas fa-link"></span></button>
            </div>
            <p data-content="share-status" class="feedback__status" role="status" aria-live="polite"></p>
            ${socialMarkup()}
          </section>

        </div>
      `;
    }

    async didMount() {
      const root = this.element().get(0);

      root.querySelectorAll('[data-rating]').forEach((button) => {
        button.addEventListener('click', () => this.setRating(Number(button.dataset.rating)));
      });

      root.querySelectorAll('[data-share]').forEach((button) => {
        button.addEventListener('click', () => this.share(button.dataset.share));
      });

      root.querySelector('[data-content="submit"]').addEventListener('click', () => this.submit());
    }

    setRating(rating) {
      this.setState({ 'rating': rating });

      const root = this.element().get(0);

      root.querySelectorAll('[data-rating]').forEach((button) => {
        button.classList.toggle('filled', Number(button.dataset.rating) <= rating);
      });

      root.querySelector('[data-content="rating-label"]').textContent = `${rating} / 5`;
    }

    setStatus(kind, text, tone = 'info') {
      const node = this.element().get(0).querySelector(`[data-content="${kind}"]`);

      if (node) {
        node.textContent = text;
        node.className = `feedback__status feedback__status--${tone}`;
      }
    }

    async share(network) {
      track('share_click', { 'network': network });

      if (network === 'copy') {
        const url = shareUrl();
        let copied = false;

        try {
          await navigator.clipboard.writeText(url);
          copied = true;
        } catch {
          try {
            const area = document.createElement('textarea');

            area.value = url;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            copied = document.execCommand('copy');
            area.remove();
          } catch {
            copied = false;
          }
        }

        const node = this.element().get(0).querySelector('[data-content="share-status"]');

        if (node) {
          node.textContent = copied ? 'Link copied!' : `Could not copy automatically: ${url}`;
          node.className = `feedback__status feedback__status--${copied ? 'success' : 'error'}`;
        }

        return;
      }

      openShareLink(network);
    }

    async submit() {
      const root = this.element().get(0);
      const email = root.querySelector('[data-content="email"]').value.trim();
      const message = root.querySelector('[data-content="message"]').value.trim();
      const rating = this.state.rating;

      if (!rating) {
        this.setStatus('status', 'Please pick a rating first.', 'error');
        return;
      }

      if (email && !EMAIL_PATTERN.test(email)) {
        this.setStatus('status', 'Please enter a valid email address, or leave it empty.', 'error');
        return;
      }

      if (this.state.sending) {
        return;
      }

      const target = submissionTarget();
      const payload = {
        'rating': rating,
        'email': email,
        'message': message,
        'game': gameName(),
        'version': monogatari.setting('Version'),
        'page': window.location.href,
      };

      // mailto fallback: hand the feedback to the player's email app.
      if (target.kind === 'mailto') {
        const subject = `Feedback for ${gameName()}`;
        const body = `Rating: ${rating} / 5\n${email ? `Email: ${email}\n` : ''}\n${message}`;

        window.location.href = `mailto:${target.address}?subject=${encode(subject)}&body=${encode(body)}`;

        this.setStatus('status', 'Your email app should open with the feedback ready — just press send there.', 'success');

        track('feedback_submitted', { 'rating': rating, 'has_email': Boolean(email) });
        return;
      }

      this.setState({ 'sending': true });

      const submitButton = root.querySelector('[data-content="submit"]');

      submitButton.disabled = true;
      this.setStatus('status', 'Sending…');

      try {
        const body = target.kind === 'web3forms'
          ? { ...payload, 'access_key': FEEDBACK.ID, 'subject': `Feedback for ${gameName()}` }
          : payload;

        const response = await fetch(target.url, {
          'method': 'POST',
          'headers': {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          'body': JSON.stringify(body),
        });

        const data = await response.json().catch(() => ({}));

        if (response.ok && (target.kind !== 'web3forms' || data.success !== false)) {
          root.querySelector('[data-content="email"]').value = '';
          root.querySelector('[data-content="message"]').value = '';
          this.setStatus('status', 'Thanks! Your feedback was sent.', 'success');

          track('feedback_submitted', { 'rating': rating, 'has_email': Boolean(email) });
        } else {
          throw new Error(data.message || `Request failed with status ${response.status}`);
        }
      } catch (error) {
        console.warn('[Feedback] Submission failed:', error);

        this.setStatus('status', 'Could not send your feedback. Check your connection and try again.', 'error');
      } finally {
        submitButton.disabled = false;
        this.setState({ 'sending': false });
      }
    }
  }

  monogatari.registerComponent(FeedbackScreen);
})();
