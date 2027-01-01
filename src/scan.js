// Visits a site in three fresh browser profiles (no choice, Reject, Accept) and records what each visit left behind.
import { setTimeout } from 'node:timers/promises';
import { chromium } from 'playwright';
import { findBanner, hasCookieNotice } from './banner.js';
import { BARE_HOST, stripUrl, valueShape, watchSetters } from './setby.js';
import { isLoadStatusOnly, matchPlatform } from './trackers.js';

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
 * @property {number} [settleMs]   Extra wait after the network is idle (or IDLE_MS is over), for late scripts. Default 2 s.
 * @property {number} [bannerMs]   How long to keep looking for a banner after that. Default 4 s; at least 10 s when a
 *                                 consent platform loaded or the visit must click a button the first visit found.
 */

/** Consent platforms often draw their dialog seconds after the page went quiet. */
const PLATFORM_BANNER_MS = 10_000;

/**
 * Errors that mean the connection broke while the page loaded, so a new try can go differently. Not here: requests the
 * page or browser cancelled (ERR_ABORTED, ERR_BLOCKED_BY_*), and hosts that do not exist or refuse everyone
 * (ERR_NAME_NOT_RESOLVED, ERR_CONNECTION_REFUSED), which a dead script tag gives on every visit.
 */
const BROKEN_CONNECTION =
  /ERR_(NETWORK_CHANGED|INTERNET_DISCONNECTED|NETWORK_IO_SUSPENDED|CONNECTION_(RESET|CLOSED|ABORTED|TIMED_OUT)|TIMED_OUT|ADDRESS_UNREACHABLE|EMPTY_RESPONSE)\b/;

/**
 * Statuses that refuse a visitor: bot protection (403) and rate limits (429). A page whose own scripts get one is half a
 * page. Not 404: many healthy sites have a dead script tag.
 */
const REFUSED = new Set([403, 429]);

/** The longest wait for a quiet network after the page has loaded. Some pages never go quiet (polling, live chat). */
const IDLE_MS = 10_000;

/** The longest wait for a choice to be saved, for pages that keep a request open after the click. */
const SAVE_MS = 10_000;

/** How long the page gets to answer a look at it. Only a page that hangs needs more than a moment. */
const ANSWER_MS = 30_000;

/** How long an error page gets to move on by itself: a browser check answers 403 first, then loads the real page. */
const BROWSER_CHECK_MS = 10_000;

/** How often a visit is made before kiks gives up on loading the page fully. */
const MAX_TRIES = 3;

/**
 * Scan one URL. Throws when a page could not be loaded fully or is an error page (status 400 or higher): half a page, or
 * a page that is not the site, would get a wrong grade.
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
 * A visit where no request was lost to a broken connection and the site refused none of its own scripts, trying again in
 * a fresh profile when that happened.
 * @param {Browser} browser
 * @param {string} url
 * @param {'accept' | 'reject' | null} click
 * @param {Required<ScanOptions>} opts
 */
async function visit(browser, url, click, opts) {
  for (let tries = 1; ; tries++) {
    /** @type {Map<string, string>} */
    const broken = new Map(); // request URL -> error
    const result = await visitOnce(browser, url, click, opts, broken).catch((err) => {
      if (broken.size === 0) throw err; // e.g. an unknown host or a timeout
    });
    if (result && broken.size === 0) return result;
    if (tries === MAX_TRIES) {
      const [[lost, error]] = broken;
      const more = broken.size > 1 ? ` and ${broken.size - 1} more` : '';
      throw new Error(`the page did not load fully in ${MAX_TRIES} tries, so there is no grade (${error}: ${stripUrl(lost)}${more})`);
    }
    await setTimeout(opts.settleMs); // give the network a moment to come back
  }
}

/**
 * One visit in a fresh profile. With `click`, press that banner button, reload and record what is left.
 * Returns a null run when the button was not there, could not be clicked, or is back after the reload: then the choice
 * was not saved, and the run would describe a visitor who never chose.
 * @param {Browser} browser
 * @param {string} url
 * @param {'accept' | 'reject' | null} click
 * @param {Required<ScanOptions>} opts
 * @param {Map<string, string>} broken  Filled with the requests lost to a broken connection and the site's own refused
 *                                      scripts, each with its error.
 * @returns {Promise<{ banner: ScanResult['banner'], run: Run | null }>}
 */
async function visitOnce(browser, url, click, { timeoutMs, settleMs, bannerMs }, broken) {
  // A plain Chrome user agent: some sites hide their banner from "HeadlessChrome".
  const userAgent = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`;
  const context = await browser.newContext({ userAgent });
  try {
    /** @type {Set<string>} */
    const requests = new Set();
    /** @type {Set<import('playwright').Request>} */
    const pending = new Set();
    context.on('request', (r) => {
      requests.add(r.url());
      pending.add(r);
    });
    context.on('requestfinished', (r) => pending.delete(r));
    context.on('requestfailed', (r) => {
      pending.delete(r);
      const error = r.failure()?.errorText ?? '';
      if (BROKEN_CONNECTION.test(error)) broken.set(r.url(), error);
    });
    const setters = await watchSetters(context);
    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);
    let status = 0; // of the page's last navigation: goto() only knows the first
    let pageHost = '';
    page.on('response', (r) => {
      const request = r.request();
      const { hostname } = new URL(r.url());
      if (request.isNavigationRequest()) {
        if (r.frame() === page.mainFrame()) [status, pageHost] = [r.status(), hostname];
      } else if (status < 400 && REFUSED.has(r.status()) && request.resourceType() === 'script' && sameSite(hostname, pageHost)) {
        broken.set(r.url(), `the site answered ${r.status()}`); // on an error page the page's own status is the reason
      }
    });
    const failOnErrorPage = () => {
      if (status >= 400) throw new Error(`the site answered ${status}, so there is no grade (it may block automated browsers)`);
    };
    /** @param {() => Promise<unknown>} load */
    const open = async (load) => {
      await load();
      if (status >= 400) {
        await page.waitForEvent('load', { predicate: () => status < 400, timeout: BROWSER_CHECK_MS }).catch(() => {});
        failOnErrorPage();
      }
      await settle(page, settleMs);
    };
    await open(() => page.goto(url, { waitUntil: 'load' }));

    const platform = matchPlatform(requests);
    const lookedFrom = Date.now();
    const buttons = await waitForBanner(page, click || platform ? Math.max(bannerMs, PLATFORM_BANNER_MS) : bannerMs);
    failOnErrorPage(); // the page can also move to an error page later
    const found = !!(buttons.accept || buttons.reject);
    const notice = !found && (await answer(hasCookieNotice(page)));
    const banner = { found, accept: !!buttons.accept, reject: !!buttons.reject, platform, notice };
    if (click) {
      const button = buttons[click];
      const bannerTookMs = Date.now() - lookedFrom;
      pending.clear(); // only what the click starts can be the save
      if (!button || !(await button.click().then(() => true, () => false))) return { banner, run: null };
      await waitForQuiet(page, pending, settleMs);
      requests.clear(); // the "after" run starts at the reload
      await open(() => page.reload({ waitUntil: 'load' }));
      // A banner that was late the first time is late again.
      const back = (await waitForBanner(page, bannerTookMs + bannerMs, click))[click];
      failOnErrorPage();
      if (back) return { banner, run: null };
    }
    return { banner, run: await record(page, requests, setters) };
  } finally {
    await context.close();
  }
}

/**
 * The result of a look at the page, or an error when the page does not answer. Playwright has no time limit for this,
 * and a page never answers while a script on it, or in one of its iframes, runs without end.
 * @template T
 * @param {Promise<T>} look
 * @returns {Promise<T>}
 */
function answer(look) {
  const tooLate = setTimeout(ANSWER_MS, undefined, { ref: false }).then(() => {
    throw new Error('the page stopped responding, so there is no grade (a script on it may never end)');
  });
  return Promise.race([look, tooLate]);
}

/**
 * Wait until no request has been open for `quietMs`, at most SAVE_MS. Playwright's "networkidle" can't do this: it
 * happens once per page load, so after a click it has already passed.
 * @param {Page} page
 * @param {Set<unknown>} pending  The open requests.
 * @param {number} quietMs
 */
async function waitForQuiet(page, pending, quietMs) {
  const deadline = Date.now() + SAVE_MS;
  let quietFrom = Date.now();
  while (Date.now() < deadline && Date.now() - quietFrom < quietMs) {
    await page.waitForTimeout(50);
    if (pending.size) quietFrom = Date.now();
  }
}

/**
 * Look for the banner until a button shows up or `ms` have passed. Stops at the first button: a banner's buttons
 * appear together. With `only`, other buttons don't stop it.
 * @param {Page} page
 * @param {number} ms
 * @param {'accept' | 'reject'} [only]
 */
async function waitForBanner(page, ms, only) {
  const deadline = Date.now() + ms;
  for (;;) {
    const buttons = await answer(findBanner(page));
    if ((only ? buttons[only] : buttons.accept || buttons.reject) || Date.now() >= deadline) return buttons;
    await page.waitForTimeout(250);
  }
}

/**
 * Wait for the network to go quiet and a little longer.
 * @param {Page} page
 * @param {number} settleMs
 */
async function settle(page, settleMs) {
  await page.waitForLoadState('networkidle', { timeout: IDLE_MS }).catch(() => {});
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
  const read = page
    .evaluate(() => [
      ...Object.entries(localStorage).map(([key, value]) => ({ key, value, area: /** @type {const} */ ('local') })),
      ...Object.entries(sessionStorage).map(([key, value]) => ({ key, value, area: /** @type {const} */ ('session') })),
    ])
    .catch(() => []); // storage can be blocked, e.g. on an error page
  const entries = await answer(read);
  const storage = entries.map(({ key, value, area }) => ({
    key,
    area,
    setBy: setters.storage(area, origin, key),
    valueShape: valueShape(value),
    ...(isLoadStatusOnly(key, value) && { loadStatusOnly: /** @type {const} */ (true) }),
  }));
  const thirdParty = [...requests].filter((u) => /^https?:/.test(u) && !sameSite(new URL(u).hostname, host));
  return { cookies, storage, requests: [...new Set(thirdParty.map(stripUrl))].map((url) => ({ url })) };
}
