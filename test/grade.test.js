import { describe, expect, it } from 'vitest';
import { grade } from '../src/grade.js';
import { isLoadStatusOnly, matchName, matchPlatform, matchRequest } from '../src/trackers.js';

/** @typedef {import('../src/types.js').Run} Run */
/** @typedef {import('../src/types.js').ScanResult} ScanResult */

/** @type {Run} */
const empty = { cookies: [], storage: [], requests: [] };
/** @type {Run} */
const ga = {
  cookies: [{ name: '_ga', domain: '.example.com' }, { name: '_ga_ABC123', domain: '.example.com' }],
  storage: [],
  requests: [{ url: 'https://region1.google-analytics.com/g/collect?v=2' }],
};
/** @type {Run} */
const gaRequestOnly = { cookies: [], storage: [], requests: ga.requests };
/** @type {Run} */
const firstParty = {
  cookies: [{ name: 'session', domain: 'example.com' }, { name: 'lang', domain: 'example.com' }],
  storage: [{ key: 'theme', area: 'local' }],
  requests: [],
};

/**
 * @param {Partial<ScanResult['banner']>} banner
 * @param {Partial<ScanResult['runs']>} runs
 * @returns {ScanResult}
 */
const scan = (banner, runs) => ({
  url: 'https://example.com',
  scannedAt: '2026-12-20T10:00:00Z',
  banner: { found: true, accept: true, reject: true, ...banner },
  runs: { before: empty, reject: empty, accept: empty, ...runs },
});
const none = { found: false, accept: false, reject: false };

describe('grade', () => {
  it('A: banner, nothing before, nothing after Reject, tracking after Accept', () => {
    const r = grade(scan({}, { accept: ga }));
    expect(r.grade).toBe('A');
    expect(r.lines).toEqual([
      'banner found with Accept and Reject',
      'before you click anything: no tracking cookies, storage or requests',
      'after Reject: no tracking cookies, storage or requests',
      'after Accept: sets 2 tracking cookies, sends requests to Google Analytics',
    ]);
  });

  it('A, no banner needed: no banner and no tracking', () => {
    const r = grade(scan(none, { reject: null, accept: null }));
    expect(r.grade).toBe('A');
    expect(r.lines[0]).toBe('no banner found, and none needed');
  });

  it('A, no banner needed: requests to unknown other sites store nothing', () => {
    const r = grade(scan(none, { before: { ...empty, requests: [{ url: 'https://cdn.example/x.js' }] }, reject: null, accept: null }));
    expect(r.grade).toBe('A');
    expect(r.lines[0]).toBe('no banner found, and none needed');
  });

  it('A: one unknown cookie and no banner, so never "none needed"', () => {
    const r = grade(scan(none, { before: { ...empty, cookies: [{ name: 'session', domain: 'example.com' }] }, reject: null, accept: null }));
    expect(r.grade).toBe('A');
    expect(r.lines[0]).toBe('no banner found; 1 stored item kiks does not know (check that it is necessary)');
  });

  it('A: unknown first-party cookies and storage only, listed but not graded', () => {
    const r = grade(scan(none, { before: firstParty, reject: null, accept: null }));
    expect(r.grade).toBe('A');
    expect(r.lines[0]).toBe('no banner found; 3 stored items kiks does not know (check that they are necessary)');
    expect(r.lines).toContain('3 other items not on the known tracker list (listed, not graded)');
    expect(r.items.before.map((i) => i.tracking)).toEqual([false, false, false]);
  });

  it('B: clean before, but Accept without Reject on the first layer', () => {
    const r = grade(scan({ reject: false }, { reject: null, accept: ga }));
    expect(r.grade).toBe('B');
    expect(r.lines).toContain('banner found with Accept, but no Reject on the first layer');
  });

  it('C: tracking requests before a choice, but no tracking cookies', () => {
    const r = grade(scan({}, { before: gaRequestOnly }));
    expect(r.grade).toBe('C');
    expect(r.lines[1]).toBe('before you click anything: sends requests to Google Analytics');
  });

  it('C: tracking requests only after Reject', () => {
    expect(grade(scan({}, { reject: gaRequestOnly })).grade).toBe('C');
  });

  it('D: tracking cookies before a choice, Reject clears them', () => {
    const r = grade(scan({}, { before: ga }));
    expect(r.grade).toBe('D');
    expect(r.lines[1]).toBe('before you click anything: sets 2 tracking cookies, sends requests to Google Analytics');
  });

  it('D: clean before, but tracking cookies after Reject', () => {
    expect(grade(scan({}, { reject: ga })).grade).toBe('D');
  });

  it('F: tracking cookies before a choice and after Reject', () => {
    const r = grade(scan({}, { before: ga, reject: ga }));
    expect(r.grade).toBe('F');
    expect(r.lines).toContain('after Reject: sets 2 tracking cookies, sends requests to Google Analytics');
  });

  it('F: tracking cookies and no banner at all', () => {
    const r = grade(scan(none, { before: ga, reject: null, accept: null }));
    expect(r.grade).toBe('F');
    expect(r.lines[0]).toBe('no banner found');
  });

  it('consent tool loaded but no buttons found: never "none needed", and no F for a missing banner', () => {
    const cookiebot = { ...none, platform: 'Cookiebot' };
    const clean = grade(scan(cookiebot, { reject: null, accept: null }));
    expect(clean.grade).toBe('A');
    expect(clean.lines[0]).toBe('a consent tool loaded (Cookiebot), but kiks could not find its buttons');
    expect(clean.lines).toContain('after Reject: not tested, no Reject button was clicked');
    const tracking = grade(scan(cookiebot, { before: ga, reject: null, accept: null }));
    expect(tracking.grade).toBe('D');
    for (const r of [clean, tracking]) expect(r.lines.join('\n')).not.toMatch(/none needed|no banner found/);
  });

  it('cookie notice kiks could not read: never "none needed", and no F for a missing banner', () => {
    const notice = { ...none, notice: true };
    const clean = grade(scan(notice, { reject: null, accept: null }));
    expect(clean.grade).toBe('A');
    expect(clean.lines[0]).toBe('a cookie notice seems to be there, but kiks could not find its buttons');
    expect(clean.lines).toContain('after Reject: not tested, no Reject button was clicked');
    expect(grade(scan(notice, { before: ga, reject: null, accept: null })).grade).toBe('D');
  });

  it('Reject not found: the Reject visit is "not tested", never "works"', () => {
    const r = grade(scan({ reject: false }, { before: ga, reject: null }));
    expect(r.grade).toBe('D');
    expect(r.items.reject).toBeNull();
    expect(r.lines).toContain('after Reject: not tested, no Reject button was clicked');
    expect(r.lines.filter((l) => l.startsWith('after Reject: no tracking'))).toEqual([]);
  });

  it('tracking storage counts like a tracking cookie', () => {
    const r = grade(scan({}, { before: { ...empty, storage: [{ key: '_hjSessionUser_1', area: 'local' }] } }));
    expect(r.grade).toBe('D');
    expect(r.lines[1]).toBe('before you click anything: stores 1 tracking item in browser storage');
  });
});

describe('trackers', () => {
  it('_gcl_ls without an ID: only the known fields of a JSON object', () => {
    expect(isLoadStatusOnly('_gcl_ls', '{"schema":"gcl","version":1,"gtg_load_status":{"status":2}}')).toBe(true);
    for (const value of ['{"gtg_load_status":{},"new":1}', '123', '"abc"', 'null', '', '{']) {
      expect(isLoadStatusOnly('_gcl_ls', value)).toBe(false);
    }
    expect(isLoadStatusOnly('_gcl_au', '{"schema":"gcl"}')).toBe(false);
  });

  it('matches names, with a domain where the name alone is too common', () => {
    expect(matchName('_gid', '.example.com')?.provider).toBe('Google Analytics');
    expect(matchName('IDE', '.doubleclick.net')?.provider).toBe('Google Ads');
    expect(matchName('IDE', 'example.com')).toBeUndefined();
    expect(matchName('_gallery', 'example.com')).toBeUndefined();
  });

  it("matches Google's advertising cookies on the site's own domain, not its security-only cookie", () => {
    for (const name of ['__gads', '__gpi']) {
      expect(matchName(name, '.example.com')).toMatchObject({ provider: 'Google Ads', category: 'advertising' });
    }
    for (const name of ['__eoi', '__gpi_optout', '__gadsx']) {
      expect(matchName(name, '.example.com')).toBeUndefined();
    }
  });

  it('matches Matomo cookies with and without the site suffix', () => {
    for (const name of ['_pk_id', '_pk_id.1.608e', '_pk_ses.1.608e', '_pk_cvar.1.608e', '_pk_ref.1.608e']) {
      expect(matchName(name, 'example.com')).toMatchObject({ provider: 'Matomo', category: 'analytics' });
    }
    expect(matchName('_pk_idea', 'example.com')).toBeUndefined();
  });

  it('matches the Meta Pixel, not the Facebook login SDK on the same host', () => {
    for (const path of ['en_US/fbevents.js', 'signals/config/123']) {
      expect(matchRequest(`https://connect.facebook.net/${path}`)?.provider).toBe('Meta');
    }
    for (const path of ['da_DK/sdk.js', 'en_US/bundle/sdk.js/', 'app_config/json/123/']) {
      expect(matchRequest(`https://connect.facebook.net/${path}`)).toBeUndefined();
    }
  });

  it("matches Google's ad requests, not the files of the ad library", () => {
    const ads = 'https://securepubads.g.doubleclick.net';
    for (const path of ['tag/js/gpt.js', 'pagead/managed/js/gpt/m202612150101/pubads_impl.js?cb=1', 'pagead/managed/dict/m202612170101/gpt']) {
      expect(matchRequest(`${ads}/${path}`)).toBeUndefined();
    }
    for (const url of [
      `${ads}/gampad/ads?iu=/tag/js/`,
      `${ads}/pcs/view`,
      `${ads}/x/tag/js/gpt.js`,
      'https://cm.g.doubleclick.net/pixel',
      'https://ad.doubleclick.net/favicon.ico',
      'https://ad.doubleclick.net/tag/js/gpt.js',
    ]) {
      expect(matchRequest(url)?.provider).toBe('Google Ads');
    }
  });

  it("matches only the ad request on Google's second ad host", () => {
    const ads = 'https://pagead2.googlesyndication.com';
    expect(matchRequest(`${ads}/gampad/ads?iu=/1/front`)?.provider).toBe('Google Ads');
    for (const path of ['tag/js/gpt.js', 'pagead/managed/js/gpt/m202612150101/pubads_impl.js', 'bg/abc.js', 'safeframe/1-0-45/html/container.html', 'x/gampad/ads']) {
      expect(matchRequest(`${ads}/${path}`)).toBeUndefined();
    }
  });

  it('matches the Google Ads measurement ping, not a library file on the same host', () => {
    const ads = 'https://pagead2.googlesyndication.com';
    expect(matchRequest(`${ads}/ccm/collect?en=page_view`)).toMatchObject({ provider: 'Google Ads', category: 'advertising' });
    for (const path of ['pagead/managed/js/gpt/m202612150101/pubads_impl.js', 'ccm/collect.js', 'x/ccm/collect']) {
      expect(matchRequest(`${ads}/${path}`)).toBeUndefined();
    }
  });

  it('matches only the Google Ads pings on google.com', () => {
    for (const path of ['ccm/collect?en=page_view', 'pagead/1p-conversion/123/?random=1', 'pagead/1p-user-list/123/?random=1']) {
      expect(matchRequest(`https://www.google.com/${path}`)).toMatchObject({ provider: 'Google Ads', category: 'advertising' });
    }
    for (const path of ['', 'recaptcha/api.js', 'maps/embed', 'search?q=/ccm/collect', 'ccm/collect.js', 'x/ccm/collect']) {
      expect(matchRequest(`https://www.google.com/${path}`)).toBeUndefined();
    }
  });

  it("matches Adobe's visitor ID cookies and ID service", () => {
    for (const name of ['AMCV_1FD6776A524453CC0A490D44%40AdobeOrg', 'AMCV_1FD6776A524453CC0A490D44@AdobeOrg', 's_ecid']) {
      expect(matchName(name, '.example.com')).toMatchObject({ provider: 'Adobe', category: 'analytics' });
    }
    expect(matchName('demdex', '.demdex.net')?.provider).toBe('Adobe');
    expect(matchRequest('https://dpm.demdex.net/id?d_visid_ver=5.5.0')?.provider).toBe('Adobe');
    expect(matchName('demdex', '.example.com')).toBeUndefined();
    expect(matchName('AMCVS_1FD6776A524453CC0A490D44%40AdobeOrg', '.example.com')).toBeUndefined();
  });

  it("matches Adform's ID cookie on its own domain only, and its tracking hosts", () => {
    expect(matchName('uid', '.adform.net')).toMatchObject({ provider: 'Adform', category: 'advertising' });
    for (const domain of ['.example.com', 'notadform.net', undefined]) expect(matchName('uid', domain)).toBeUndefined();
    expect(matchName('C', '.adform.net')).toBeUndefined();
    for (const host of ['track', 'adx']) expect(matchRequest(`https://${host}.adform.net/x`)?.provider).toBe('Adform');
    expect(matchRequest('https://site.adform.net/')).toBeUndefined();
  });

  it("matches Adform's cookie sync, not other paths on the same hosts", () => {
    for (const url of ['cm.adform.net/cookie?redirect_url=x', 'c1.adform.net/serving/cookie/match?party=1', 'c1.adform.net/serving/cookie/match/?party=1']) {
      expect(matchRequest(`https://${url}`)).toMatchObject({ provider: 'Adform', category: 'advertising' });
    }
    for (const url of ['cm.adform.net/', 'cm.adform.net/cookies.js', 'c1.adform.net/serving/scripts/x.js', 'c1.adform.net/cookie']) {
      expect(matchRequest(`https://${url}`)).toBeUndefined();
    }
  });

  it('matches request hosts and paths, including subdomains', () => {
    expect(matchRequest('https://www.facebook.com/tr?id=1')?.provider).toBe('Meta');
    expect(matchRequest('https://www.facebook.com/plugins/like.php')).toBeUndefined();
    expect(matchRequest('https://static.hotjar.com/c/hotjar.js')?.provider).toBe('Hotjar');
    expect(matchRequest('https://nothotjar.com/')).toBeUndefined();
    // Loading the tag manager alone is not tracking; what it then sends is.
    expect(matchRequest('https://www.googletagmanager.com/gtag/js?id=G-1')).toBeUndefined();
  });

  it('Siteimprove is analytics', () => {
    const siteimprove = { provider: 'Siteimprove', category: 'analytics' };
    expect(matchName('nmstat', '.example.com')).toMatchObject(siteimprove);
    expect(matchName('siteimproveses', '.example.com')).toMatchObject(siteimprove);
    expect(matchRequest('https://siteimproveanalytics.com/js/siteanalyze_1.js')).toMatchObject(siteimprove);
    expect(matchRequest('https://1.global.siteimproveanalytics.io/image.aspx')).toMatchObject(siteimprove);
  });

  it('names the consent platform a page loaded', () => {
    expect(matchPlatform(['https://example.com/', 'https://consent.cookiebot.com/uc.js?cbid=1'])).toBe('Cookiebot');
    expect(matchPlatform(['https://cdn.cookielaw.org/scripttemplates/otSDKStub.js'])).toBe('OneTrust');
    expect(matchPlatform(['data:text/html,x', 'https://notcookiebot.com/'])).toBeNull();
  });
});
