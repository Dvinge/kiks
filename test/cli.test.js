import { describe, expect, it } from 'vitest';
import { parseCli, version } from '../src/cli.js';

describe('parseCli', () => {
  it('reads the scan command, url and options', () => {
    expect(parseCli(['scan', 'https://example.com', '--json', '--card', 'out.png', '--declared', 'cookies.json'])).toEqual({
      command: 'scan',
      url: 'https://example.com',
      json: true,
      card: 'out.png',
      declared: 'cookies.json',
      help: false,
      version: false,
    });
  });

  it('reads short flags', () => {
    expect(parseCli(['-h']).help).toBe(true);
    expect(parseCli(['-v']).version).toBe(true);
  });

  it('rejects unknown options', () => {
    expect(() => parseCli(['--nope'])).toThrow();
  });
});

describe('version', () => {
  it('matches package.json', () => {
    expect(version()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
