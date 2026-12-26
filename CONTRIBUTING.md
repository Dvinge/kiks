# Contributing to kiks

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Setup

You need Node.js 20 or newer.

```sh
git clone https://github.com/Dvinge/kiks.git
cd kiks
npm install
npx playwright install chromium   # the browser the scanner will use
node bin/kiks.js --help
```

kiks is plain JavaScript (ES modules) with types written as JSDoc comments. There is no build step: the files in
`src/` are what runs.

## The three commands

```sh
npm run lint        # ESLint
npm run typecheck   # TypeScript checks the JSDoc types (no output files)
npm test            # Vitest
```

CI runs all three on Node 20 and 22 for every pull request. Please run them before you open one.

`npm test` uses Chromium. CI also runs the banner tests in Firefox and WebKit. If you change something in `banner/`, you can
do the same:

```sh
npx playwright install firefox webkit   # once
KIKS_BROWSER=firefox npm run test:banner
KIKS_BROWSER=webkit npm run test:banner
```

## Tests never hit real sites

Tests must not visit real websites, ours or anyone else's. Scanner tests load small fixture pages served by the test
suite itself on localhost. That keeps CI fast, repeatable and polite.

Pure logic (parsing, grading, diffing) gets plain unit tests next to the other files in `test/`.

## Pull requests

- Keep them small and focused on one change.
- Add or update tests for what you changed.
- If users will notice the change, add a line under "Unreleased" in `CHANGELOG.md` and update the docs.
- kiks reports what it measured. Wording in output and docs says what a site does ("sets 3 cookies before you
  click anything"), never whether it is legal.

## License

By contributing you agree that your contribution is licensed under the MIT license.
