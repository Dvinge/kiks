// Compares a scan with a cookies.json declaration. Pure: no browser, no I/O. The rules are in docs/cookies-json.md.
import { matchName } from './trackers.js';

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {import('./types.js').Run} Run */
/** @typedef {import('./types.js').Cookie} Cookie */
/** @typedef {import('./types.js').StorageItem} StorageItem */
/** @typedef {import('./declaration.js').DeclaredItem} DeclaredItem */
/** @typedef {keyof ScanResult['runs']} Visit */

/**
 * A cookie or storage key the scan found, in `cookies.json` terms, with what the scan recorded about it.
 * @typedef {{ name: string, kind: DeclaredItem['kind'], visits: Visit[] }
 *   & Partial<Omit<Cookie, 'name'> & Pick<StorageItem, 'loadStatusOnly'>>} Found
 */

/**
 * @typedef {object} Comparison
 * @property {Found[]} undeclared  Found, but not in the file.
 * @property {{ name: string, kind: DeclaredItem['kind'] }[]} unseen  In the file, but not found.
 * @property {{ name: string, kind: DeclaredItem['kind'], category: DeclaredItem['category'], visits: Visit[] }[]} early
 *   Declared as non-essential, but there before a choice or after Reject. `visits` has only those two.
 * @property {{ name: string, kind: DeclaredItem['kind'], provider: string, visits: Visit[] }[]} conflicts
 *   Declared as essential, but on the known tracker list. The list wins: the grade counts them as tracking.
 */

/**
 * Every cookie and storage key once, with the visits it was in. Details come from the first visit that had it.
 * @param {ScanResult['runs']} runs
 * @returns {Found[]}
 */
function collect(runs) {
  /** @type {Map<string, Found>} */
  const found = new Map();
  for (const visit of /** @type {Visit[]} */ (['before', 'reject', 'accept'])) {
    const run = runs[visit];
    if (!run) continue;
    const items = [
      ...run.cookies.map((c) => ({ ...c, kind: /** @type {const} */ ('cookie') })),
      ...run.storage.map(({ key, area, ...rest }) => ({
        name: key,
        kind: /** @type {'localStorage' | 'sessionStorage'} */ (`${area}Storage`),
        domain: undefined,
        ...rest,
      })),
    ];
    for (const { name, kind, ...rest } of items) {
      const id = JSON.stringify([kind, name, rest.domain]);
      const seen = found.get(id);
      if (!seen) found.set(id, { name, kind, visits: [visit], ...rest });
      else {
        if (!seen.visits.includes(visit)) seen.visits.push(visit); // same name on two cookie paths
        seen.setBy ??= rest.setBy; // the write may have been missed in the earlier visit
        if (!('loadStatusOnly' in rest)) delete seen.loadStatusOnly; // a later visit added an ID
      }
    }
  }
  return [...found.values()];
}

/** @param {DeclaredItem} d @param {Found} f */
const covers = (d, f) =>
  d.kind === f.kind && (d.name.endsWith('*') ? f.name.startsWith(d.name.slice(0, -1)) : f.name === d.name);

/**
 * The declared item for something found: the exact name if there is one, else the longest prefix.
 * @param {DeclaredItem[]} declared
 * @param {Found} f
 */
function declarationOf(declared, f) {
  const rank = (/** @type {DeclaredItem} */ d) => (d.name.endsWith('*') ? d.name.length : Infinity);
  return declared.filter((d) => covers(d, f)).sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)))[0];
}

/**
 * @param {ScanResult} result
 * @param {DeclaredItem[]} declared  The `items` of a valid cookies.json.
 * @returns {Comparison}
 */
export function compare(result, declared) {
  const found = collect(result.runs);
  /** @type {Comparison} */
  const out = {
    undeclared: [],
    unseen: declared.filter((d) => !found.some((f) => covers(d, f))).map(({ name, kind }) => ({ name, kind })),
    early: [],
    conflicts: [],
  };
  for (const f of found) {
    const { name, kind, visits } = f;
    const d = declarationOf(declared, f);
    if (!d) {
      out.undeclared.push(f);
    } else if (d.category === 'essential') {
      const tracker = matchName(name, f.domain);
      const tracking = visits.filter(
        (v) => !result.runs[v]?.storage.some((s) => s.key === name && `${s.area}Storage` === kind && s.loadStatusOnly),
      );
      if (tracker && tracking.length) out.conflicts.push({ name, kind, provider: tracker.provider, visits: tracking });
    } else {
      const early = visits.filter((v) => v !== 'accept');
      if (early.length) out.early.push({ name, kind, category: d.category, visits: early });
    }
  }
  return out;
}
