# Changelog

All notable changes to kiks are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/).

## Unreleased

### Added

- The [web page](https://dvinge.github.io/kiks/) shows the banner, the cookie page and the React hook, and links to their
  docs and to the GitHub Action.

### Fixed

- Banners with the buttons "OK til alle" ("OK to all") and "OK til nødvendige" ("OK to necessary") are found, so kiks
  tests Reject and Accept there. Before, it only said that it could not find the buttons.
- Google's storage key `_gcl_ls` no longer counts as tracking while it holds only the
  [load status of Google's tag](docs/grading.md#which-items-count-as-tracking), which has no ID. A site that stored
  nothing else from the tracker list before a choice could get D or F for it. With anything else in it the key still
  counts.
- A site that refuses its own scripts (403 or 429), as bot protection does, no longer gets a grade for half a page. kiks
  tries again, and if a script is still refused it exits with `2` and
  [names the status and the script](docs/grading.md#when-the-site-answered-with-an-error).
- The Google Ads measurement ping (`/ccm/collect`) counts as tracking on `google.com` too, as it already did on
  `googlesyndication.com`. So do the Google Ads pings `/pagead/1p-conversion/` and `/pagead/1p-user-list/` there. A site
  that sends one of them before a choice or after Reject now gets C where it could get A. Nothing else on
  `www.google.com` counts.

## 0.3.2 - 2026-12-30

A small release that finds more tracking and spends less time waiting. Some sites can get another grade than with 0.3.1,
although the site is the same:

- Lower, often C instead of A: a site that asks Google for ads through `googlesyndication.com`, or sends the Google Ads
  measurement ping, before a choice or after Reject. The same goes for requests to Adobe and Adform. Their cookies can
  lower the grade to D or F.
- Lower, B instead of A: a site whose Cookie Information banner has "Accept selected" but no Reject on the first layer.
- Better, A instead of B: a site whose only Reject button says "Kun påkrævede" ("only required").

The [known limits](#known-limits) are the same as in 0.3.0.

```sh
npx playwright install chromium
npx github:Dvinge/kiks#v0.3.2 scan example.com --card card.png
```

### Changed

- The [skill](skills/kiks/SKILL.md) names the kiks version it belongs to, and its commands run that version. Before, they
  ran the newest code, also when the skill came from a release.

### Fixed

- The GitHub Action no longer waits for hours when the browser install is stuck on a slow package mirror. It stops the
  install after 5 minutes and tries once more. On macOS runners there is no limit, only the second try.
- Scans of sites that never stop sending requests are faster: kiks waits at most 10 seconds after the page has loaded for
  the network to go quiet. Before, it waited 30 seconds per page load.
- A scan no longer hangs when a script on the page or in an iframe never ends. After 30 seconds without an answer from the
  page it stops with an error (exit code 2).
- `kiks scan --json` says who set an item that is written while the page closes or reloads (`pagehide`), such as the
  scroll position TanStack Router keeps in `sessionStorage`. Before, its `setBy` was `null`. Grades do not change.
- "Accept selected" on a Cookie Information banner is no longer taken for Reject. A site with that button but no Reject on
  the first layer now gets at most B; before, it could get A.
- A button that says "Kun påkrævede" ("only required") counts as Reject.
- An ad request to `googlesyndication.com` (`/gampad/ads`) counts as Google Ads, as it already did on `doubleclick.net`.
  Google's ad library can use either host. A site that asks for ads there before a choice or after Reject can get a lower
  grade: C instead of A or B.
- Adobe (cookies `AMCV_*`, `s_ecid`, `demdex`, requests to `demdex.net`) and Adform (cookie `uid` on `adform.net`,
  requests to `track.adform.net` and `adx.adform.net`) count as tracking. Before, they were listed as unknown. A site that
  uses them before a choice or after Reject can get a lower grade.
- The Google Ads measurement ping (`/ccm/collect` on `googlesyndication.com`) and Adform's cookie sync
  (`cm.adform.net/cookie`, `c1.adform.net/serving/cookie/match`) count as tracking. Before, they were listed as unknown. A
  site that sends one of them before a choice or after Reject now gets C where it could get A.

## 0.3.1 - 2026-12-28

A small release that makes the scan more accurate and the skill more thorough. A few sites can get another grade than with
0.3.0, although the site is the same:

- Lower: a site that sets Google's advertising cookies `__gads` or `__gpi` before a choice or after Reject.
- Better: a site that only loads Google's ad library before a choice or after Reject, without asking for an ad.

The [known limits](#known-limits) are the same as in 0.3.0.

```sh
npx playwright install chromium
npx github:Dvinge/kiks#v0.3.1 scan example.com --card card.png
```

### Changed

- The [skill](skills/kiks/SKILL.md) also searches your code for cookies and storage keys the scan can't see, such as those
  set behind a login or a click. They are marked "found in code, not seen in the scan" in the agent's summary.
- The skill and [docs/cookies-json.md](docs/cookies-json.md) say how to class the visitor's cookie choice and state such as
  scroll position, theme, language and login session: `essential`. Before, the skill put theme and language under
  `preferences`.
- The skill tells the agent to run the kiks version from the same tag as the skill file, and that third-party requests are
  in the scan report, not in `cookies.json`.

### Fixed

- Loading Google's ad library (`gpt.js` and its own files) no longer counts as tracking. Every other request to
  `doubleclick.net`, such as one for an ad, still does. A site that only loads the library before a choice or after Reject
  can get a better grade: A or B instead of C.
- Google's advertising cookies `__gads` and `__gpi` count as tracking. Before, they were listed as unknown, so the number
  of tracking cookies was too low. A site that sets them before a choice or after Reject can get a lower grade.
- A banner with both buttons is no longer now and then read as one without Accept. It happened when the banner appeared
  just as kiks was looking, mostly on a busy machine, and the visit after Accept was then left out.

## 0.3.0 - 2026-12-26

`cookies.json` can now also be your cookie page, and React components can ask whether the visitor said yes. This release
also corrects the scan for some sites, so a result can read differently from 0.2.0 although the site is the same:

- No grade (exit code `2`) instead of a grade: a site that answers with an error page.
- Better or lower: a site with a Cookie Information banner or a "Brug kun nødvendige" button. kiks now finds the buttons,
  so the visits after Reject and Accept show what really happens.
- The same grade with another sentence: a site without a banner that stores something kiks does not know. The report no
  longer says "none needed" there.

```sh
npx playwright install chromium
npx github:Dvinge/kiks#v0.3.0 scan example.com --card card.png
```

### Added

- A cookie page: `<kiks-cookies src="/cookies.json">` lists what is in `cookies.json`, one table per category, in English
  or Danish. [How to add it](docs/banner.md#cookie-page). It needs the `kiks-banner.js` from the same version.
- A React hook: `useConsent("analytics")` from `banner/react.js` is `true` after a yes, and follows the choice.
  `<kiks-banner>` works in React 19 as it is. [How to use it](docs/banner.md#react).
- A web page for kiks, <https://dvinge.github.io/kiks/>, published from `site/`.
- A short demo of `kiks scan` in the README. `node docs/demo.js` draws it again from a real scan.

### Changed

- The README starts with the command to try and what the result looks like. The AI agent section comes after the usage.
- "No banner found, and none needed" is now only said when the page stores nothing before a choice. A site without a
  banner that stores cookies or storage keys kiks does not know gets another sentence, in the report and on the card:
  "no banner found; 3 stored items kiks does not know (check that they are necessary)". No grade changes.

### Fixed

- An error page no longer gets a grade. When the site answers with status 400 or higher (it blocks the scanner, or the
  address does not exist), kiks exits with `2` and names the status. Before, such a page could get an A and a card. A site
  that answers 403 while it checks the browser, and then loads the real page, is graded as usual.
- The Accept and Reject buttons of Cookie Information banners are found, and so is any "Brug kun nødvendige" button.
  Before, the report could say "no Reject on the first layer" although the button was there, and the grade was too low.

### Known limits

- One page per scan: kiks opens the URL you give it and does not follow links or log in.
- Banner buttons are found by their English or Danish text, or by the button ids and classes of common consent platforms.
- Only the first layer of a banner is used. "Settings" or "Customise" panels are not opened, so a banner without a
  Reject button on its first layer is graded as having none.
- The list of known trackers is short. Anything not on it shows up as "unknown" and does not change the grade.
- The skill has been tested on one small [test shop](test/agent/README.md), with Claude Code. Read what your agent writes
  before you use it.
- The banner, the cookie page and the React hook are tested in Chromium, Firefox and WebKit, but not on real phones or in
  Safari itself. The hook is tested with React 19 only.

## 0.2.0 - 2026-12-23

kiks now works together with your AI agent. The scan says who set each cookie, a skill tells the agent how to find out
what each one is for, `cookies.json` holds the answers, and `kiks validate` and `scan --declared` check them. kiks itself
still uses no AI and needs no key. This release also has a GitHub Action, a first version of the banner, and fixes that
change the result for some real sites: see "Changed" below for which grades can differ from 0.1.0.

```sh
npx playwright install chromium
npx github:Dvinge/kiks#v0.2.0 scan example.com --card card.png
```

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

- Some sites get a different grade than with 0.1.0, although the site is the same:
  - Better: a site that loads Facebook's SDK only for login, with no Meta Pixel.
  - Lower: a site that has Matomo's cookies, or Siteimprove's cookies or requests, before a choice or after Reject.
  - D instead of F: a site that sets tracking before a choice and has a cookie notice whose buttons kiks could not find.
  - Better or lower: a site where kiks now finds the buttons, or now waits for the choice to be saved, so the visits after
    Reject and Accept show what really happens.
  - No grade (exit code `2`) instead of a wrong one: a page that did not load fully because the connection broke.
- Request URLs in `--json` no longer include the query string, which can carry visitor ids. A host called twice with
  only a different query is listed once.

### Known limits

- One page per scan: kiks opens the URL you give it and does not follow links or log in.
- Banner buttons are found by their English or Danish text, or by the button ids of common consent platforms.
- Only the first layer of a banner is used. "Settings" or "Customise" panels are not opened, so a banner without a
  Reject button on its first layer is graded as having none.
- The list of known trackers is short. Anything not on it shows up as "unknown" and does not change the grade.
- The skill has been tested on one small [test shop](test/agent/README.md), with Claude Code. Read what your agent writes
  before you use it.
- The banner is a first version, tested in Chromium only. There is no React component and no cookie page yet.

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
