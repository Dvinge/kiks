// Finds the Accept and Reject buttons of a cookie banner on a loaded page.

/** @typedef {import('playwright').Page} Page */
/** @typedef {import('playwright').Frame} Frame */
/** @typedef {import('playwright').Locator} Locator */

// Button or link text (accessible name, whole text), English and Danish.
// "Acceptér" is written with a precomposed é or with e + a combining accent (U+0301); both match.
export const ACCEPT_TEXT =
  /^(accept|allow|accept(e|é|e\u0301)r|tillad|godkend)( all| alle)?( cookies)?$|^(ok|okay|i agree|jeg accept(e|é|e\u0301)rer|ja tak)$/i;
export const REJECT_TEXT =
  /^(reject|decline|deny|refuse|afvis)( all| alle)?( cookies)?$|^(kun nødvendige|only necessary|necessary only)( cookies)?$|^nej tak$/i;

// Buttons of common consent platforms, for when the text is something else ("Ja tak", "Nej tak").
const ACCEPT_CSS = [
  '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll', // Cookiebot
  '#CybotCookiebotDialogBodyButtonAccept',
  '#onetrust-accept-btn-handler', // OneTrust
  '.cky-btn-accept', // CookieYes
  '#didomi-notice-agree-button', // Didomi
  '[data-testid="uc-accept-all-button"]', // Usercentrics (open shadow DOM, which Playwright pierces)
  '#cc-main [data-role="all"]', // orestbida/cookieconsent v3
].join(', ');
const REJECT_CSS = [
  '#CybotCookiebotDialogBodyButtonDecline',
  '#onetrust-reject-all-handler',
  '.cky-btn-reject',
  '#didomi-notice-disagree-button',
  '[data-testid="uc-deny-all-button"]',
  '#cc-main [data-role="necessary"]',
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
  }
  return { accept, reject };
}
