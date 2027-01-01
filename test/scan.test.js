// Scans the pages in test/fixtures, served locally. The page is loaded from 127.0.0.1; "localhost" on the same
// server plays the third party. Nothing here touches the internet.
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { compare } from '../src/compare.js';
import { grade } from '../src/grade.js';
import { sameSite, scan } from '../src/scan.js';

/** @typedef {import('../src/types.js').Run} Run */

/** @type {import('node:http').Server} */
let server;
let port = 0;

/**
 * Page loads of banner-script.html per query string. `?break=<n>` breaks the connection of its script in the first n.
 * `?refuse=<status>` answers the script with that status: in the first `&first=<n>` loads, or once `&choice=<value>` is
 * saved.
 * @type {Map<string, number>}
 */
const loads = new Map();

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url ?? '/', 'http://x');
    const file = basename(pathname);
    if (file === 'hang') return; // never answers
    if (file === 'banner-script.html') loads.set(search, (loads.get(search) ?? 0) + 1);
    if (file === 'banner-script.js') {
      const page = new URL(req.headers.referer ?? '');
      if ((loads.get(page.search) ?? 0) <= Number(page.searchParams.get('break'))) return req.socket.resetAndDestroy();
      const { refuse, first, choice } = Object.fromEntries(page.searchParams);
      const refused = choice ? req.headers.cookie?.includes(`consent=${choice}`) : (loads.get(page.search) ?? 0) <= Number(first);
      if (refuse && refused) return res.writeHead(Number(refuse)).end();
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await readFile(new URL('fixtures/banner-script.js', import.meta.url)));
    }
    if (file === 'reset') return req.socket.resetAndDestroy();
    if (file === 'set-cookie') return res.writeHead(200, { 'set-cookie': ['sid=SECRET-http; HttpOnly; SameSite=Strict', 'plain=1'] }).end();
    if (file === 'save-choice') {
      await setTimeout(500);
      return res.writeHead(200, { 'set-cookie': `consent=${search.slice(1)}; Max-Age=3600; Path=/` }).end();
    }
    if (file === 'set-by.js') {
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await readFile(new URL('fixtures/set-by.js', import.meta.url)));
    }
    if (file === 'kiks-banner.js') {
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await readFile(new URL('../banner/kiks-banner.js', import.meta.url)));
    }
    if (file === 'error') return res.writeHead(Number(search.slice(1)), { 'content-type': 'text/html' }).end('<h1>Error</h1>');
    if (file === 'browser-check') {
      const html = "<script>setTimeout(() => location.replace('sets-ga-before.html'), 1500)</script>";
      return res.writeHead(403, { 'content-type': 'text/html' }).end(html);
    }
    if (file === 'blocked-after-choice' && req.headers.cookie?.includes('consent=')) return res.writeHead(403).end();
    if (file === 'pixel.gif') return res.writeHead(200, { 'content-type': 'image/gif' }).end();
    try {
      const html = await readFile(new URL(`fixtures/${file === 'blocked-after-choice' ? 'banner-good.html' : file}`, import.meta.url), 'utf8');
      res.writeHead(200, { 'content-type': 'text/html' }).end(html.replaceAll('{{THIRD}}', `http://localhost:${port}`));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, () => resolve(undefined))); // all interfaces: 127.0.0.1 and localhost
  port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

/** @param {string} page */
const scanFixture = (page) => scan(`http://127.0.0.1:${port}/${page}`, { timeoutMs: 10_000, settleMs: 100 });
/** @param {Run | null} run */
const cookies = (run) => run?.cookies.map((c) => c.name).sort();

describe('scan fixtures', { timeout: 60_000 }, () => {
  it.concurrent('clean: no banner, nothing stored', async () => {
    const r = await scanFixture('clean.html');
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: null, notice: false });
    expect(r.runs).toEqual({ before: { cookies: [], storage: [], requests: [] }, reject: null, accept: null });
    expect(grade(r).grade).toBe('A');
    expect(grade(r).lines[0]).toBe('no banner found, and none needed');
  });

  it.concurrent('unknown-first-party: a session cookie and storage keys, listed but not graded', async () => {
    const r = await scanFixture('unknown-first-party.html');
    expect(r.banner.found).toBe(false);
    expect(r.runs.before.cookies).toMatchObject([{ name: 'session', domain: '127.0.0.1', thirdParty: false, expires: null }]);
    expect(r.runs.before.storage).toMatchObject([
      { key: 'theme', area: 'local' },
      { key: 'tab', area: 'session' },
    ]);
    expect(grade(r).grade).toBe('A');
    expect(grade(r).lines[0]).toBe('no banner found; 3 stored items kiks does not know (check that they are necessary)');
  });

  it.concurrent('banner-good: Danish buttons, nothing until Accept', async () => {
    const r = await scanFixture('banner-good.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(r.runs.accept?.cookies.find((c) => c.name === '_ga')?.expires).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('banner-accents: "Acceptér" and "Afvis" are found, all three visits run', async () => {
    const r = await scanFixture('banner-accents.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('sets-ga-before: _ga on load and a third-party request, gone after Reject', async () => {
    const r = await scanFixture('sets-ga-before.html');
    expect(cookies(r.runs.before)).toEqual(['_ga']);
    expect(r.runs.before.requests).toEqual([{ url: `http://localhost:${port}/pixel.gif` }]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(r.runs.reject?.requests).toHaveLength(1); // the reload after the click
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('D');
  });

  it.concurrent('reject-broken: platform button ids, _ga stays after Reject', async () => {
    const r = await scanFixture('reject-broken.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.before)).toEqual(['_ga']);
    expect(cookies(r.runs.reject)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('F');
  });

  it.concurrent('accept-only: banner in an iframe, no Reject, so reject is not tested', async () => {
    const r = await scanFixture('accept-only.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: false, platform: null, notice: false });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(r.runs.reject).toBeNull();
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('B');
  });

  it.concurrent('banner-late: a banner that appears 3 s after load is still found and clicked', async () => {
    const r = await scanFixture('banner-late.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['consent']);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('save-slow: the reload waits until the server has saved the choice', async () => {
    const r = await scanFixture('save-slow.html');
    expect(cookies(r.runs.before)).toEqual([]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('never-quiet: a page that keeps sending requests does not hold up the scan', async () => {
    const start = Date.now();
    const r = await scan(`http://127.0.0.1:${port}/never-quiet.html`); // the default waits, as in the CLI
    expect(Date.now() - start).toBeLessThan(28_000); // the page-load timeout alone is 30 s
    expect(cookies(r.runs.before)).toEqual(['_ga']);
  });

  it.concurrent('stuck: a page whose own script never ends gives an error', async () => {
    await expect(scanFixture('stuck.html')).rejects.toThrow('the page stopped responding');
  });

  it.concurrent('banner-returns: the choice was not saved, so both visits are "not tested"', async () => {
    const r = await scanFixture('banner-returns.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(r.runs.reject).toBeNull();
    expect(r.runs.accept).toBeNull();
    const g = grade(r);
    expect(g.grade).toBe('D'); // from the first visit; F needs a tested Reject
    expect(g.lines).toContain('after Reject: not tested, the choice was not saved');
    expect(g.lines).toContain('after Accept: not tested, the choice was not saved');
  });

  it.concurrent('platform-no-buttons: a consent tool loaded, so never "none needed"', async () => {
    const r = await scanFixture('platform-no-buttons.html');
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: 'Cookiebot', notice: false });
    expect(grade(r).lines[0]).toBe('a consent tool loaded (Cookiebot), but kiks could not find its buttons');
  });

  it.concurrent.each([
    ['', 'A', 'no tracking cookies, storage or requests'],
    ['?ads', 'C', 'sends requests to Google Ads'],
  ])('ad-library%s: only an ad request lowers the grade, giving %s', async (query, expected, before) => {
    const r = await scanFixture(`ad-library.html${query}`);
    expect(r.runs.before.requests).toHaveLength(query ? 4 : 3);
    expect(grade(r).grade).toBe(expected);
    expect(grade(r).lines).toContain(`before you click anything: ${before}`);
  });

  it.concurrent("banner-reject-ads: an ad request on Google's second ad host after Reject gives C", async () => {
    const g = grade(await scanFixture('banner-reject-ads.html'));
    expect(g.grade).toBe('C');
    expect(g.lines).toContain('before you click anything: no tracking cookies, storage or requests');
    expect(g.lines).toContain('after Reject: sends requests to Google Ads');
  });

  it.concurrent('banner-ja-nej: "Ja til cookies" and "Nej til cookies" are found, all three visits run', async () => {
    const r = await scanFixture('banner-ja-nej.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['consent', 'nmstat']);
    expect(grade(r).grade).toBe('A');
    expect(grade(r).lines).toContain('after Accept: sets 1 tracking cookie');
  });

  it.concurrent.each(['text', 'classes'])(
    'banner-necessary: Accept and Reject are found by their %s, all three visits run',
    async (kind) => {
      const r = await scanFixture(`banner-necessary.html?${kind}`);
      expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
      expect(cookies(r.runs.before)).toEqual([]);
      expect(cookies(r.runs.reject)).toEqual(['consent']);
      expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
      expect(grade(r).grade).toBe('A');
    },
  );

  it.concurrent('banner-selected: Reject is "Kun påkrævede", not "Accepter valgte" with the same class', async () => {
    const r = await scanFixture('banner-selected.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(cookies(r.runs.reject)).toEqual(['clicked-necessary']);
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'clicked-all']);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('banner-selected: "Accepter valgte" without a Reject button is no Reject', async () => {
    const r = await scanFixture('banner-selected.html?two');
    expect(r.banner).toEqual({ found: true, accept: true, reject: false, platform: null, notice: false });
    expect(r.runs.reject).toBeNull();
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'clicked-all']);
    expect(grade(r).grade).toBe('B');
    expect(grade(r).lines).toContain('banner found with Accept, but no Reject on the first layer');
  });

  it.concurrent.each(['bar', 'dialog', 'named', 'shadow', 'frame'])(
    'notice-unread: a cookie notice with unknown buttons (%s) is never "none needed"',
    async (kind) => {
      const r = await scanFixture(`notice-unread.html?${kind}`);
      expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: null, notice: true });
      expect(grade(r).grade).toBe('A');
      expect(grade(r).lines[0]).toBe('a cookie notice seems to be there, but kiks could not find its buttons');
    },
  );

  it.concurrent('no-notice: cookie links, a settings button, menus and hidden notices are not a cookie notice', async () => {
    const r = await scanFixture('no-notice.html');
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: null, notice: false });
    expect(grade(r).lines[0]).toBe('no banner found, and none needed');
  });

  it.concurrent('kiks-banner: the real element gets an A, with _ga only after Accept', async () => {
    const r = await scanFixture('kiks-banner.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    const g = grade(r);
    expect(g.grade).toBe('A');
    expect(g.lines[0]).toBe('banner found with Accept and Reject');
    expect(r.runs.before).toEqual({ cookies: [], storage: [], requests: [] });
    expect(cookies(r.runs.reject)).toEqual([]);
    expect(r.runs.reject?.storage).toMatchObject([{ key: 'kiks-consent', area: 'local' }]);
    expect(cookies(r.runs.accept)).toEqual(['_ga']);
  });

  it.concurrent('kiks-banner-essential: the element shows nothing, and no banner is needed', async () => {
    const r = await scanFixture('kiks-banner-essential.html');
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: null, notice: false });
    expect(grade(r).lines[0]).toBe('no banner found, and none needed');
  });

  it.concurrent('banner-script: a request the page cancels is normal and causes no second try', async () => {
    const r = await scanFixture('banner-script.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(grade(r).grade).toBe('D');
    expect(loads.get('')).toBe(5); // before, and reject and accept with a reload each
  });

  it.concurrent('banner-script: a broken connection on the first visit is tried again, with the same grade', async () => {
    const r = await scanFixture('banner-script.html?break=1');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null, notice: false });
    expect(grade(r).grade).toBe('D');
    expect(loads.get('?break=1')).toBe(6);
  });

  it.concurrent('banner-script: a connection that keeps breaking gives an error after three tries, not a grade', async () => {
    await expect(scanFixture('banner-script.html?break=99')).rejects.toThrow(
      `the page did not load fully in 3 tries, so there is no grade (net::ERR_CONNECTION_RESET: http://127.0.0.1:${port}/banner-script.js)`,
    );
    expect(loads.get('?break=99')).toBe(3);
  });

  it.concurrent.each([403, 429])('banner-script: a script the site refuses with %i on every visit gives an error, not a grade', async (status) => {
    const query = `?refuse=${status}&first=99`;
    await expect(scanFixture(`banner-script.html${query}`)).rejects.toThrow(
      `the page did not load fully in 3 tries, so there is no grade (the site answered ${status}: http://127.0.0.1:${port}/banner-script.js)`,
    );
    expect(loads.get(query)).toBe(3);
  });

  it.concurrent.each([403, 429])('banner-script: a script refused with %i on the first visit only is tried again and graded', async (status) => {
    const query = `?refuse=${status}&first=1`;
    const r = await scanFixture(`banner-script.html${query}`);
    expect(r.banner).toMatchObject({ found: true, accept: true, reject: true });
    expect(grade(r).grade).toBe('D');
    expect(loads.get(query)).toBe(6);
  });

  it.concurrent.each([
    [403, 'necessary'],
    [429, 'necessary'],
    [403, 'all'],
    [429, 'all'],
  ])('banner-script: a script refused with %i after the choice "%s" gives no grade', async (status, choice) => {
    await expect(scanFixture(`banner-script.html?refuse=${status}&choice=${choice}`)).rejects.toThrow(`(the site answered ${status}: `);
  });

  it.concurrent('refused-other: a missing script, a refused image or fetch, and a refused script on another site change nothing', async () => {
    const r = await scanFixture('refused-other.html');
    expect(r.runs.before.requests).toEqual([{ url: `http://localhost:${port}/error` }]);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('a page whose own connection keeps breaking gives the same error', async () => {
    await expect(scanFixture('reset')).rejects.toThrow('the page did not load fully in 3 tries');
  });

  it.concurrent('gcl-ls: only a load status is listed, not graded, and no value is in the result', async () => {
    const value = '{"schema":"gcl","version":1,"gtg_load_status":{"status":2,"expires":1798885643346}}';
    const r = await scanFixture(`gcl-ls.html?${encodeURIComponent(value)}`);
    expect(grade(r).grade).toBe('A');
    expect(grade(r).items.before).toEqual([{ kind: 'storage', name: '_gcl_ls', tracking: false }]);
    expect(r.runs.before.storage).toMatchObject([{ key: '_gcl_ls', loadStatusOnly: true, valueShape: { length: 83, kind: 'json-like' } }]);
    expect(JSON.stringify(r.runs)).not.toMatch(/gtg_load_status|1798885643346/);
  });

  it.concurrent.each([
    '{"schema":"gcl","version":1,"gsid_dc":{"value":{"joinId":"SECRET"}}}',
    '{"schema":"gcl","version":1,"gtg_load_status":{"status":2},"gcl_ctr":{"value":{"SECRET":1}}}',
    'SECRET',
  ])('gcl-ls: %s counts as tracking', async (value) => {
    const r = await scanFixture(`gcl-ls.html?${encodeURIComponent(value)}`);
    expect(grade(r).grade).toBe('F');
    expect(grade(r).items.before).toMatchObject([{ name: '_gcl_ls', tracking: true, provider: 'Google Ads' }]);
    expect(JSON.stringify(r.runs)).not.toContain('SECRET');
  });

  it.concurrent('set-by: records who set each item, and never a value or a query string', async () => {
    const r = await scanFixture('set-by.html');
    const page = `http://127.0.0.1:${port}/set-by.html`;
    const script = { via: 'script', urls: [`http://localhost:${port}/set-by.js`, page] };
    const http = { via: 'http', urls: [`http://127.0.0.1:${port}/set-cookie`] };
    const { cookies, storage, requests } = r.runs.before;

    expect(Object.fromEntries(cookies.map((c) => [c.name, c.setBy]))).toEqual({
      ext: script,
      store: script,
      sid: http,
      plain: http,
    });
    expect(cookies.find((c) => c.name === 'sid')).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: 'Strict',
      valueShape: { length: 11, kind: 'other' },
    });
    expect(cookies.find((c) => c.name === 'ext')).toMatchObject({ httpOnly: false, sameSite: 'Lax' });
    expect(Object.fromEntries(storage.map((s) => [s.key, s.setBy]))).toEqual({ ls: script, ss: script, direct: null });
    expect(storage.find((s) => s.key === 'ls')?.valueShape).toEqual({ length: 23, kind: 'json-like' });
    expect(requests).toEqual([{ url: `http://localhost:${port}/set-by.js` }]);
    expect(JSON.stringify({ result: r, grade: grade(r) })).not.toContain('SECRET');
  });

  it.concurrent('set-by-pagehide: writes made while the page reloads have a setter, and kiks leaves nothing behind', async () => {
    const r = await scanFixture('set-by-pagehide.html');
    const setBy = { via: 'script', urls: [`http://127.0.0.1:${port}/set-by-pagehide.html`] };
    for (const run of [r.runs.reject, r.runs.accept]) {
      expect(run?.cookies.find((c) => c.name === 'left')?.setBy).toEqual(setBy);
      expect(Object.fromEntries(run?.storage.map((s) => [s.key, s.setBy]) ?? [])).toEqual({ scroll: setBy, hidden: setBy });
    }
  });
});

describe('scan --declared', { timeout: 60_000 }, () => {
  /** @param {string} name @param {string} kind @param {string} category */
  const item = (name, kind, category) => /** @type {import('../src/declaration.js').DeclaredItem} */ ({
    name, kind, category, provider: 'x', lifetime: '1 year', purpose: { en: 'x' },
  });
  const consent = item('consent', 'cookie', 'essential');

  it('finds undeclared, unseen and early items, and a prefix covers its cookie', async () => {
    const r = await scanFixture('declared.html');
    const items = [consent, item('theme', 'localStorage', 'preferences'), item('_ga_*', 'cookie', 'analytics'), item('old', 'cookie', 'marketing')];
    const c = compare(r, items);
    expect(c.undeclared).toMatchObject([
      {
        name: 'gmid',
        kind: 'cookie',
        visits: ['before', 'reject', 'accept'],
        domain: '127.0.0.1',
        setBy: { via: 'script', urls: [`http://127.0.0.1:${port}/declared.html`] },
        valueShape: { length: 3, kind: 'other' },
      },
    ]);
    expect(c.unseen).toEqual([{ name: 'old', kind: 'cookie' }]);
    expect(c.early).toEqual([{ name: 'theme', kind: 'localStorage', category: 'preferences', visits: ['before', 'reject'] }]);
    expect(c.conflicts).toEqual([]);
    expect(grade(r).grade).toBe('A');
  });

  it('the command: a tracker declared as essential keeps its D, and the JSON names the conflict', async () => {
    const file = join(await mkdtemp(join(tmpdir(), 'kiks-')), 'cookies.json');
    await writeFile(file, JSON.stringify({ version: 1, items: [consent, item('_ga', 'cookie', 'essential')] }));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const code = await main(['scan', `http://127.0.0.1:${port}/sets-ga-before.html`, '--declared', file, '--json']);
    const out = JSON.parse(log.mock.calls[0][0]);
    log.mockRestore();
    expect(code).toBe(1);
    expect(out.grade.grade).toBe('D');
    expect(out.comparison).toEqual({
      undeclared: [],
      unseen: [],
      early: [],
      conflicts: [{ name: '_ga', kind: 'cookie', provider: 'Google Analytics', visits: ['before', 'accept'] }],
    });
  });
});

describe('error pages', { timeout: 60_000 }, () => {
  it('the command: 403, 404 and 500 exit 2 with the status on stderr, and no card', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kiks-'));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const url = (/** @type {number} */ status) => `http://127.0.0.1:${port}/error?${status}`;
    const statuses = [403, 404, 500];
    const codes = await Promise.all(statuses.map((s) => main(['scan', url(s), '--card', join(dir, `${s}.html`)])));
    const printed = log.mock.calls;
    const errors = error.mock.calls.flat().sort();
    vi.restoreAllMocks();
    expect(codes).toEqual([2, 2, 2]);
    expect(printed).toEqual([]);
    expect(errors).toEqual(
      statuses.map((s) => `kiks: could not scan ${url(s)}: the site answered ${s}, so there is no grade (it may block automated browsers)`),
    );
    expect(await readdir(dir)).toEqual([]);
  });

  it.concurrent('a 403 that then loads the real page by script: the real page is graded', async () => {
    const r = await scanFixture('browser-check');
    expect(cookies(r.runs.before)).toEqual(['_ga']);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(grade(r).grade).toBe('D');
  });

  it.concurrent('a 403 on the reload after the click: no grade', async () => {
    await expect(scanFixture('blocked-after-choice')).rejects.toThrow('the site answered 403, so there is no grade');
  });
});

describe('sameSite', () => {
  it('treats subdomains as the same site and other domains and IPs as other sites', () => {
    expect(sameSite('.example.com', 'www.example.com')).toBe(true);
    expect(sameSite('cdn.example.com', 'example.com')).toBe(true);
    expect(sameSite('.doubleclick.net', 'example.com')).toBe(false);
    expect(sameSite('localhost', '127.0.0.1')).toBe(false);
    expect(sameSite('127.0.0.1', '127.0.0.1')).toBe(true);
  });
});
