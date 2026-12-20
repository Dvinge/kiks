import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { grade } from './grade.js';

export const USAGE = `kiks: see what your website stores before a visitor says yes

Usage:
  kiks scan <url> [--json] [--card <file>]   Scan a site
  kiks --help                                Show this help
  kiks --version                             Show the version

Options:
  --json          Print the raw scan result as JSON
  --card <file>   Write a shareable PNG card (coming soon)
  -h, --help      Show this help
  -v, --version   Show the version

https://github.com/Dvinge/kiks`;

/**
 * @typedef {object} CliArgs
 * @property {string | undefined} command  First positional argument, e.g. "scan".
 * @property {string | undefined} url      Second positional argument (the site to scan).
 * @property {boolean} json
 * @property {string | undefined} card
 * @property {boolean} help
 * @property {boolean} version
 */

/**
 * Parse command-line arguments (without the node and script paths).
 * Throws on unknown options, like `node:util` parseArgs.
 * @param {string[]} argv
 * @returns {CliArgs}
 */
export function parseCli(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: 'boolean', default: false },
      card: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });
  return {
    command: positionals[0],
    url: positionals[1],
    json: values.json ?? false,
    card: values.card,
    help: values.help ?? false,
    version: values.version ?? false,
  };
}

/** @returns {string} the version from package.json */
export function version() {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  return pkg.version;
}

/**
 * Run the CLI. Returns the process exit code.
 * @param {string[]} argv
 * @returns {Promise<number>}
 */
export async function main(argv) {
  /** @type {CliArgs} */
  let args;
  try {
    args = parseCli(argv);
  } catch (err) {
    console.error(`kiks: ${err instanceof Error ? err.message : err}\n\n${USAGE}`);
    return 2;
  }
  if (args.version) {
    console.log(version());
    return 0;
  }
  if (args.help || !args.command) {
    console.log(USAGE);
    return 0;
  }
  if (args.command === 'scan') {
    if (!args.url) {
      console.error(`kiks: scan needs a URL\n\n${USAGE}`);
      return 2;
    }
    const url = /^https?:\/\//i.test(args.url) ? args.url : `https://${args.url}`;
    try {
      const { scan } = await import('./scan.js'); // loads Playwright only when scanning
      const result = await scan(url);
      if (args.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        const g = grade(result);
        console.log([`${url}: grade ${g.grade}`, ...g.lines.map((l) => `  ${l}`)].join('\n'));
      }
      return 0;
    } catch (err) {
      console.error(`kiks: ${err instanceof Error ? err.message : err}`);
      return 1;
    }
  }
  console.error(`kiks: unknown command "${args.command}"\n\n${USAGE}`);
  return 2;
}
