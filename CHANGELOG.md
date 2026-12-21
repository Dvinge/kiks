# Changelog

All notable changes to kiks are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/).

## Unreleased

### Fixed

- Banner buttons with accents are found: "Acceptér" counts as Accept. "Ja tak" and "Nej tak" now count as Accept and
  Reject too.
- The scan no longer misses a banner that appears a few seconds after the page loads: it keeps looking for 4 seconds,
  and up to 10 seconds when a consent platform's script loaded, so repeated scans of a site agree.
- When a consent platform (Cookiebot, OneTrust, CookieYes, Didomi, Usercentrics, Cookie Information) loaded but no
  buttons were found, the report says so and never "no banner found, and none needed". `--json` has the platform in
  `banner.platform`.

### Added

- `kiks scan <url> --card card.png` writes a 1200x630 share card of the scan (`--card card.html` for a
  self-contained HTML version): the site, the grade, one sentence and what was stored or called before any click.
- A readable terminal report for `kiks scan`: the grade, the reasons, and per visit the tracking and unknown items by
  name, with a link to the grading rules. Colour on a terminal only, off with `NO_COLOR`.
- Exit codes for CI: `0` for A, B or C, `1` for D or F, `2` when the scan could not run, with a short reason.
- `--json` now prints `{ result, grade }`.
- `kiks scan <url>` visits a site three times in fresh browser profiles (no choice, after Reject, after Accept) and
  records cookies, browser storage and requests to other sites. `--json` prints the raw result; without it you get the
  grade and its reasons. If Chromium is missing, it says how to install it.
- Grading rules in [docs/grading.md](docs/grading.md) and the `grade()` function that applies them, with a list of
  well-known trackers. Unknown cookies and requests are listed but never lower the grade.
- `kiks --help` and `kiks --version`.
- Tests, lint and type checks run on every pull request (Node 20 and 22).
- Contributing guide, issue templates and a pull request template.
