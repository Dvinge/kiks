// The shareable card: a 1200×630 picture of one scan. cardHtml is pure; writeCard renders it to a file.
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {ReturnType<typeof import('./grade.js').grade>} Graded */

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

/** How many names a board row shows before "and N more". */
const MAX_NAMES = 4;

// Chivo Mono (SIL Open Font License 1.1, see assets/fonts/OFL.txt), embedded so the card is one self-contained file.
const FONT = readFileSync(new URL('../assets/fonts/ChivoMono.ttf', import.meta.url)).toString('base64');

const MARK = `<svg viewBox="0 0 40 40" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M31.5 12.2A15 15 0 1 0 31.5 27.8A4 4 0 0 1 30.6 22.6A3.4 3.4 0 0 1 30.6 17.4A4 4 0 0 1 31.5 12.2Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="13" cy="13.5" r="2"/><circle cx="20" cy="11" r="2"/><circle cx="11" cy="21" r="2"/><circle cx="19" cy="20" r="2"/><circle cx="14" cy="28" r="2"/><circle cx="22" cy="28.5" r="2"/></svg>`;

/** Names come from the scanned site, so everything that goes into the HTML is escaped. @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** @param {string[]} names */
function list(names) {
  if (names.length <= MAX_NAMES) return names.join(', ');
  return `${names.slice(0, MAX_NAMES).join(', ')} and ${names.length - MAX_NAMES} more`;
}

/**
 * The sentence under the host: the first grade line that says what a site does before consent or after Reject,
 * else the first line (the banner line).
 * @param {string[]} lines
 */
function sentence(lines) {
  const line = lines.find((l) => /^(before|after Reject).*: (sets|stores|sends)/.test(l)) ?? lines[0] ?? '';
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}.`;
}

/**
 * The card as one self-contained HTML page (font embedded, no network). Shows only what the scan measured:
 * the first visit's cookies, the other sites it called and its browser storage, before any click, trackers first.
 * Plate: A and B on cobalt (exit code 0, nothing stored before consent); C, D and F on a dark plate with an amber figure.
 * @param {ScanResult} result
 * @param {Graded} graded
 * @returns {string}
 */
export function cardHtml(result, graded) {
  const host = new URL(result.url).host;
  /** @param {import('./grade.js').Item['kind']} kind */
  const names = (kind) => graded.items.before.filter((i) => i.kind === kind).map((i) => i.name);
  /** @type {[string, string[]][]} */
  const rows = [
    ['Cookies', names('cookie')],
    ['Other sites called', names('request')],
    ['Browser storage', names('storage')],
  ];
  const good = graded.grade === 'A' || graded.grade === 'B';
  // A mono glyph is 0.6em wide; fit the host in the 780px column, no larger than 76px.
  const hostSize = Math.min(76, Math.floor(780 / (0.6 * host.length)));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>kiks scan: ${esc(host)} grade ${graded.grade}</title>
<style>
@font-face { font-family: "Chivo Mono"; src: url(data:font/ttf;base64,${FONT}) format("truetype"); font-weight: 100 900; }
:root {
  --color-paper: oklch(15% 0.012 262); --color-paper-2: oklch(11% 0.012 262);
  --color-ink: oklch(96% 0.005 250); --color-muted: oklch(70% 0.016 260); --color-rule: oklch(31% 0.014 262);
  --color-accent: oklch(62% 0.2 264); --color-accent-2: oklch(81% 0.16 82); --color-accent-ink: oklch(99.5% 0.003 250);
  --font: "Chivo Mono", ui-monospace, monospace; --rule-bar: 2px; --rule-hair: 1px; --pad: 56px;
}
* { box-sizing: border-box; margin: 0; }
html, body { width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; }
body { background: var(--color-paper); color: var(--color-ink); font: 400 20px/1.4 var(--font); font-variant-numeric: tabular-nums;
  display: flex; flex-direction: column; overflow: hidden; }
.strip, .foot { display: flex; align-items: center; justify-content: space-between; padding: 0 var(--pad); }
.strip { height: 76px; border-bottom: var(--rule-bar) solid var(--color-ink); }
.brand { display: flex; align-items: center; gap: 14px; font-weight: 800; font-size: 30px; letter-spacing: -0.03em; }
.muted { color: var(--color-muted); font-weight: 500; }
main { flex: 1; display: flex; gap: 48px; padding: 36px var(--pad) 0; }
.facts { flex: 1; min-width: 0; }
h1 { font-weight: 800; font-size: ${hostSize}px; line-height: 0.98; letter-spacing: -0.03em; white-space: nowrap; }
.sentence { margin-top: 16px; font-size: 22px; font-weight: 500; }
.board { margin-top: 32px; width: 100%; border-collapse: collapse; }
.board th { text-align: left; font-weight: 500; font-size: 16px; color: var(--color-muted); padding-bottom: 8px; border-bottom: var(--rule-bar) solid var(--color-ink); }
.board td { padding: 14px 0; border-bottom: var(--rule-hair) solid var(--color-rule); white-space: nowrap; }
.board .label { width: 250px; font-weight: 500; }
.board .count { width: 64px; font-weight: 800; font-size: 28px; color: var(--color-accent-2); }
.board .names { max-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--color-muted); }
.plate { align-self: flex-start; width: 290px; height: 352px; border: var(--rule-bar) solid var(--color-ink); background: var(--color-paper-2);
  display: flex; flex-direction: column; justify-content: space-between; padding: 18px 22px; }
.plate .label { font-weight: 500; font-size: 20px; }
.plate .figure { font-weight: 800; font-size: 260px; line-height: 0.8; letter-spacing: -0.03em; color: var(--color-accent-2); }
.plate.good { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-accent-ink); }
.plate.good .figure { color: var(--color-accent-ink); }
.foot { height: 84px; font-size: 20px; }
.cmd { border: var(--rule-bar) solid var(--color-ink); padding: 10px 16px; font-weight: 500; }
</style>
</head>
<body>
<header class="strip">
  <div class="brand">${MARK}kiks</div>
  <div class="muted">Scanned ${esc(result.scannedAt.slice(0, 10))}</div>
</header>
<main>
  <div class="facts">
    <h1>${esc(host)}</h1>
    <p class="sentence">${esc(sentence(graded.lines))}</p>
    <table class="board">
      <tr><th colspan="3">Measured before any click</th></tr>
${rows.map(([label, found]) => `      <tr><td class="label">${label}</td><td class="count">${found.length}</td><td class="names">${esc(list(found))}</td></tr>`).join('\n')}
    </table>
  </div>
  <div class="plate${good ? ' good' : ''}">
    <div class="label">Grade</div>
    <div class="figure">${graded.grade}</div>
  </div>
</main>
<footer class="foot">
  <div class="cmd">npx github:Dvinge/kiks scan ${esc(host)}</div>
  <div class="muted">github.com/Dvinge/kiks</div>
</footer>
</body>
</html>
`;
}

/**
 * Write the card: HTML when the path ends in .html, else a PNG screenshot of that HTML.
 * @param {string} path
 * @param {ScanResult} result
 * @param {Graded} graded
 */
export async function writeCard(path, result, graded) {
  const html = cardHtml(result, graded);
  if (/\.html?$/i.test(path)) return writeFile(path, html);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: CARD_WIDTH, height: CARD_HEIGHT } });
    await page.setContent(html);
    await page.evaluate('document.fonts.ready'); // the embedded font, before the shot
    await page.screenshot({ path, type: 'png' });
  } finally {
    await browser.close();
  }
}
