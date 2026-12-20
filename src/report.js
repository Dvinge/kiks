// Turns a scan result and its grade into the text people read in a terminal. Pure: no I/O.

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {ReturnType<typeof import('./grade.js').grade>} Graded */
/** @typedef {import('./grade.js').Item} Item */

export const GRADING_URL = 'https://github.com/Dvinge/kiks/blob/main/docs/grading.md';

/** How many names to show per row before "and N more". */
const MAX_NAMES = 6;

/**
 * The process exit code for a grade: 1 for D and F so CI can fail on them, 0 otherwise.
 * Scan errors (bad URL, timeout) exit with 2; the CLI handles those.
 * @param {Graded['grade']} g
 */
export const exitCode = (g) => (g === 'D' || g === 'F' ? 1 : 0);

/**
 * @param {string[]} names
 */
function list(names) {
  if (names.length <= MAX_NAMES) return names.join(', ');
  return `${names.slice(0, MAX_NAMES).join(', ')} and ${names.length - MAX_NAMES} more`;
}

/**
 * @param {ScanResult} result
 * @param {Graded} graded
 * @param {{ color?: boolean }} [options]  ANSI colours; the CLI turns them on only for a TTY without NO_COLOR.
 * @returns {string}
 */
export function report(result, graded, { color = false } = {}) {
  /** @param {string} code @param {string} s */
  const paint = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const bold = (/** @type {string} */ s) => paint('1', s);
  const dim = (/** @type {string} */ s) => paint('2', s);
  const gradeColor = { A: '32', B: '32', C: '33', D: '31', F: '31' }[graded.grade];

  const out = [`${bold(result.url)}`, `Grade ${paint(`1;${gradeColor}`, graded.grade)}`, ''];
  out.push(...graded.lines.map((l) => `  ${l}`), '');

  /** @type {[string, Item[] | null][]} */
  const runs = [
    ['Before a choice', graded.items.before],
    ['After Reject', graded.items.reject],
    ['After Accept', graded.items.accept],
  ];
  const width = Math.max(...runs.map(([label]) => label.length)) + 2;
  for (const [label, items] of runs) {
    if (!items) continue;
    const tracking = items.filter((i) => i.tracking);
    const unknown = items.filter((i) => !i.tracking);
    const pad = ' '.repeat(width);
    out.push(`  ${bold(label.padEnd(width))}${tracking.length} tracking${tracking.length ? `: ${list(tracking.map((i) => i.name))}` : ''}`);
    out.push(`  ${pad}${dim(`${unknown.length} unknown${unknown.length ? `: ${list(unknown.map((i) => i.name))}` : ''}`)}`);
  }
  out.push('', dim(`How the grade works: ${GRADING_URL}`));
  return out.join('\n');
}
