# Changelog

All notable changes to kiks are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/).

## Unreleased

### Added

- The banner, as a first version: `banner/kiks-banner.js`, one file under 5 KB gzipped with no dependencies. It gives you
  `<kiks-banner>`, which asks for consent per category from your `cookies.json`, in English and Danish, and functions such
  as `hasConsent("analytics")` for your scripts. See [docs/banner.md](docs/banner.md).
- A GitHub Action that scans your site on a schedule and checks it against `cookies.json`. The report is in the job
  summary and the share card is an artifact. The job fails on grade D or F, and on undeclared or early items. See
  [docs/action.md](docs/action.md).
- A skill for Claude Code and other AI agents that can run commands, [skills/kiks/SKILL.md](skills/kiks/SKILL.md): it
  scans a site, works out what each undeclared cookie is from your code and the vendor's documentation, and writes
  `cookies.json`. What it finds no evidence for stays undeclared and is listed. See
  [Use it with an AI agent](README.md#use-it-with-an-ai-agent).
- `cookies.json` format for declaring every cookie and storage item a site sets, with a JSON Schema
  (`schema/cookies.schema.json`) so editors complete it, an example and [docs](docs/cookies-json.md).
- `kiks validate [cookies.json]` checks the file and prints one line per problem (exit `1`), or `N items, ok`.
- `kiks scan --json` says who set each cookie and storage key (`setBy`: the script URLs or the response with
  `Set-Cookie`) and what its value looks like (`valueShape`: length and kind, never the value). Cookies also have
  `httpOnly`, `secure` and `sameSite`. See [docs/scan-json.md](docs/scan-json.md).
- `kiks scan --declared cookies.json` compares the scan with the file: `undeclared` items with who set them, `early`
  items (declared non-essential, but there before a choice or after Reject) and `unseen` ones. Undeclared or early items
  give exit code `1`. The file never changes the grade: a known tracker declared as `essential` still counts, and the
  report says so. See [docs/cookies-json.md](docs/cookies-json.md#compare-it-with-your-site).

### Fixed

- A connection that broke while the page loaded could hide the banner or a tracker and give a wrong grade. kiks now
  makes that visit again, at most three tries, and gives no grade (exit code `2`) when the page still did not load fully.
  See [docs/grading.md](docs/grading.md#when-the-page-did-not-load-fully).
- kiks reloaded the page right after clicking Accept or Reject, which could cancel the request that saves the choice.
  The report then described a visit without a choice. kiks now waits for the choice to be saved, and says "not tested"
  when the banner is back after the reload. See [docs/grading.md](docs/grading.md#when-the-choice-was-not-saved).

- Facebook's login SDK no longer counts as tracking. Only the Meta Pixel does (`fbevents.js` and `/signals/` on
  `connect.facebook.net`, `facebook.com/tr`, the cookies `_fbp` and `_fbc`), so a site that only offers Facebook login can
  get a better grade.
- Matomo's cookies (`_pk_id`, `_pk_ses`, `_pk_cvar`, `_pk_ref`) now count as analytics. A site that sets them before a
  choice or after Reject gets a lower grade than before.
- A cookie notice whose buttons kiks could not find was reported as "no banner found, and none needed". The report now
  says that a cookie notice seems to be there, and `--json` has `banner.notice`. See
  [docs/grading.md](docs/grading.md#when-a-cookie-notice-is-there-but-its-buttons-were-not-found).
- Buttons such as "Ja til cookies", "Nej tak til cookies" and "Yes to cookies" are now found as Accept and Reject.
- Siteimprove's cookies (`nmstat`, `siteimproveses`) and requests now count as analytics. A site that has them before a
  choice or after Reject can get a lower grade than before.
- The share card could cut off the tracker behind the grade when a site calls many other sites. The card and the terminal
  report now list trackers first, then the rest, by name.

### Changed

- Request URLs in `--json` no longer include the query string, which can carry visitor ids. A host called twice with
  only a different query is listed once.

## 0.1.0 - 2026-12-21

The first release: a scanner that shows what a website stores and sends before and after a visitor clicks its cookie
banner, with a grade and a share card. The banner itself is not in this release.

```sh
npx playwright install chromium
npx github:Dvinge/kiks#v0.1.0 scan example.com --card card.png
```

### Added

- `kiks scan <url>` visits a site three times in fresh browser profiles (no choice, after Reject, after Accept) and
  records cookies, browser storage and requests to other sites.
- A grade from A to F with its reasons, following the rules in [docs/grading.md](docs/grading.md). Well-known
  trackers lower the grade; unknown cookies and requests are listed but never do.
- A readable terminal report: the grade, the reasons, and per visit the tracking and unknown items by name. Colour on
  a terminal only, off with `NO_COLOR`.
- `--json` prints `{ result, grade }` for scripts.
- `--card card.png` writes a 1200x630 share card of the scan (`--card card.html` for a self-contained HTML version).
- Exit codes for CI: `0` for A, B or C, `1` for D or F, `2` when the scan could not run, with a short reason.
- Banner detection in English and Danish, including accented labels ("Acceptér") and "Ja tak" / "Nej tak". The scan
  waits for banners that appear late, and when a consent platform (Cookiebot, OneTrust, CookieYes, Didomi,
  Usercentrics, Cookie Information) loaded but its buttons were not found, the report says so instead of claiming no
  banner is needed.
- `kiks --help` and `kiks --version`.

### Known limits

- One page per scan: kiks opens the URL you give it and does not follow links.
- Banner buttons are found by their English or Danish text. A banner in another language is reported as not
  found.
- Only the first layer of a banner is used. "Settings" or "Customise" panels are not opened, so a banner without a
  Reject button on its first layer is graded as having none.
- The list of known trackers is short. Anything not on it shows up as "unknown" and does not change the grade.
