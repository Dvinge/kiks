import { describe, expect, it } from 'vitest';
import { compare } from '../src/compare.js';
import { grade } from '../src/grade.js';
import { exitCode, report } from '../src/report.js';

/** @typedef {import('../src/types.js').ScanResult} ScanResult */
/** @typedef {import('../src/declaration.js').DeclaredItem} DeclaredItem */

const empty = { cookies: [], storage: [], requests: [] };
/** @param {Partial<ScanResult['runs']>} runs @returns {ScanResult} */
const scan = (runs) => ({
  url: 'https://example.com',
  scannedAt: '2026-12-22T10:00:00Z',
  banner: { found: true, accept: true, reject: true },
  runs: { before: empty, reject: empty, accept: empty, ...runs },
});
/** @param {string} name @param {DeclaredItem['category']} category @param {DeclaredItem['kind']} [kind] @returns {DeclaredItem} */
const item = (name, category, kind = 'cookie') => ({ name, category, kind, provider: 'x', lifetime: '1 year', purpose: { en: 'x' } });
/** @param {string[]} names */
const cookies = (...names) => ({ ...empty, cookies: names.map((name) => ({ name, domain: 'example.com' })) });

describe('compare', () => {
  it('undeclared: listed once, with every visit and the first setBy that was seen', () => {
    const setBy = { via: /** @type {const} */ ('script'), urls: ['https://example.com/a.js'] };
    const r = scan({
      before: { ...empty, cookies: [{ name: 'gmid', domain: 'example.com', setBy: null }] },
      accept: { ...empty, cookies: [{ name: 'gmid', domain: 'example.com', setBy }] },
    });
    expect(compare(r, []).undeclared).toEqual([
      { name: 'gmid', kind: 'cookie', visits: ['before', 'accept'], domain: 'example.com', setBy },
    ]);
  });

  it('matches per kind: a declared cookie does not cover a storage key', () => {
    const r = scan({ accept: { ...empty, storage: [{ key: 'theme', area: 'session' }] } });
    const c = compare(r, [item('theme', 'essential')]);
    expect(c.undeclared).toMatchObject([{ name: 'theme', kind: 'sessionStorage' }]);
    expect(c.unseen).toEqual([{ name: 'theme', kind: 'cookie' }]);
    expect(compare(r, [item('theme', 'essential', 'sessionStorage')])).toEqual({ undeclared: [], unseen: [], early: [], conflicts: [] });
  });

  it('matches exact names and prefixes only', () => {
    const c = compare(scan({ accept: cookies('ab', 'abc', 'p_1', 'xp_1') }), [item('ab', 'analytics'), item('p_*', 'analytics')]);
    expect(c.undeclared.map((u) => u.name)).toEqual(['abc', 'xp_1']);
    expect(c.unseen).toEqual([]);
  });

  it('uses the most specific declaration: exact name, then the longest prefix', () => {
    const declared = [item('a*', 'marketing'), item('a_b*', 'essential'), item('a_bc', 'analytics')];
    const c = compare(scan({ before: cookies('a_x', 'a_bx', 'a_bc') }), declared);
    expect(c.early.map((e) => [e.name, e.category])).toEqual([['a_x', 'marketing'], ['a_bc', 'analytics']]);
  });

  it('early: before a choice or after Reject, never after Accept only', () => {
    const r = scan({ before: cookies('b'), reject: cookies('r'), accept: cookies('b', 'r', 'a') });
    const c = compare(r, ['a', 'b', 'r'].map((n) => item(n, 'preferences')));
    expect(c.early).toEqual([
      { name: 'b', kind: 'cookie', category: 'preferences', visits: ['before'] },
      { name: 'r', kind: 'cookie', category: 'preferences', visits: ['reject'] },
    ]);
  });

  it('names a visit once when a cookie is there on two paths', () => {
    expect(compare(scan({ before: cookies('a', 'a') }), []).undeclared).toMatchObject([{ name: 'a', visits: ['before'] }]);
  });

  it('skips visits that were not made', () => {
    expect(compare(scan({ before: cookies('a'), reject: null, accept: null }), []).undeclared[0].visits).toEqual(['before']);
  });

  it('a tracker declared as essential is a conflict, also through a prefix, and the grade ignores the file', () => {
    const r = scan({ before: cookies('_ga'), reject: cookies('_ga') });
    const c = compare(r, [item('_g*', 'essential')]);
    expect(c.conflicts).toEqual([{ name: '_ga', kind: 'cookie', provider: 'Google Analytics', visits: ['before', 'reject'] }]);
    expect(grade(r).grade).toBe('F');
    expect(report(r, grade(r), { comparison: c })).toContain('is on the known tracker list (Google Analytics)');
  });

  it('_gcl_ls with only a load status is no conflict; the visit that adds an ID is', () => {
    const status = { ...empty, storage: [{ key: '_gcl_ls', area: /** @type {const} */ ('local'), loadStatusOnly: /** @type {const} */ (true) }] };
    const id = { ...empty, storage: [{ key: '_gcl_ls', area: /** @type {const} */ ('local') }] };
    const declared = [item('_gcl_ls', 'essential', 'localStorage')];
    expect(compare(scan({ before: status }), declared).conflicts).toEqual([]);
    const both = scan({ before: status, accept: id });
    expect(compare(both, declared).conflicts).toMatchObject([{ name: '_gcl_ls', visits: ['accept'] }]);
    expect(compare(both, []).undeclared).toEqual([{ name: '_gcl_ls', kind: 'localStorage', visits: ['before', 'accept'] }]);
  });
});

describe('exit code with a comparison', () => {
  const ok = { undeclared: [], unseen: [], early: [], conflicts: [] };
  it('is 1 for undeclared or early items, not for unseen ones', () => {
    const c = compare(scan({ before: cookies('a') }), []);
    expect(exitCode('A', c)).toBe(1);
    expect(exitCode('A', compare(scan({ before: cookies('a') }), [item('a', 'marketing')]))).toBe(1);
    expect(exitCode('A', compare(scan({}), [item('a', 'marketing')]))).toBe(0);
    expect(exitCode('A', ok)).toBe(0);
    expect(exitCode('D', ok)).toBe(1);
  });
});
