// Turns a scan result and its grade into the text people read in a terminal. Pure: no I/O.

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {ReturnType<typeof import('./grade.js').grade>} Graded */
/** @typedef {import('./grade.js').Item} Item */
/** @typedef {import('./compare.js').Comparison} Comparison */
/** @typedef {import('./compare.js').Visit} Visit */

export const GRADING_URL = 'https://github.com/Dvinge/kiks/blob/main/docs/grading.md';

/** How many names to show per row before "and N more". */
const MAX_NAMES = 6;

/**
 * The process exit code: 1 for D and F, or when the scan found undeclared or early items, so CI can fail on them.
 * Scan errors (bad URL, timeout) exit with 2; the CLI handles those.
 * @param {Graded['grade']} g
 * @param {Comparison} [comparison]  With --declared.
 */
export const exitCode = (g, comparison) =>
  g === 'D' || g === 'F' || comparison?.undeclared.length || comparison?.early.length ? 1 : 0;

/** @type {Record<Visit, string>} */
const VISITS = { before: 'before a choice', reject: 'after Reject', accept: 'after Accept' };
/** @param {Visit[]} visits */
const when = (visits) => visits.map((v) => VISITS[v]).join(', ');

/**
 * The comparison with cookies.json. Every item gets its own line: it is a to-do list.
 * @param {Comparison} c
 */
function compareLines(c) {
  const lines = [
    `${c.undeclared.length} undeclared (found, not in the file)`,
    ...c.undeclared.map((i) => {
      const what = i.domain ? `${i.kind} on ${i.domain}` : i.kind;
      const by = i.setBy?.urls.length ? `, set by ${i.setBy.urls[0]}` : '';
      return `  ${i.name} (${what}): ${when(i.visits)}${by}`;
    }),
    `${c.early.length} early (declared non-essential, there without a yes)`,
    ...c.early.map((i) => `  ${i.name} (${i.kind}, ${i.category}): ${when(i.visits)}`),
    `${c.unseen.length} unseen (declared, not found in this scan; not an error)`,
    ...c.unseen.map((i) => `  ${i.name} (${i.kind})`),
  ];
  for (const i of c.conflicts) {
    lines.push(`${i.name} (${i.kind}) is declared essential, but is on the known tracker list (${i.provider}); the grade follows the list`);
  }
  return lines;
}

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
 * @param {{ color?: boolean, comparison?: Comparison }} [options]  `color`: ANSI colours; the CLI turns
 *   them on only for a TTY without NO_COLOR. `comparison`: from compare(), with --declared.
 * @returns {string}
 */
export function report(result, graded, { color = false, comparison } = {}) {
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
  if (comparison) out.push('', `  ${bold('Compared with your cookies.json')}`, ...compareLines(comparison).map((l) => `  ${l}`));
  out.push('', dim(`How the grade works: ${GRADING_URL}`));
  return out.join('\n');
}
