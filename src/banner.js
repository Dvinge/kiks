// Finds the Accept and Reject buttons of a cookie banner on a loaded page, or a cookie notice without such buttons.
/* global document, getComputedStyle, innerHeight, innerWidth, Element, HTMLElement, ShadowRoot */

/** @typedef {import('playwright').Page} Page */
/** @typedef {import('playwright').Frame} Frame */
/** @typedef {import('playwright').Locator} Locator */

// Button or link text (accessible name, whole text), English and Danish.
// "Acceptér" is written with a precomposed é or with e + a combining accent (U+0301); both match.
export const ACCEPT_TEXT =
  /^(accept|allow|accept(e|é|e\u0301)r|tillad|godkend)( all| alle)?( cookies)?$|^(ok|okay|i agree|jeg accept(e|é|e\u0301)rer|ja tak|ok til alle( cookies)?)$|^(ja( tak)? til|yes to)( alle| all)? cookies$/i;
export const REJECT_TEXT =
  /^(reject|decline|deny|refuse|afvis)( all| alle)?( cookies)?$|^((brug )?kun (nødvendige|påkrævede)|only necessary|necessary only|ok til nødvendige)( cookies)?$|^nej tak$|^(nej( tak)? til|no to)( alle| all)? cookies$/i;

// Buttons of common consent platforms, for when the text is something else ("Ja tak", "Nej tak").
const ACCEPT_CSS = [
  '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll', // Cookiebot
  '#CybotCookiebotDialogBodyButtonAccept',
  '#onetrust-accept-btn-handler', // OneTrust
  '.cky-btn-accept', // CookieYes
  '#didomi-notice-agree-button', // Didomi
  '[data-testid="uc-accept-all-button"]', // Usercentrics (open shadow DOM, which Playwright pierces)
  '#cc-main [data-role="all"]', // orestbida/cookieconsent v3
  '.coi-banner__accept', // Cookie Information
].join(', ');
const REJECT_CSS = [
  '#CybotCookiebotDialogBodyButtonDecline',
  '#onetrust-reject-all-handler',
  '.cky-btn-reject',
  '#didomi-notice-disagree-button',
  '[data-testid="uc-deny-all-button"]',
  '#cc-main [data-role="necessary"]',
  '.coi-banner__decline:not(#updateButton)', // its "Accept selected" button has the same class
].join(', ');

/**
 * The first visible element in the frame that matches the selectors or the button/link text.
 * @param {Frame} frame
 * @param {string} css
 * @param {RegExp} text
 * @returns {Promise<Locator | null>}
 */
async function find(frame, css, text) {
  const loc = frame
    .locator(css)
    .or(frame.getByRole('button', { name: text }))
    .or(frame.getByRole('link', { name: text }))
    .filter({ visible: true })
    .first();
  return (await loc.count().catch(() => 0)) ? loc : null;
}

/**
 * Look for the banner's Accept and Reject buttons in the page and its iframes.
 * shortcut: a lone visible "OK" button anywhere counts as Accept; tighten if real scans show false banners.
 * @param {Page} page
 * @returns {Promise<{ accept: Locator | null, reject: Locator | null }>}
 */
export async function findBanner(page) {
  /** @type {Locator | null} */
  let accept = null;
  /** @type {Locator | null} */
  let reject = null;
  for (const frame of page.frames()) {
    accept ??= await find(frame, ACCEPT_CSS, ACCEPT_TEXT);
    reject ??= await find(frame, REJECT_CSS, REJECT_TEXT);
    // The banner can be drawn between the two looks; then only the second one saw it.
    if (reject && !accept) accept = await find(frame, ACCEPT_CSS, ACCEPT_TEXT);
  }
  return { accept, reject };
}

// What a visitor would call a button: real ones, and links that look or act like one.
const BUTTON_CSS =
  'button, [role="button"], input[type="button"], input[type="submit"], ' +
  'a[class*="btn" i], a[class*="button" i], a[href="#"], a[href^="javascript:" i], a:not([href])';

// Elements that can be a notice wherever they are on the page. Fixed and sticky ones can be too.
const NOTICE_CSS =
  'dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"], ' +
  '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i]';

/**
 * Whether the page shows something that looks like a cookie notice: a visible bar, dialog or element named after cookies
 * or consent, that mentions cookies and holds a button. For when findBanner found nothing.
 * @param {Page} page
 */
export async function hasCookieNotice(page) {
  for (const frame of page.frames()) {
    // A frame can go away while we look; then it shows no notice.
    if (await frameHasNotice(frame).catch(() => false)) return true;
  }
  return false;
}

/** @param {Frame} frame */
async function frameHasNotice(frame) {
  // A notice in an iframe: the bar or dialog is the iframe itself or something around it.
  let framed = false;
  if (frame.parentFrame()) {
    const iframe = await frame.frameElement();
    if (!(await iframe.isVisible())) return false;
    framed = await iframe.evaluate((node, css) => {
      for (let el = /** @type {Element | null} */ (node); el && el !== document.body; el = el.parentElement) {
        if (el.matches(css) || /fixed|sticky/.test(getComputedStyle(el).position)) return true;
      }
      return false;
    }, NOTICE_CSS);
  }
  return frame
    .locator(`a, ${BUTTON_CSS}`)
    .filter({ visible: true })
    .evaluateAll(
      (controls, { buttonCss, noticeCss, framed }) => {
        const wordCount = (/** @type {string} */ text) => text.match(/\p{L}{2,}/gu)?.length ?? 0;
        // innerText leaves out hidden text, and also what is in a shadow root
        const textOf = (/** @type {Element} */ el) =>
          [el, ...(el.shadowRoot?.children ?? [])]
            .map((e) => (e instanceof HTMLElement && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? e.innerText : ''))
            .join(' ');

        /** @type {Map<Element, { words: number, button: boolean }>} */
        const around = new Map(); // element -> the words in its links and buttons, and whether it holds a button in view
        for (const control of controls) {
          const words = wordCount(textOf(control));
          const box = control.getBoundingClientRect();
          const inView = box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
          const button = control.matches(buttonCss);
          let fixed = false;
          /** @type {Node | null} */
          let node = control;
          while ((node = node instanceof ShadowRoot ? node.host : node.parentNode)) {
            if (!(node instanceof Element)) continue;
            fixed ||= getComputedStyle(node).position === 'fixed';
            const seen = around.get(node) ?? { words: 0, button: false };
            // a fixed bar outside the window can't be scrolled to, so nobody sees it
            around.set(node, { words: seen.words + words, button: seen.button || (button && (inView || !fixed)) });
          }
        }

        return [...around].some(([el, { words, button }]) => {
          if (!button || el === document.documentElement) return false;
          if (el.querySelector('main, [role="main"]')) return false; // the page itself
          if (el === document.body) {
            if (!framed) return false;
          } else if (!el.matches(noticeCss)) {
            if (!/fixed|sticky/.test(getComputedStyle(el).position)) return false;
            if (el.querySelector('nav, [role="navigation"]')) return false; // a site menu; consent dialogs have tabs in one too
          }
          const text = textOf(el);
          // Text besides the links and buttons, so a lone "Cookies" link or "Cookie settings" button is no notice.
          return /cookie/i.test(text) && wordCount(text) > words;
        });
      },
      { buttonCss: BUTTON_CSS, noticeCss: NOTICE_CSS, framed },
    );
}
