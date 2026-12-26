// The React hook with the real React: rendered on the server (plain Node), and in a browser on a page served locally.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserType } from './browser.js';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { createViteServer } from 'vitest/node';
import { Layout } from './fixtures/react/app.js';

const cookies = await readFile(new URL('../examples/cookies.json', import.meta.url), 'utf8');
const root = new URL('..', import.meta.url).pathname;

/** @type {Awaited<ReturnType<typeof createViteServer>>} */
let vite;
/** @type {import('node:http').Server} */
let server;
/** @type {import('playwright').Browser} */
let browser;
/** @type {import('playwright').Page} */
let page;
let origin = '';
/** @type {string[]} */
let errors;
let analyticsLoads = 0;

beforeAll(async () => {
  // React has no build a browser can import, so Vite (part of Vitest) serves it as modules.
  vite = await createViteServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { entries: [], include: ['react', 'react/jsx-dev-runtime', 'react-dom/client'] },
  });
  const load = (/** @type {string} */ name) => `<script type="module" src="/test/fixtures/react/${name}.tsx"></script>`;
  server = createServer((req, res) => {
    const html = (/** @type {string} */ body) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html>${body}`);
    if (req.url === '/ssr') return html(renderToString(createElement(Layout)) + load('hydrate'));
    if (req.url === '/client') return html(`<body></body>${load('client')}`);
    if (req.url === '/cookies.json') return res.end(cookies);
    if (req.url === '/analytics.js') {
      analyticsLoads++;
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end();
    }
    vite.middlewares(req, res, () => res.writeHead(404).end());
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  origin = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  browser = await browserType.launch();
});
afterAll(async () => {
  await browser?.close();
  await vite?.close();
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(async () => {
  page = await browser.newPage();
  errors = [];
  analyticsLoads = 0;
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }));
});
afterEach(() => page.close());

const button = (/** @type {string} */ name) => page.getByRole('button', { name, exact: true });
const allowed = (/** @type {string} */ text) => page.locator('output', { hasText: text }).waitFor();
/** Call a function of kiks-banner.js in the page. @param {string} code */
const banner = (code) => page.evaluate(`import('/banner/kiks-banner.js').then((kiks) => void kiks.${code})`);
const saveYes = () =>
  page.addInitScript(() => localStorage.setItem('kiks-consent', '{"v":1,"categories":{"analytics":true}}'));

it('renders on a server, where there is no page, as "no consent"', () => {
  expect(typeof document).toBe('undefined');
  const html = renderToString(createElement(Layout));
  expect(html).toContain('<output>false</output>');
  expect(html).toContain('<kiks-banner src="/cookies.json" lang="en"></kiks-banner>');
});

it('follows the choice: false, true after a yes, false after reset()', async () => {
  await page.goto(`${origin}/ssr`);
  await button('Accept all').waitFor();
  await allowed('false');
  expect(analyticsLoads).toBe(0);
  await banner('setConsent({ analytics: true })');
  await allowed('true');
  await expect.poll(() => analyticsLoads).toBe(1);
  await banner('reset()');
  await allowed('false');
  await button('Reject all').click();
  await allowed('false');
  await button('Reject all').waitFor({ state: 'detached' });
  expect(analyticsLoads).toBe(1);
  expect(errors).toEqual([]);
});

it('uses a yes from an earlier visit, without a hydration error', async () => {
  await saveYes();
  await page.goto(`${origin}/ssr`);
  await allowed('true');
  expect(await page.locator('html').getAttribute('data-kiks-consent')).toBe('');
  expect(await button('Accept all').count()).toBe(0);
  expect(errors).toEqual([]);
});

it('does not take a yes to version 1 for version 2 when React adds the banner', async () => {
  await saveYes();
  await page.goto(`${origin}/client`);
  await button('Accept all').waitFor();
  await allowed('false');
  expect(analyticsLoads).toBe(0);
  await button('Accept all').click();
  await allowed('true');
  await expect.poll(() => analyticsLoads).toBe(1);
  expect(errors).toEqual([]);
});
