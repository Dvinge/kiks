// Scans the pages in test/fixtures, served locally. The page is loaded from 127.0.0.1; "localhost" on the same
// server plays the third party. Nothing here touches the internet.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { grade } from '../src/grade.js';
import { sameSite, scan } from '../src/scan.js';

/** @typedef {import('../src/types.js').Run} Run */

/** @type {import('node:http').Server} */
let server;
let port = 0;

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const file = basename(new URL(req.url ?? '/', 'http://x').pathname);
    if (file === 'pixel.gif') return res.writeHead(200, { 'content-type': 'image/gif' }).end();
    try {
      const html = await readFile(new URL(`fixtures/${file}`, import.meta.url), 'utf8');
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
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: null });
    expect(r.runs).toEqual({ before: { cookies: [], storage: [], requests: [] }, reject: null, accept: null });
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('unknown-first-party: a session cookie and storage keys, listed but not graded', async () => {
    const r = await scanFixture('unknown-first-party.html');
    expect(r.banner.found).toBe(false);
    expect(r.runs.before.cookies).toEqual([{ name: 'session', domain: '127.0.0.1', thirdParty: false, expires: null }]);
    expect(r.runs.before.storage).toEqual([
      { key: 'theme', area: 'local' },
      { key: 'tab', area: 'session' },
    ]);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('banner-good: Danish buttons, nothing until Accept', async () => {
    const r = await scanFixture('banner-good.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(r.runs.accept?.cookies.find((c) => c.name === '_ga')?.expires).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('banner-accents: "Acceptér" and "Afvis" are found, all three visits run', async () => {
    const r = await scanFixture('banner-accents.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null });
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
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null });
    expect(cookies(r.runs.before)).toEqual(['_ga']);
    expect(cookies(r.runs.reject)).toEqual(['_ga']);
    expect(grade(r).grade).toBe('F');
  });

  it.concurrent('accept-only: banner in an iframe, no Reject, so reject is not tested', async () => {
    const r = await scanFixture('accept-only.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: false, platform: null });
    expect(cookies(r.runs.before)).toEqual([]);
    expect(r.runs.reject).toBeNull();
    expect(cookies(r.runs.accept)).toEqual(['_ga', 'consent']);
    expect(grade(r).grade).toBe('B');
  });

  it.concurrent('banner-late: a banner that appears 3 s after load is still found and clicked', async () => {
    const r = await scanFixture('banner-late.html');
    expect(r.banner).toEqual({ found: true, accept: true, reject: true, platform: null });
    expect(cookies(r.runs.reject)).toEqual(['consent']);
    expect(cookies(r.runs.accept)).toEqual(['consent']);
    expect(grade(r).grade).toBe('A');
  });

  it.concurrent('platform-no-buttons: a consent tool loaded, so never "none needed"', async () => {
    const r = await scanFixture('platform-no-buttons.html');
    expect(r.banner).toEqual({ found: false, accept: false, reject: false, platform: 'Cookiebot' });
    expect(grade(r).lines[0]).toBe('a consent tool loaded (Cookiebot), but kiks could not find its buttons');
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
