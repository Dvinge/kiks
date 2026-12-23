import { describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { grade } from '../src/grade.js';
import { exitCode, report } from '../src/report.js';

/** @typedef {import('../src/types.js').ScanResult} ScanResult */

const empty = { cookies: [], storage: [], requests: [] };

/** Recorded from the sets-ga-before fixture. @type {ScanResult} */
const gaBefore = {
  url: 'http://127.0.0.1:8765/sets-ga-before.html',
  scannedAt: '2026-12-20T09:36:00.000Z',
  banner: { found: true, accept: true, reject: true },
  runs: {
    before: { ...empty, cookies: [{ name: '_ga', domain: '127.0.0.1', thirdParty: false, expires: '2028-01-24T09:36:00.000Z' }] },
    reject: { ...empty, cookies: [{ name: 'consent', domain: '127.0.0.1', thirdParty: false, expires: null }] },
    accept: {
      ...empty,
      cookies: [
        { name: '_ga', domain: '127.0.0.1', thirdParty: false, expires: '2028-01-24T09:36:00.000Z' },
        { name: 'consent', domain: '127.0.0.1', thirdParty: false, expires: null },
      ],
    },
  },
};

/** A site with no banner and only a first-party request it does not need one for. @type {ScanResult} */
const clean = {
  url: 'https://example.com',
  scannedAt: '2026-12-20T09:36:00.000Z',
  banner: { found: false, accept: false, reject: false },
  runs: { before: { ...empty, requests: [{ url: 'https://plausible.io/api/event' }] }, reject: null, accept: null },
};

describe('report', () => {
  it('prints the grade, the facts, a row per run and the grading link', () => {
    expect(report(gaBefore, grade(gaBefore))).toMatchInlineSnapshot(`
      "http://127.0.0.1:8765/sets-ga-before.html
      Grade D

        banner found with Accept and Reject
        before you click anything: sets 1 tracking cookie
        after Reject: no tracking cookies, storage or requests
        after Accept: sets 1 tracking cookie
        1 other item not on the known tracker list (listed, not graded)

        Before a choice  1 tracking: _ga
                         0 unknown
        After Reject     0 tracking
                         1 unknown: consent
        After Accept     1 tracking: _ga
                         1 unknown: consent

      How the grade works: https://github.com/Dvinge/kiks/blob/main/docs/grading.md"
    `);
  });

  it('leaves out runs that were not made', () => {
    expect(report(clean, grade(clean))).toMatchInlineSnapshot(`
      "https://example.com
      Grade A

        no banner found, and none needed
        before you click anything: no tracking cookies, storage or requests
        1 other item not on the known tracker list (listed, not graded)

        Before a choice  0 tracking
                         1 unknown: plausible.io

      How the grade works: https://github.com/Dvinge/kiks/blob/main/docs/grading.md"
    `);
  });

  it('shortens long name lists', () => {
    const many = { ...clean, runs: { ...clean.runs, before: { ...empty, storage: 'abcdefgh'.split('').map((key) => ({ key, area: /** @type {const} */ ('local') })) } } };
    expect(report(many, grade(many))).toContain('8 unknown: a, b, c, d, e, f and 2 more');
  });

  it('lists tracking cookies before tracking hosts, each by name, whatever order they were found in', () => {
    const cookies = ['nmstat', '_ga', 'z', 'a'].map((name) => ({ name, domain: 'example.com', thirdParty: false, expires: null }));
    const requests = ['https://www.facebook.com/tr', 'https://plausible.io/x', 'https://bat.bing.com/x', 'https://cdn.example/x'].map((url) => ({ url }));
    const r = { ...clean, runs: { ...clean.runs, before: { ...empty, cookies, requests } } };
    const out = report(r, grade(r));
    expect(out).toContain('4 tracking: _ga, nmstat, bat.bing.com, www.facebook.com\n');
    expect(out).toContain('4 unknown: a, z, cdn.example, plausible.io\n');
  });

  it('uses colour only when asked', () => {
    expect(report(gaBefore, grade(gaBefore))).not.toContain('\x1b[');
    expect(report(gaBefore, grade(gaBefore), { color: true })).toContain('\x1b[1;31mD\x1b[0m');
  });
});

describe('exit codes', () => {
  it('fails CI on D and F only', () => {
    expect(['A', 'B', 'C', 'D', 'F'].map((g) => exitCode(/** @type {any} */ (g)))).toEqual([0, 0, 0, 1, 1]);
    expect(exitCode(grade(gaBefore).grade)).toBe(1);
    expect(exitCode(grade(clean).grade)).toBe(0);
  });

  it('returns 2 with a clear message for a bad URL', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['scan', 'http://exa mple'])).toBe(2);
    expect(err).toHaveBeenCalledWith('kiks: "http://exa mple" is not a valid URL');
    expect(await main(['scan'])).toBe(2);
    err.mockRestore();
  });

  it('returns 2 when the page cannot be loaded', { timeout: 30_000 }, async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['scan', 'http://127.0.0.1:1/'])).toBe(2); // Chromium refuses port 1: a load error without leaving the machine
    expect(err.mock.calls[0][0]).toMatch(/^kiks: could not scan http:\/\/127\.0\.0\.1:1\/: .*net::ERR_/);
    err.mockRestore();
  });
});
