import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../.github/install-browser.sh', import.meta.url));
const has = (/** @type {string} */ command) => spawnSync('bash', ['-c', command]).status === 0;

/** @type {string} */
let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kiks-install-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/**
 * Runs the script with a stand-in for npx, so nothing is installed.
 * @param {string} npx what the stand-in does; $n is the number of the attempt
 */
function run(npx) {
  const file = join(dir, 'npx');
  writeFileSync(file, `#!/usr/bin/env bash\ncd "${dir}"\necho "$*" >> calls\nn=$(wc -l < calls)\n${npx}\n`);
  chmodSync(file, 0o755);
  const { status, stdout } = spawnSync('bash', [script, 'chromium', '1s'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: dir + delimiter + process.env.PATH },
  });
  return { status, stdout, calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') };
}

describe.skipIf(process.platform === 'win32')('install-browser.sh', () => {
  it('installs once when it works', () => {
    const { status, calls } = run('exit 0');
    expect(status).toBe(0);
    expect(calls).toEqual(['playwright install --with-deps chromium']);
  });

  it('tries once more after a failure', () => {
    const { status, stdout, calls } = run('[ $n -gt 1 ]');
    expect(status).toBe(0);
    expect(calls).toHaveLength(2);
    expect(stdout).toContain('Trying once more');
  });

  it('fails after two failures', () => {
    const { status, calls } = run('exit 3');
    expect(status).toBe(3);
    expect(calls).toHaveLength(2);
  });

  it.skipIf(!has('command -v timeout && sudo -n true'))('stops a slow install that runs as root, then tries again', () => {
    const { status, calls } = run(`[ $n -gt 1 ] || sudo -n -- sh -c 'echo $$ > pid; sleep 60; true'`);
    expect(status).toBe(0);
    expect(calls).toHaveLength(2);
    const pid = readFileSync(join(dir, 'pid'), 'utf8').trim();
    expect(() => execFileSync('ps', ['-p', pid])).toThrow();
  });
});
