// The built-in list of well-known trackers. Only items that match an entry here count as
// tracking, whatever a site's cookies.json says. Anything else is listed as unknown and never lowers
// the grade, so an entry belongs here only when the name or host is used for nothing but tracking.

/**
 * A known tracker. An entry matches by cookie/storage name (`name`) or by request host (`host`).
 * @typedef {object} Tracker
 * @property {string} provider  Who runs it, e.g. "Google Analytics".
 * @property {'analytics' | 'advertising'} category
 * @property {RegExp} [name]    Cookie name or localStorage/sessionStorage key.
 * @property {string} [domain]  With `name`: only cookies set on this domain (or a subdomain). Not used for storage.
 * @property {string} [host]    Request host; subdomains match too.
 * @property {RegExp} [path]    With `host`: the request path must match this.
 * @property {RegExp} [except]  With `host`: requests whose host and path together match this do not count.
 */

/** @type {Tracker[]} */
export const TRACKERS = [
  { provider: 'Google Analytics', category: 'analytics', name: /^_ga(_.+)?$/ },
  { provider: 'Google Analytics', category: 'analytics', name: /^_gid$/ },
  { provider: 'Google Analytics', category: 'analytics', name: /^_gat(_.+)?$/ },
  { provider: 'Google Analytics', category: 'analytics', host: 'google-analytics.com' },
  { provider: 'Google Analytics', category: 'analytics', host: 'analytics.google.com' },
  { provider: 'Google Ads', category: 'advertising', name: /^_gcl_/ },
  // Not `__eoi`: Google lists it as security only (https://business.safety.google/adscookies/).
  { provider: 'Google Ads', category: 'advertising', name: /^__(gads|gpi)$/ },
  { provider: 'Google Ads', category: 'advertising', name: /^(IDE|test_cookie)$/, domain: 'doubleclick.net' },
  // Not the ad library's own files (Google Publisher Tag): loading them asks for no ad.
  {
    provider: 'Google Ads',
    category: 'advertising',
    host: 'doubleclick.net',
    except: /^securepubads\.g\.doubleclick\.net\/(tag\/js|pagead\/managed)\//,
  },
  // Only the ad request and the Google Ads measurement ping: the same host serves the ad library's own files.
  { provider: 'Google Ads', category: 'advertising', host: 'googlesyndication.com', path: /^\/(gampad\/ads|ccm\/collect)$/ },
  // Only the Google Ads pings: reCAPTCHA, maps, search and sign-in use the same host.
  {
    provider: 'Google Ads',
    category: 'advertising',
    host: 'google.com',
    path: /^\/(ccm\/collect$|pagead\/1p-(conversion|user-list)\/)/,
  },
  { provider: 'Google Ads', category: 'advertising', host: 'googleadservices.com' },
  { provider: 'Meta', category: 'advertising', name: /^_fb[pc]$/ },
  // Only the Pixel: the same host serves the SDK for Facebook login.
  { provider: 'Meta', category: 'advertising', host: 'connect.facebook.net', path: /^\/([^/]+\/fbevents\.js$|signals\/)/ },
  { provider: 'Meta', category: 'advertising', host: 'facebook.com', path: /^\/tr/ },
  // Matomo is often self-hosted, so only its cookie names identify it.
  { provider: 'Matomo', category: 'analytics', name: /^_pk_(id|ses|cvar|ref)(\..+)?$/ },
  { provider: 'Siteimprove', category: 'analytics', name: /^(nmstat|siteimproveses)$/ },
  { provider: 'Siteimprove', category: 'analytics', host: 'siteimproveanalytics.com' },
  { provider: 'Siteimprove', category: 'analytics', host: 'siteimproveanalytics.io' },
  { provider: 'Hotjar', category: 'analytics', name: /^_hj/ },
  { provider: 'Hotjar', category: 'analytics', host: 'hotjar.com' },
  { provider: 'Hotjar', category: 'analytics', host: 'hotjar.io' },
  { provider: 'Microsoft Clarity', category: 'analytics', name: /^_cl(ck|sk)$/ },
  { provider: 'Microsoft Clarity', category: 'analytics', host: 'clarity.ms' },
  { provider: 'Microsoft Advertising', category: 'advertising', name: /^_uet(sid|vid)$/ },
  { provider: 'Microsoft Advertising', category: 'advertising', host: 'bat.bing.com' },
  { provider: 'LinkedIn', category: 'advertising', host: 'px.ads.linkedin.com' },
  { provider: 'LinkedIn', category: 'advertising', host: 'linkedin.com', path: /^\/px/ },
  { provider: 'TikTok', category: 'advertising', name: /^_ttp$/ },
  { provider: 'TikTok', category: 'advertising', host: 'analytics.tiktok.com' },
  // The visitor ID cookies (https://experienceleague.adobe.com/en/docs/core-services/interface/data-collection/cookies/experience-cloud).
  // Not `AMCVS_*`: it only says that a session has started.
  { provider: 'Adobe', category: 'analytics', name: /^AMCV_.+(@|%40)AdobeOrg$/ },
  { provider: 'Adobe', category: 'analytics', name: /^s_ecid$/ },
  { provider: 'Adobe', category: 'advertising', name: /^demdex$/, domain: 'demdex.net' },
  { provider: 'Adobe', category: 'advertising', host: 'demdex.net' },
  // Not the cookie `C`: it says if cookies are accepted or opted out of (https://site.adform.com/privacy-center/adform-cookies/).
  { provider: 'Adform', category: 'advertising', name: /^uid$/, domain: 'adform.net' },
  { provider: 'Adform', category: 'advertising', host: 'track.adform.net' },
  { provider: 'Adform', category: 'advertising', host: 'adx.adform.net' },
  // Only the cookie sync, which shares visitor IDs with other ad companies.
  { provider: 'Adform', category: 'advertising', host: 'cm.adform.net', path: /^\/cookie\/?$/ },
  { provider: 'Adform', category: 'advertising', host: 'c1.adform.net', path: /^\/serving\/cookie\/match\/?$/ },
];

/**
 * Hosts of consent platforms (cookie banner services). Not trackers: when one loads, a banner should be on the page.
 * @type {{ provider: string, host: string }[]}
 */
export const CONSENT_PLATFORMS = [
  { provider: 'Cookiebot', host: 'cookiebot.com' },
  { provider: 'Cookiebot', host: 'cookiebot.eu' },
  { provider: 'OneTrust', host: 'cookielaw.org' },
  { provider: 'OneTrust', host: 'onetrust.com' },
  { provider: 'CookieYes', host: 'cookieyes.com' },
  { provider: 'Didomi', host: 'privacy-center.org' },
  { provider: 'Didomi', host: 'didomi.io' },
  { provider: 'Usercentrics', host: 'usercentrics.eu' },
  { provider: 'Usercentrics', host: 'usercentrics.com' },
  { provider: 'Cookie Information', host: 'cookieinformation.com' },
];

/** @param {string} host @param {string} suffix */
const onDomain = (host, suffix) => host === suffix || host.endsWith(`.${suffix}`);

/**
 * The tracker a cookie or storage key belongs to, if any. Pass `domain` for cookies, leave it out for storage.
 * @param {string} name
 * @param {string | undefined} domain
 * @param {Tracker[]} [trackers]
 */
export function matchName(name, domain, trackers = TRACKERS) {
  return trackers.find(
    (t) =>
      t.name?.test(name) &&
      (!t.domain || (domain !== undefined && onDomain(domain.replace(/^\./, ''), t.domain))),
  );
}

/**
 * Whether a storage item is Google's `_gcl_ls` with only the load status of its tag: no visitor or click ID. Any other
 * field, or a value that is not a JSON object, may hold one.
 * @param {string} key
 * @param {string} value
 */
export function isLoadStatusOnly(key, value) {
  if (key !== '_gcl_ls') return false;
  try {
    const data = JSON.parse(value);
    return typeof data === 'object' && Object.keys(data).every((k) => ['schema', 'version', 'gtg_load_status'].includes(k));
  } catch {
    return false;
  }
}

/**
 * The tracker a request goes to, if any.
 * @param {string} url
 * @param {Tracker[]} [trackers]
 */
export function matchRequest(url, trackers = TRACKERS) {
  const { hostname, pathname } = new URL(url);
  return trackers.find(
    (t) =>
      t.host &&
      onDomain(hostname, t.host) &&
      (!t.path || t.path.test(pathname)) &&
      !t.except?.test(hostname + pathname),
  );
}

/**
 * The consent platform the first matching request went to, or null.
 * @param {Iterable<string>} urls
 * @returns {string | null}
 */
export function matchPlatform(urls) {
  for (const url of urls) {
    if (!/^https?:/.test(url)) continue;
    const p = CONSENT_PLATFORMS.find((c) => onDomain(new URL(url).hostname, c.host));
    if (p) return p.provider;
  }
  return null;
}
