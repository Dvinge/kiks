// Visits a site in three fresh browser profiles (no choice, Reject, Accept) and records what each visit left behind.
import { chromium } from 'playwright';
import { findBanner } from './banner.js';
import { BARE_HOST, stripUrl, valueShape, watchSetters } from './setby.js';
import { matchPlatform } from './trackers.js';

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {import('./types.js').Run} Run */
/** @typedef {import('playwright').Browser} Browser */
/** @typedef {import('playwright').Page} Page */

/**
 * The site a host belongs to: its last two labels, or the whole host for IP addresses and single labels.
 * shortcut: wrong for two-part suffixes like co.uk (a.co.uk and b.co.uk look like one site); use a public suffix list
 * if that matters.
 * @param {string} host
 */
const site = (host) => (BARE_HOST.test(host) ? host : host.split('.').slice(-2).join('.'));

/**
 * Whether a host or cookie domain belongs to the same site as the page host.
 * @param {string} domain  e.g. "www.example.com" or ".example.com"
 * @param {string} pageHost
 */
export const sameSite = (domain, pageHost) => site(domain.replace(/^\./, '').toLowerCase()) === site(pageHost.toLowerCase());

/**
 * @typedef {object} ScanOptions
 * @property {number} [timeoutMs]  Per page load and per click. Default 30 s.
 * @property {number} [settleMs]   Extra wait after the network is idle, for late scripts. Default 2 s.
 * @property {number} [bannerMs]   How long to keep looking for a banner after that. Default 4 s; at least 10 s when a
 *                                 consent platform loaded or the visit must click a button the first visit found.
 */

/** Consent platforms often draw their dialog seconds after the page went quiet. */
const PLATFORM_BANNER_MS = 10_000;

/**
 * Scan one URL.
 * @param {string} url
 * @param {ScanOptions} [options]
 * @returns {Promise<ScanResult>}
 */
export async function scan(url, { timeoutMs = 30_000, settleMs = 2_000, bannerMs = 4_000 } = {}) {
  const scannedAt = new Date().toISOString();
  const browser = await launch();
  try {
    const opts = { timeoutMs, settleMs, bannerMs };
    const before = await visit(browser, url, null, opts);
    const [reject, accept] = await Promise.all([
      before.banner.reject ? visit(browser, url, 'reject', opts) : null,
      before.banner.accept ? visit(browser, url, 'accept', opts) : null,
    ]);
    return {
      url,
      scannedAt,
      banner: before.banner,
      // the first visit clicks nothing, so its run is never null
      runs: { before: /** @type {Run} */ (before.run), reject: reject?.run ?? null, accept: accept?.run ?? null },
    };
  } finally {
    await browser.close();
  }
}

async function launch() {
  try {
    return await chromium.launch();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/Executable doesn't exist|playwright install/i.test(msg)) {
      throw new Error('Chromium is not installed. Run: npx playwright install chromium', { cause: err });
    }
    throw err;
  }
}

/**
 * One visit in a fresh profile. With `click`, press that banner button, reload and record what is left.
 * Returns a null run when the button was not there or could not be clicked.
 * @param {Browser} browser
 * @param {string} url
 * @param {'accept' | 'reject' | null} click
 * @param {Required<ScanOptions>} opts
 * @returns {Promise<{ banner: ScanResult['banner'], run: Run | null }>}
 */
async function visit(browser, url, click, { timeoutMs, settleMs, bannerMs }) {
  // A plain Chrome user agent: some sites hide their banner from "HeadlessChrome".
  const userAgent = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`;
  const context = await browser.newContext({ userAgent });
  try {
    /** @type {Set<string>} */
    const requests = new Set();
    context.on('request', (r) => requests.add(r.url()));
    const setters = await watchSetters(context);
    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);
    await settle(page, () => page.goto(url, { waitUntil: 'load' }), timeoutMs, settleMs);

    const platform = matchPlatform(requests);
    const buttons = await waitForBanner(page, click || platform ? Math.max(bannerMs, PLATFORM_BANNER_MS) : bannerMs);
    const banner = { found: !!(buttons.accept || buttons.reject), accept: !!buttons.accept, reject: !!buttons.reject, platform };
    if (click) {
      const button = buttons[click];
      if (!button || !(await button.click().then(() => true, () => false))) return { banner, run: null };
      requests.clear(); // the "after" run starts at the click
      await settle(page, () => page.reload({ waitUntil: 'load' }), timeoutMs, settleMs);
    }
    return { banner, run: await record(page, requests, setters) };
  } finally {
    await context.close();
  }
}

/**
 * Look for the banner until a button shows up or `ms` have passed. Stops at the first button: a banner's buttons
 * appear together.
 * @param {Page} page
 * @param {number} ms
 */
async function waitForBanner(page, ms) {
  const deadline = Date.now() + ms;
  for (;;) {
    const buttons = await findBanner(page);
    if (buttons.accept || buttons.reject || Date.now() >= deadline) return buttons;
    await page.waitForTimeout(250);
  }
}

/**
 * Load, then wait for the network to go quiet and a little longer.
 * @param {Page} page
 * @param {() => Promise<unknown>} load
 * @param {number} timeoutMs
 * @param {number} settleMs
 */
async function settle(page, load, timeoutMs, settleMs) {
  await load();
  // Some pages never go idle (polling, live chat); record what is there after the timeout.
  await page.waitForLoadState('networkidle', { timeout: timeoutMs }).catch(() => {});
  await page.waitForTimeout(settleMs);
}

/**
 * What the visit left behind: cookies, the page's storage keys and requests to other sites.
 * @param {Page} page
 * @param {Set<string>} requests
 * @param {Awaited<ReturnType<typeof watchSetters>>} setters
 * @returns {Promise<Run>}
 */
async function record(page, requests, setters) {
  const { hostname: host, origin } = new URL(page.url()); // after redirects
  const jar = await page.context().cookies();
  await setters.flush();
  const cookies = jar.map((c) => ({
    name: c.name,
    domain: c.domain,
    thirdParty: !sameSite(c.domain, host),
    expires: c.expires > 0 ? new Date(c.expires * 1000).toISOString() : null,
    httpOnly: c.httpOnly,
    secure: c.secure,
    sameSite: c.sameSite,
    setBy: setters.cookie(c.name, c.domain),
    valueShape: valueShape(c.value),
  }));
  const entries = await page
    .evaluate(() => [
      ...Object.entries(localStorage).map(([key, value]) => ({ key, value, area: /** @type {const} */ ('local') })),
      ...Object.entries(sessionStorage).map(([key, value]) => ({ key, value, area: /** @type {const} */ ('session') })),
    ])
    .catch(() => []); // storage can be blocked, e.g. on an error page
  const storage = entries.map(({ key, value, area }) => ({
    key,
    area,
    setBy: setters.storage(area, origin, key),
    valueShape: valueShape(value),
  }));
  const thirdParty = [...requests].filter((u) => /^https?:/.test(u) && !sameSite(new URL(u).hostname, host));
  return { cookies, storage, requests: [...new Set(thirdParty.map(stripUrl))].map((url) => ({ url })) };
}
