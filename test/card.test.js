import { describe, expect, it } from 'vitest';
import { cardHtml } from '../src/card.js';
import { grade } from '../src/grade.js';

/** @typedef {import('../src/types.js').ScanResult} ScanResult */

const empty = { cookies: [], storage: [], requests: [] };

/** Recorded from the sets-ga-before fixture (port fixed). @type {ScanResult} */
const gaBefore = {
  url: 'http://127.0.0.1:8765/sets-ga-before.html',
  scannedAt: '2026-12-20T09:36:00.000Z',
  banner: { found: true, accept: true, reject: true },
  runs: {
    before: {
      ...empty,
      cookies: [{ name: '_ga', domain: '127.0.0.1', thirdParty: false, expires: '2028-01-24T09:36:00.000Z' }],
      requests: [{ url: 'http://localhost:8765/pixel.gif' }],
    },
    reject: { ...empty, cookies: [{ name: 'consent', domain: '127.0.0.1', thirdParty: false, expires: null }] },
    accept: { ...empty, cookies: [{ name: '_ga', domain: '127.0.0.1', thirdParty: false, expires: '2028-01-24T09:36:00.000Z' }] },
  },
};

/** @param {string} html */
const text = (html) => html.replace(/<style>[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('cardHtml', () => {
  it('shows the host, the date, the grade, the sentence and the before-consent counts with names', () => {
    const t = text(cardHtml(gaBefore, grade(gaBefore)));
    expect(t).toContain('127.0.0.1:8765');
    expect(t).toContain('Scanned 2026-12-20');
    expect(t).toContain('Grade D');
    expect(t).toContain('Before you click anything: sets 1 tracking cookie.');
    expect(t).toContain('Cookies 1 _ga');
    expect(t).toContain('Other sites called 1 localhost');
    expect(t).toContain('Browser storage 0');
    expect(t).toContain('npx github:Dvinge/kiks scan 127.0.0.1:8765');
  });

  it('puts A on the cobalt plate and D on the dark one', () => {
    const clean = { ...gaBefore, banner: { found: false, accept: false, reject: false }, runs: { before: empty, reject: null, accept: null } };
    expect(cardHtml(clean, grade(clean))).toContain('class="plate good"');
    expect(text(cardHtml(clean, grade(clean)))).toContain('No banner found, and none needed.');
    expect(cardHtml(gaBefore, grade(gaBefore))).toContain('class="plate"');
  });

  it('escapes names from the site and caps long lists', () => {
    const names = ['<img src=x>', 'b', 'c', 'd', 'e', 'f'];
    const r = { ...gaBefore, runs: { ...gaBefore.runs, before: { ...empty, storage: names.map((key) => ({ key, area: /** @type {const} */ ('local') })) } } };
    const html = cardHtml(r, grade(r));
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('&#60;img src=x&#62;, b, c, d and 2 more');
  });

  it('names the tracker first, so a long list never cuts it', () => {
    const hosts = 'lkjihgfedcb'.split('').map((h) => `${h}.example`);
    const urls = [...hosts.map((h) => `https://${h}/x.js`), 'https://www.facebook.com/tr'];
    const r = { ...gaBefore, runs: { before: { ...empty, requests: urls.map((url) => ({ url })) }, reject: empty, accept: empty } };
    const graded = grade(r);
    expect(graded.grade).toBe('C');
    expect(text(cardHtml(r, graded))).toContain('Other sites called 12 www.facebook.com, b.example, c.example, d.example and 8 more');
  });
});
