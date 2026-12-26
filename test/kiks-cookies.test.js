// The cookie page in a real browser, on a page served locally.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { browserType } from './browser.js';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

const read = (/** @type {string} */ path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const example = JSON.parse(await read('examples/cookies.json'));
const fixture = await read('test/fixtures/kiks-cookies.html');

/** @type {import('node:http').Server} */
let server;
/** @type {import('playwright').Browser} */
let browser;
/** @type {import('playwright').Page} */
let page;
let origin = '';
let html = '';
let declared = example;

beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/kiks-banner.js' || req.url === '/kiks-cookies.js') {
      return res.writeHead(200, { 'content-type': 'text/javascript' }).end(await read(`banner${req.url}`));
    }
    if (req.url === '/cookies.json') return res.end(JSON.stringify(declared));
    if (req.url !== '/') return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html' }).end(html);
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
  html = fixture;
  declared = example;
  page = await browser.newPage();
});
afterEach(() => page.close());

/** The tables on the page, by the heading above each. */
async function tables() {
  await page.locator('kiks-cookies table').first().waitFor();
  return page.locator('kiks-cookies h2').evaluateAll((headings) =>
    headings.map((heading) => {
      const text = (/** @type {string} */ selector) =>
        [...(heading.nextElementSibling?.querySelectorAll(selector) ?? [])].map((node) => node.textContent);
      const rows = [...(heading.nextElementSibling?.querySelectorAll('tbody tr') ?? [])];
      return {
        heading: heading.textContent,
        caption: text('caption'),
        columns: text('thead th[scope=col]'),
        rows: rows.map((row) => [...row.children].map((cell) => cell.textContent)),
      };
    }),
  );
}
const button = (/** @type {string} */ name) => page.getByRole('button', { name, exact: true });

it('both files are small, and the banner stays under 5 KB gzipped', async () => {
  const [banner, cookies] = await Promise.all(
    ['banner', 'cookies'].map(async (name) => gzipSync(await read(`banner/kiks-${name}.js`), { level: 9 }).length),
  );
  console.log(`gzipped: kiks-banner.js ${banner} bytes, kiks-cookies.js ${cookies} bytes`);
  expect(banner).toBeLessThan(5 * 1024);
});

it('can be imported outside a browser', async () => {
  expect((await import('../banner/kiks-cookies.js')).KiksCookies).toBeTypeOf('function');
});

it.each([
  {
    lang: 'en',
    headings: { essential: 'Strictly necessary', preferences: 'Preferences', analytics: 'Statistics' },
    columns: ['Name', 'Provider', 'Purpose', 'Lifetime', 'Type'],
    caption: 'Cookies and browser storage: statistics',
  },
  {
    lang: 'da',
    headings: { essential: 'Strengt nødvendige', preferences: 'Præferencer', analytics: 'Statistik' },
    columns: ['Navn', 'Udbyder', 'Formål', 'Levetid', 'Type'],
    caption: 'Cookies og lagring i browseren: statistik',
  },
])('lists every item of the example once, under its category ($lang)', async ({ lang, headings, columns, caption }) => {
  html = fixture.replace('<kiks-cookies ', `<kiks-cookies lang="${lang}" `);
  await page.goto(origin);
  const shown = await tables();
  expect(shown.map(({ heading, rows }) => ({ heading, rows }))).toEqual(
    Object.entries(headings).map(([category, heading]) => ({
      heading,
      rows: example.items
        .filter((/** @type {any} */ item) => item.category === category)
        .map((/** @type {any} */ item) => [item.name, item.provider, item.purpose[lang], item.lifetime, item.kind]),
    })),
  );
  expect(shown.flatMap(({ rows }) => rows)).toHaveLength(example.items.length);
  for (const table of shown) expect(table.columns).toEqual(columns);
  expect(shown.at(-1)?.caption).toEqual([caption]);
});

it('shows texts as text, never as HTML, and falls back to English', async () => {
  const purpose = '<img src=x onerror="document.title = \'ran\'">';
  declared = { version: 1, items: [{ ...example.items[0], purpose: { en: purpose } }] };
  html = fixture.replace('<kiks-cookies ', '<kiks-cookies lang="da" ');
  await page.goto(origin);
  expect((await tables())[0].rows[0][2]).toBe(purpose);
  expect(await page.locator('kiks-cookies img').count()).toBe(0);
  expect(await page.title()).toBe('kiks-cookies');
  expect(await page.locator('kiks-cookies td[lang=en]').count()).toBe(1);
});

it('has a button that opens the banner again', async () => {
  await page.goto(origin);
  await button('Reject all').click();
  await button('Change your choice').click();
  await button('Accept all').waitFor();
});

it('has no button without a banner, or when there is nothing to choose', async () => {
  html = fixture.replace(/<kiks-banner .*/, '');
  await page.goto(origin);
  await tables();
  expect(await page.getByRole('button').count()).toBe(0);

  html = fixture;
  declared = { version: 1, items: [example.items[0]] };
  await page.goto(origin);
  await tables();
  expect(await page.getByRole('button').count()).toBe(0);
});

it('a wide table scrolls in its own box on a phone, not the page', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin);
  await tables();
  expect(await page.evaluate('document.documentElement.scrollWidth')).toBe(320);
});

it('shows nothing and says why when cookies.json cannot be read', async () => {
  html = fixture.replace('<kiks-cookies src="/cookies.json"', '<kiks-cookies src="/missing.json"');
  const error = page.waitForEvent('console', (m) => m.text().startsWith('kiks-cookies:'));
  await page.goto(origin);
  expect((await error).text()).toContain('could not read "/missing.json"');
  expect(await page.locator('kiks-cookies *').count()).toBe(0);
});
