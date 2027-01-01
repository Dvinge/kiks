// Applies the rules in docs/grading.md to a scan result. Pure: no browser, no I/O.
import { matchName, matchRequest } from './trackers.js';

/** @typedef {import('./types.js').ScanResult} ScanResult */
/** @typedef {import('./types.js').Run} Run */
/** @typedef {import('./trackers.js').Tracker} Tracker */

/**
 * One thing a visit left behind, classified. `provider` and `category` are set only for tracking items.
 * Requests are listed once per host.
 * @typedef {object} Item
 * @property {'cookie' | 'storage' | 'request'} kind
 * @property {string} name  Cookie name, storage key or request host.
 * @property {boolean} tracking
 * @property {string} [provider]
 * @property {string} [category]
 */

/** @typedef {'A' | 'B' | 'C' | 'D' | 'F'} Grade */

/** Cookies and storage weigh more in the grade than requests, so they come first. @type {Item['kind'][]} */
const KIND_ORDER = ['cookie', 'storage', 'request'];

/**
 * Tracking items first, so the ones behind the grade stay visible when a list is cut; then by kind and name.
 * @param {Item} a @param {Item} b
 */
const byWeight = (a, b) =>
  Number(b.tracking) - Number(a.tracking) ||
  KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
  a.name.localeCompare(b.name, 'en');

/**
 * What one visit left behind, in the order the report and the card list it.
 * @param {Run} run
 * @returns {Item[]}
 */
function classify(run) {
  /** @type {Map<string, Item>} */
  const items = new Map();
  /** @param {Item['kind']} kind @param {string} name @param {Tracker | undefined} t */
  const add = (kind, name, t) => {
    const item = t ? { kind, name, tracking: true, provider: t.provider, category: t.category } : { kind, name, tracking: false };
    if (!items.get(`${kind}:${name}`)?.tracking) items.set(`${kind}:${name}`, item);
  };
  for (const c of run.cookies) add('cookie', c.name, matchName(c.name, c.domain));
  for (const s of run.storage) add('storage', s.key, s.loadStatusOnly ? undefined : matchName(s.key, undefined));
  for (const r of run.requests) add('request', new URL(r.url).hostname, matchRequest(r.url));
  return [...items.values()].sort(byWeight);
}

/** @param {number} n @param {string} word */
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The facts about one visit, in words.
 * @param {Item[]} items
 */
function describe(items) {
  const t = items.filter((i) => i.tracking);
  const cookies = t.filter((i) => i.kind === 'cookie').length;
  const storage = t.filter((i) => i.kind === 'storage').length;
  const providers = [...new Set(t.filter((i) => i.kind === 'request').map((i) => i.provider))];
  const parts = [];
  if (cookies) parts.push(`sets ${count(cookies, 'tracking cookie')}`);
  if (storage) parts.push(`stores ${count(storage, 'tracking item')} in browser storage`);
  if (providers.length) parts.push(`sends requests to ${providers.join(', ')}`);
  return parts.length ? parts.join(', ') : 'no tracking cookies, storage or requests';
}

/**
 * The banner line for a page without a banner. "None needed" is only said when nothing was stored: kiks cannot know
 * whether a cookie it does not recognise is necessary.
 * @param {Item[]} before
 */
function noBannerLine(before) {
  if (before.some((i) => i.tracking)) return 'no banner found';
  const stored = before.filter((i) => i.kind !== 'request').length;
  if (!stored) return 'no banner found, and none needed';
  return `no banner found; ${count(stored, 'stored item')} kiks does not know (check that ${stored === 1 ? 'it is' : 'they are'} necessary)`;
}

/** @param {Item[] | null} items */
const sets = (items) => !!items?.some((i) => i.tracking && i.kind !== 'request');
/** @param {Item[] | null} items */
const calls = (items) => !!items?.some((i) => i.tracking && i.kind === 'request');

/**
 * Grade a scan. See docs/grading.md for the rules in plain words.
 * @param {ScanResult} result
 * @returns {{ grade: Grade, lines: string[], items: { before: Item[], reject: Item[] | null, accept: Item[] | null } }}
 */
export function grade(result) {
  const { banner, runs } = result;
  const rejectTested = banner.found && banner.reject && runs.reject !== null;
  const acceptTested = banner.found && banner.accept && runs.accept !== null;
  const items = {
    before: classify(runs.before),
    reject: rejectTested && runs.reject ? classify(runs.reject) : null,
    accept: acceptTested && runs.accept ? classify(runs.accept) : null,
  };

  /** @type {Grade} */
  let g = 'A';
  // A consent tool that loaded, or a notice on the page, is a banner kiks could not read, not a missing one: no F for "no banner".
  const unread = !banner.found && !!(banner.platform || banner.notice);
  const noBanner = !banner.found && !unread;
  if (sets(items.before) && (sets(items.reject) || noBanner)) g = 'F';
  else if (sets(items.before) || sets(items.reject)) g = 'D';
  else if (calls(items.before) || calls(items.reject)) g = 'C';
  else if (banner.found && banner.accept && !banner.reject) g = 'B';

  const lines = [];
  if (!banner.found && banner.platform) {
    lines.push(`a consent tool loaded (${banner.platform}), but kiks could not find its buttons`);
  } else if (unread) {
    lines.push('a cookie notice seems to be there, but kiks could not find its buttons');
  } else if (!banner.found) {
    lines.push(noBannerLine(items.before));
  } else if (banner.accept && banner.reject) {
    lines.push('banner found with Accept and Reject');
  } else if (banner.accept) {
    lines.push('banner found with Accept, but no Reject on the first layer');
  } else {
    lines.push(`banner found, but no ${banner.reject ? 'Accept' : 'Accept or Reject'} button on the first layer`);
  }
  lines.push(`before you click anything: ${describe(items.before)}`);
  if (items.reject) lines.push(`after Reject: ${describe(items.reject)}`);
  else if (banner.reject) lines.push('after Reject: not tested, the choice was not saved');
  else if (banner.found || unread) lines.push('after Reject: not tested, no Reject button was clicked');
  if (items.accept) lines.push(`after Accept: ${describe(items.accept)}`);
  else if (banner.accept) lines.push('after Accept: not tested, the choice was not saved');

  const unknown = new Set(
    [items.before, items.reject, items.accept].flatMap((run) => (run ?? []).filter((i) => !i.tracking).map((i) => `${i.kind}:${i.name}`)),
  );
  if (unknown.size) lines.push(`${count(unknown.size, 'other item')} not on the known tracker list (listed, not graded)`);

  return { grade: g, lines, items };
}
