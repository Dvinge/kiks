import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { validate } from './declaration.js';
import { grade } from './grade.js';
import { exitCode, report } from './report.js';

export const USAGE = `kiks: see what your website stores before a visitor says yes

Usage:
  kiks scan <url> [--json] [--card <file>]   Scan a site
  kiks validate [file]                       Check a cookies.json (default: ./cookies.json)
  kiks --help                                Show this help
  kiks --version                             Show the version

Options:
  --json          Print { result, grade } as JSON
  --card <file>   Write a 1200x630 share card: PNG, or HTML when <file> ends in .html
  -h, --help      Show this help
  -v, --version   Show the version

Exit codes: 0 for grade A, B or C; 1 for D or F; 2 when the scan could not run.
validate exits 0 when the file is valid, 1 when it has problems, 2 when it cannot be read.
Colour is used only on a terminal; set NO_COLOR to turn it off.

https://github.com/Dvinge/kiks`;

/**
 * @typedef {object} CliArgs
 * @property {string | undefined} command  First positional argument, e.g. "scan".
 * @property {string | undefined} url      Second positional argument: the site to scan, or the file to validate.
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
 * `kiks validate [file]`: print "<file>: N items, ok" or one line per problem.
 * @param {string} file
 * @returns {number} 0 valid, 1 problems, 2 unreadable
 */
function validateFile(file) {
  let obj;
  try {
    obj = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`kiks: could not read ${file}: ${err instanceof Error ? err.message : err}`);
    return 2;
  }
  const problems = validate(obj);
  if (problems.length === 0) {
    const n = obj.items.length;
    console.log(`${file}: ${n} ${n === 1 ? 'item' : 'items'}, ok`);
    return 0;
  }
  for (const p of problems) console.log(`${file}: ${p}`);
  return 1;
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
    if (!URL.canParse(url)) {
      console.error(`kiks: "${args.url}" is not a valid URL`);
      return 2;
    }
    try {
      const { scan } = await import('./scan.js'); // loads Playwright only when scanning
      const result = await scan(url);
      const graded = grade(result);
      if (args.json) {
        console.log(JSON.stringify({ result, grade: graded }, null, 2));
      } else {
        console.log(report(result, graded, { color: !!process.stdout.isTTY && !process.env.NO_COLOR }));
      }
      if (args.card) {
        const { writeCard } = await import('./card.js');
        await writeCard(args.card, result, graded);
        // stderr under --json so stdout stays valid JSON
        (args.json ? console.error : console.log)(`\nCard: ${args.card}`);
      }
      return exitCode(graded.grade);
    } catch (err) {
      // Playwright errors carry a call log after the first line; the first line says what went wrong.
      const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
      console.error(`kiks: could not scan ${url}: ${msg}`);
      return 2;
    }
  }
  if (args.command === 'validate') return validateFile(args.url ?? 'cookies.json');
  console.error(`kiks: unknown command "${args.command}"\n\n${USAGE}`);
  return 2;
}
