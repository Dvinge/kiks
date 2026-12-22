import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { CATEGORIES, ITEM_FIELDS, KINDS, LANG, NAME, TOP_FIELDS, validate } from '../src/declaration.js';

const readJson = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const example = readJson('../examples/cookies.json');
const schema = readJson('../schema/cookies.schema.json');

/** A copy of the example with item 0 changed. @param {Record<string, unknown>} change */
function withItem0(change) {
  const copy = structuredClone(example);
  copy.items[0] = { ...copy.items[0], ...change };
  return copy;
}

describe('validate', () => {
  it('passes the example', () => {
    expect(validate(example)).toEqual([]);
  });

  it('reports a missing name', () => {
    expect(validate(withItem0({ name: undefined }))).toEqual(['items[0].name: missing']);
  });

  it('reports an unknown category', () => {
    expect(validate(withItem0({ category: 'statistics' }))).toEqual([
      'items[0].category: "statistics" is not one of essential, preferences, analytics, replay, marketing',
    ]);
  });

  it('reports a missing purpose.en', () => {
    expect(validate(withItem0({ purpose: { da: 'Husker dit valg.' } }))).toEqual([
      'items[0].purpose.en: missing (English is required)',
    ]);
  });

  it('reports the same name and kind twice, but allows the same name in another kind', () => {
    const copy = structuredClone(example);
    copy.items.push({ ...copy.items[0] });
    expect(validate(copy)).toEqual(['items[4].name: "kiks_consent" (cookie) is declared twice']);
    copy.items[4].kind = 'localStorage';
    expect(validate(copy)).toEqual([]);
  });

  it('reports a * that is not at the end, unknown fields, a bad version and a non-object', () => {
    const copy = withItem0({ name: '_ga*x', expires: '1 year' });
    copy.version = '1';
    expect(validate(copy)).toEqual([
      'version: must be a whole number of 1 or more',
      'items[0].expires: unknown field (allowed: name, kind, category, provider, lifetime, purpose)',
      'items[0].name: "_ga*x" may only have one * and only at the end',
    ]);
    expect(validate([])).toEqual(['top level: must be an object with "version" and "items"']);
  });
});

describe('schema/cookies.schema.json', () => {
  const item = schema.$defs.item;
  it('says the same as validate()', () => {
    expect(Object.keys(schema.properties)).toEqual(TOP_FIELDS);
    expect(schema.required).toEqual(['version', 'items']);
    expect(Object.keys(item.properties)).toEqual(ITEM_FIELDS);
    expect(item.required).toEqual(ITEM_FIELDS);
    expect(item.properties.kind.enum).toEqual(KINDS);
    expect(item.properties.category.enum).toEqual(CATEGORIES);
    expect(item.properties.name.pattern).toBe(NAME.source);
    expect(item.properties.purpose.propertyNames.pattern).toBe(LANG.source);
    expect(item.properties.purpose.required).toEqual(['en']);
  });

  it('is the schema the example points to', () => {
    expect(example.$schema).toBe(schema.$id);
  });
});

describe('kiks validate', () => {
  it('prints the item count for a valid file and exits 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await main(['validate', 'examples/cookies.json'])).toBe(0);
    expect(log).toHaveBeenCalledWith('examples/cookies.json: 4 items, ok');
    log.mockRestore();
  });

  it('prints one line per problem and exits 1', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kiks-')), 'cookies.json');
    writeFileSync(file, JSON.stringify(withItem0({ category: 'statistics', purpose: {} })));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await main(['validate', file])).toBe(1);
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      `${file}: items[0].category: "statistics" is not one of essential, preferences, analytics, replay, marketing`,
      `${file}: items[0].purpose.en: missing (English is required)`,
    ]);
    log.mockRestore();
  });

  it('scan --declared prints the same problems on stderr and exits 2 without scanning', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kiks-')), 'cookies.json');
    writeFileSync(file, JSON.stringify(withItem0({ category: 'statistics' })));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['scan', 'http://127.0.0.1:1/', '--declared', file])).toBe(2);
    expect(await main(['scan', 'http://127.0.0.1:1/', '--declared', 'no-such-file.json'])).toBe(2);
    expect(err.mock.calls.map((c) => c[0])).toEqual([
      `${file}: items[0].category: "statistics" is not one of essential, preferences, analytics, replay, marketing`,
      expect.stringMatching(/^kiks: could not read no-such-file\.json/),
    ]);
    err.mockRestore();
  });

  it('exits 2 when the file is missing', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['validate', 'no-such-file.json'])).toBe(2);
    expect(err.mock.calls[0][0]).toMatch(/^kiks: could not read no-such-file\.json/);
    err.mockRestore();
  });
});
