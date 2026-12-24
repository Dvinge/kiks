// Draws docs/img/demo.gif from a real scan of test/fixtures/sets-ga-before.html. Needs Chromium and ImageMagick.
// Run it when the report or the card changes: node docs/demo.js
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const URL_SCANNED = 'http://127.0.0.1:8765/sets-ga-before.html';

/** Scan the fixture with the real CLI, run in `dir`. Returns what it printed; the card is written to dir/card.png. @param {string} dir */
async function scanFixture(dir) {
  const page = await readFile(join(root, 'test/fixtures/sets-ga-before.html'));
  const server = createServer((req, res) => {
    if (req.url === '/sets-ga-before.html') res.writeHead(200, { 'content-type': 'text/html' }).end(page);
    else res.writeHead(404).end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(8765, '127.0.0.1', () => resolve(undefined));
  });
  try {
    const args = [join(root, 'bin/kiks.js'), 'scan', URL_SCANNED, '--card', 'card.png'];
    const { stdout } = await run(process.execPath, args, { cwd: dir }).catch((e) => {
      if (e.code === 1) return e; // grade D exits with 1
      throw e;
    });
    return /** @type {string} */ (stdout);
  } finally {
    server.close();
  }
}

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const dir = await mkdtemp(join(tmpdir(), 'kiks-demo-'));
try {
  const output = await scanFixture(dir);
  // The report fits the frame without its last lines: the link to the grading rules and "Card: card.png".
  const report = output.split('\nHow the grade works')[0].trimEnd();
  const [font, card, mark] = await Promise.all([
    readFile(join(root, 'assets/fonts/ChivoMono.ttf'), 'base64'),
    readFile(join(dir, 'card.png'), 'base64'),
    readFile(join(root, 'assets/kiks-dark.svg'), 'utf8'),
  ]);

  const command = `<b>$ npx github:Dvinge/kiks scan ${URL_SCANNED}\n  --card card.png</b>`;
  const frames = [
    { seconds: 1.4, body: `<pre>${command}</pre>` },
    // kiks prints nothing while it scans, so this is a caption, not terminal text.
    { seconds: 1, body: `<pre>${command}</pre><p>Scanning: before a choice, after Reject, after Accept</p>` },
    { seconds: 2.4, body: `<pre>${command}\n${esc(report).replace(/^Grade .*$/m, '<strong>$&</strong>')}</pre>` },
    { seconds: 3, body: `<figure><img src="data:image/png;base64,${card}" alt=""><figcaption>card.png</figcaption></figure>` },
  ];

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    for (const [i, { body }] of frames.entries()) {
      // The colours are the card's (src/card.js).
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: "Chivo Mono"; src: url(data:font/ttf;base64,${font}) format("truetype"); font-weight: 100 900; }
:root { --color-paper: oklch(15% 0.012 262); --color-ink: oklch(96% 0.005 250); --color-muted: oklch(70% 0.016 260);
  --color-accent-2: oklch(81% 0.16 82); --font: "Chivo Mono", monospace; }
* { box-sizing: border-box; margin: 0; }
body { height: 540px; background: var(--color-paper); color: var(--color-ink); font: 400 19px/25px var(--font); }
header { height: 56px; padding: 0 40px; display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid; }
.brand { display: flex; align-items: center; gap: 10px; font-size: 24px; font-weight: 800; letter-spacing: -0.03em; }
.brand svg { width: 32px; height: 32px; }
pre { font: inherit; padding: 18px 40px 0; }
b { font-weight: 700; }
strong { font-weight: 800; color: var(--color-accent-2); }
p, figcaption, .command { color: var(--color-muted); }
p { padding: 25px 40px 0; }
figure { padding-top: 16px; text-align: center; }
img { display: block; width: 800px; height: 420px; margin: 0 auto 8px; border: 2px solid var(--color-ink); }
</style><header><div class="brand">${mark}kiks</div><div class="command">scan</div></header>${body}`);
      await page.evaluate('document.fonts.ready');
      await page.screenshot({ path: join(dir, `${i}.png`) });
    }
  } finally {
    await browser.close();
  }

  const images = frames.flatMap(({ seconds }, i) => ['-delay', String(seconds * 100), join(dir, `${i}.png`)]);
  await run('convert', ['-loop', '0', ...images, '-layers', 'Optimize', join(root, 'docs/img/demo.gif')]);
  console.log(output);
} finally {
  await rm(dir, { recursive: true });
}
