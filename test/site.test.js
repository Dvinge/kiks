// The page in site/, served locally: it must pass its own scan and fit a phone.
/* global document */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { grade } from '../src/grade.js';
import { scan } from '../src/scan.js';

/** @type {import('node:http').Server} */
let server;
let origin = '';
/** @type {string[]} */
const missing = [];

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const path = req.url === '/' ? '/index.html' : new URL(req.url ?? '/', 'http://x').pathname;
    try {
      const file = await readFile(new URL(`../site${path}`, import.meta.url));
      res.writeHead(200, path.endsWith('.html') ? { 'content-type': 'text/html' } : {}).end(file);
    } catch {
      missing.push(path);
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  origin = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

it('scans as A: no banner needed, nothing stored, no other site called', { timeout: 60_000 }, async () => {
  const result = await scan(origin, { timeoutMs: 10_000, settleMs: 100 });
  expect(result.runs.before).toEqual({ cookies: [], storage: [], requests: [] });
  const graded = grade(result);
  expect(graded.grade).toBe('A');
  expect(graded.lines).toContain('no banner found, and none needed');
  expect(missing).toEqual([]);
});

it('has no horizontal scroll at 390 px', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(origin);
    // clip on html and body hides an overflow from scrollWidth, so look at the elements
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > 390).map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(wide).toEqual([]);
  } finally {
    await browser.close();
  }
});
