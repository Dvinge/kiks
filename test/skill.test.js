// What an agent does with the skill is a manual test (test/agent/README.md). This keeps its examples valid.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CATEGORIES, validate } from '../src/declaration.js';

const skill = readFileSync(new URL('../skills/kiks/SKILL.md', import.meta.url), 'utf8');

it('has the frontmatter agents find it by', () => {
  expect(skill).toMatch(/^---\nname: kiks\ndescription: .+\n---\n/);
});

it('shows a starting file and an entry that pass kiks validate, and names every category', () => {
  const [file, entry] = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  expect(validate(file)).toEqual([]);
  expect(validate({ ...file, items: [entry] })).toEqual([]);
  for (const category of CATEGORIES) expect(skill).toContain(`\`${category}\``);
});
