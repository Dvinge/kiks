// The banner in a real browser, on a page served locally.
/* global document, getComputedStyle, kiks */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { browserType } from './browser.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const file = new URL('../banner/kiks-banner.js', import.meta.url);

/** @type {import('node:http').Server} */
let server;
/** @type {import('playwright').Browser} */
let browser;
/** @type {import('playwright').Page} */
let page;
let origin = '';
/** The <body> of the page the server gives out. */
let body = '';

const ITEMS = [
  { name: 'sid', category: 'essential' },
  { name: '_ga', category: 'analytics' },
  { name: '_ga_*', category: 'analytics' },
  { name: '<img src=x>', category: 'marketing' },
];

beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/kiks-banner.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await readFile(file));
    if (req.url === '/cookies.json') return res.end(JSON.stringify({ version: 1, items: ITEMS }));
    if (req.url !== '/') return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><script type="module">import * as kiks from '/kiks-banner.js'; globalThis.kiks = kiks;</script>${body}`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  origin = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/`;
  browser = await browserType.launch();
});
afterAll(async () => {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(async () => {
  page = await browser.newPage();
});
afterEach(() => page.close());

const BANNER = '<kiks-banner src="/cookies.json"></kiks-banner>';
/** @param {string} html */
async function open(html) {
  body = html;
  await page.goto(origin);
}
/** @param {string} name */
const button = (name) => page.getByRole('button', { name, exact: true });
const consent = () => page.evaluate(() => kiks.getConsent());

it('is under 5 KB gzipped', async () => {
  const size = gzipSync(await readFile(file), { level: 9 }).length;
  console.log(`banner/kiks-banner.js: ${size} bytes gzipped`);
  expect(size).toBeLessThan(5 * 1024);
});

it('can be imported outside a browser', async () => {
  expect((await import('../banner/kiks-banner.js')).getConsent()).toBeNull();
});

describe('consent', () => {
  it('is saved under one key, read back, announced and forgotten', async () => {
    await open('');
    const r = await page.evaluate(() => {
      const { getConsent, hasConsent, setConsent, reset } = kiks;
      /** @type {unknown[]} */
      const events = [];
      document.addEventListener('kiks:consent-changed', (e) => events.push(/** @type {CustomEvent} */ (e).detail));
      const none = [getConsent(), hasConsent('analytics'), hasConsent('essential')];
      setConsent({ analytics: true, marketing: false });
      const saved = JSON.parse(localStorage.getItem('kiks-consent') ?? '');
      const some = [getConsent(), hasConsent('analytics'), hasConsent('marketing'), hasConsent('replay')];
      const marked = document.documentElement.hasAttribute('data-kiks-consent');
      reset();
      return { events, none, saved, some, marked, after: getConsent(), keys: localStorage.length };
    });
    expect(r.none).toEqual([null, false, true]);
    expect(r.saved).toEqual({ v: 1, categories: { analytics: true, marketing: false }, at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) });
    expect(r.some).toEqual([{ analytics: true, marketing: false }, true, false, false]);
    expect(r.marked).toBe(true);
    expect(r.events).toEqual([{ analytics: true, marketing: false }, null]);
    expect([r.after, r.keys]).toEqual([null, 0]);
  });

  it('counts as none when what is saved is not a choice', async () => {
    await open('');
    for (const saved of ['', 'yes', 'null', '{"v":1}']) {
      await page.evaluate((s) => localStorage.setItem('kiks-consent', s), saved);
      expect(await consent()).toBeNull();
    }
  });

  it('a higher version asks again', async () => {
    await open(BANNER);
    await button('Accept all').click();
    await page.reload();
    expect(await consent()).toEqual({ analytics: true, marketing: true });
    expect(await button('Accept all').count()).toBe(0);
    await open(BANNER.replace('src', 'version="2" src'));
    await button('Accept all').waitFor();
    expect(await consent()).toBeNull();
  });
});

describe('<kiks-banner>', () => {
  it('has a Reject and an Accept that look the same, Reject first', async () => {
    await open(BANNER);
    const look = (/** @type {string} */ name) =>
      button(name).evaluate((node) => {
        const { width, height } = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        return [width, height, s.color, s.backgroundColor, s.border, s.font, s.textDecoration, s.opacity];
      });
    expect(await look('Reject all')).toEqual(await look('Accept all'));
    expect(await page.getByRole('region', { name: 'Cookies' }).getByRole('button').allTextContents()).toEqual(['Reject all', 'Accept all', 'Choose']);
    await button('Reject all').click();
    expect(await consent()).toEqual({ analytics: false, marketing: false });
  });

  it('works by keyboard: Choose lists the categories, unticked, and Save keeps what was ticked', async () => {
    await open(BANNER);
    await button('Choose').focus();
    await page.keyboard.press('Enter');
    const boxes = page.getByRole('checkbox');
    expect(await page.locator('label').allInnerTexts()).toEqual([
      expect.stringMatching(/^Statistics\s+_ga, _ga_\*$/i),
      expect.stringMatching(/^Marketing\s+<img src=x>$/i),
    ]);
    expect(await boxes.evaluateAll((all) => all.map((b) => /** @type {HTMLInputElement} */ (b).checked))).toEqual([false, false]);
    await page.keyboard.press('Space'); // focus moved to the first box
    await button('Save').focus();
    await page.keyboard.press('Enter');
    expect(await consent()).toEqual({ analytics: true, marketing: false });
    expect(await page.getByRole('region').count()).toBe(0);
  });

  it('open() shows the saved choice, and gives the focus back after', async () => {
    await open(`${BANNER}<button id="settings" onclick="document.querySelector('kiks-banner').open()">Settings</button>`);
    await button('Accept all').click();
    await button('Settings').click();
    await button('Choose').click();
    expect(await page.getByRole('checkbox', { checked: true }).count()).toBe(2);
    await button('Reject all').click();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('settings');
    expect(await consent()).toEqual({ analytics: false, marketing: false });
  });

  it('keeps focused elements and the end of the page clear of the bar', async () => {
    await open(`${BANNER}<div style="height: 3000px"></div><a href="#" id="last">Last link</a>`);
    await button('Accept all').waitFor();
    // The bar makes room for itself one frame after it is drawn.
    await expect.poll(() => page.evaluate(() => document.documentElement.style.scrollPaddingBottom)).not.toBe('');
    await page.locator('#last').focus();
    const gap = () => page.evaluate(() => {
      const bar = /** @type {Element} */ (document.querySelector('kiks-banner')).getBoundingClientRect();
      return bar.top - /** @type {Element} */ (document.querySelector('#last')).getBoundingClientRect().bottom;
    });
    await expect.poll(gap).toBeGreaterThanOrEqual(0);
    await button('Accept all').click();
    await expect.poll(() => page.evaluate(() => document.documentElement.style.cssText)).toBe('');
  });

  it('shows nothing and allows nothing when cookies.json cannot be read', async () => {
    const error = page.waitForEvent('console', (m) => m.text().startsWith('kiks-banner:'));
    await open('<kiks-banner src="/missing.json"></kiks-banner>');
    expect((await error).text()).toContain('could not read "/missing.json"');
    expect(await page.getByRole('region').count()).toBe(0);
    expect(await consent()).toBeNull();
  });
});
