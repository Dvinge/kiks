// What an agent does with the skill is a manual test (test/agent/README.md). This keeps its examples valid.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CATEGORIES, validate } from '../src/declaration.js';

/** @param {string} file */
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const skill = read('skills/kiks/SKILL.md');
const { version } = JSON.parse(read('package.json'));

it('has the frontmatter agents find it by', () => {
  expect(skill).toMatch(/^---\nname: kiks\ndescription: .+\n---\n/);
});

it('shows a starting file and an entry that pass kiks validate, and names every category', () => {
  const [file, entry] = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  expect(validate(file)).toEqual([]);
  expect(validate({ ...file, items: [entry] })).toEqual([]);
  for (const category of CATEGORIES) expect(skill).toContain(`\`${category}\``);
});

it('runs the version it belongs to in every command', () => {
  expect(skill).toContain(`This file belongs to kiks v${version}.`);
  expect(skill).not.toMatch(/npx github:Dvinge\/kiks(?!#)/);
});

// A release moves these by hand; this finds the ones it forgot.
it.each(['README.md', 'docs/action.md', 'docs/banner.md', 'skills/kiks/SKILL.md'])('%s pins the current version', (file) => {
  const pins = read(file).match(/(?<=Dvinge\/kiks[@#/]|`#)v\d+\.\d+\.\d+/g);
  expect(new Set(pins)).toEqual(new Set([`v${version}`]));
});
