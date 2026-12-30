<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/kiks-dark.svg">
    <img src="assets/kiks-light.svg" width="72" height="72" alt="kiks">
  </picture>
</p>

# kiks

See what your website stores before a visitor says yes.

kiks is a free, open-source cookie scanner, with a first version of a cookie banner. Run one command to see what a site
sets before any click, after Reject and after Accept, as a terminal report, JSON or a grade card you can share.

**Status: v0.3.** You can scan and grade a site, let your AI agent describe its cookies in `cookies.json`, check the
site against that file with a [GitHub Action](docs/action.md), and use a first version of the [banner](docs/banner.md).
New in v0.3: a [cookie page](docs/banner.md#cookie-page) built from the same file, and a
[React hook](docs/banner.md#react). See the [changelog](CHANGELOG.md#032---2026-12-30) for what changed and the known
limits.

## Try it

You need [Node.js](https://nodejs.org/) 20 or newer.

```sh
npx playwright install chromium   # once: the browser kiks scans with
npx github:Dvinge/kiks#v0.3.2 scan example.com --card card.png
```

![Demo of kiks scan finding a Google Analytics cookie set before consent and writing a Grade D share card](docs/img/demo.gif)

## Usage

`#v0.3.2` in the command above pins the release. Leave it out to run the newest code:
`npx github:Dvinge/kiks scan example.com`.

A real run against one of the test pages in this repo, which sets a Google Analytics cookie before anyone clicks:

```text
$ npx github:Dvinge/kiks scan http://127.0.0.1:8765/sets-ga-before.html
http://127.0.0.1:8765/sets-ga-before.html
Grade D

  banner found with Accept and Reject
  before you click anything: sets 1 tracking cookie
  after Reject: no tracking cookies, storage or requests
  after Accept: sets 1 tracking cookie
  1 other item not on the known tracker list (listed, not graded)

  Before a choice  1 tracking: _ga
                   0 unknown
  After Reject     0 tracking
                   1 unknown: consent
  After Accept     1 tracking: _ga
                   1 unknown: consent

How the grade works: https://github.com/Dvinge/kiks/blob/main/docs/grading.md
```

"Tracking" means the cookie, storage key or request host is on the known tracker list; "unknown" items are listed so
you can check them, but never lower the grade.

- `--json` prints `{ "result": ..., "grade": ... }`: the raw cookies, storage and requests per visit, and the grade
  with its reasons and classified items. Each cookie and storage key also says which script or response set it, never
  its value. [The JSON fields](docs/scan-json.md).
- `--declared cookies.json` compares the scan with [your list of cookies](docs/cookies-json.md#compare-it-with-your-site):
  what is on the site but not in the file (`undeclared`), what is there without a yes although the file says it needs one
  (`early`), and what is in the file but was not found (`unseen`). It never changes the grade.
- Exit code: `0` for grade A, B or C, `1` for D or F (so a CI step fails), `2` when the scan could not run (bad URL,
  site not reachable, timeout, a page that stops responding), the page
  [did not load fully](docs/grading.md#when-the-page-did-not-load-fully) or the site
  [answered with an error](docs/grading.md#when-the-site-answered-with-an-error) such as 403 or 404, with the reason
  on stderr. With `--declared` it is also `1` when something is undeclared or early, and `2` when the file is
  not valid.
- Colour only when the output is a terminal. Set `NO_COLOR=1` to turn it off.

### Share card

`--card card.png` writes a 1200x630 picture of the scan, ready for a post or a Slack thread; `--card card.html` writes
the same card as one self-contained HTML file. It shows what the first visit measured before any click: the cookies,
the other sites called and the browser storage, with their names, known trackers first. A and B sit on a blue plate,
C, D and F on a dark plate with an amber letter.

```sh
npx github:Dvinge/kiks scan guldgris.dk --card card.png
```

![kiks card for guldgris.dk: grade A, no banner found, and none needed](docs/img/card-guldgris.png)

![kiks card for the sets-ga-before test page: grade D, sets 1 tracking cookie before you click anything](docs/img/card-sets-ga-before.png)

The card is set in [Chivo Mono](https://github.com/Omnibus-Type/Chivo) (SIL Open Font License 1.1, see
[assets/fonts/OFL.txt](assets/fonts/OFL.txt)), embedded so the card needs no network.

## Use it with an AI agent

kiks finds the cookies, and your AI agent works out what they are. Say you tell Claude Code, or another agent that can
run commands, "set up kiks on this site":

1. kiks opens the site and finds five cookies. It knows `_ga` is Google Analytics, but not what `gmid` is.
2. For each cookie, kiks tells the agent which script or server set it.
3. The agent looks at that script and at your code, and works out that `gmid` comes from the login system. It also
   searches your code for cookies the scan could not see, such as one set after a login or a click.
4. It writes that down in `cookies.json` in your project: what the cookie is, who sets it and why. You check it and
   approve. If the agent can't find out what a cookie is, it says so instead of guessing.
5. The [cookie banner](docs/banner.md) reads that file to know what to ask about, and the
   [cookie page](docs/banner.md#cookie-page) lists what is in it.

When a new cookie shows up later, run it again. The agent only has to explain the new one.

To add it to a project for Claude Code, run this in the project's folder:

```sh
mkdir -p .claude/skills/kiks
curl -fsSL https://raw.githubusercontent.com/Dvinge/kiks/v0.3.2/skills/kiks/SKILL.md -o .claude/skills/kiks/SKILL.md
```

Then say "set up kiks on this site". Any other agent that can run commands can use it too: ask it to read
[skills/kiks/SKILL.md](skills/kiks/SKILL.md) and follow it. It is one plain Markdown file.

From a real run by Claude Code on the [small test shop](test/agent/README.md) in this repo (some rows left out, evidence
shortened):

| Item | What it is | Category | Evidence |
| --- | --- | --- | --- |
| `sid` | Links the visitor to their basket, which breaks without it | essential | `server.mjs:10-17` |
| `ui.t` | Light or dark theme | essential | `index.html:16-21` |
| `ui.l` | Choice of English. Found in code, not seen in the scan | essential | `index.html:23-28` |
| `_ga` | Tells visitors apart in Google Analytics | analytics | [Google's documentation](https://support.google.com/analytics/answer/11397207?hl=en) |
| `tk_ai` | Random anonymous ID for Jetpack statistics | analytics | [Jetpack's documentation](https://jetpack.com/support/cookies/) |
| `_sess_opt` | **Could not identify** | not declared | None found |

An agent can still be wrong, so read the entries and their evidence before you use them.

kiks itself uses no AI and needs no API key. Scanning and grading work without an agent.

## How the scan works

The scan finds the banner's Accept and Reject buttons by their text (English and Danish) and by the button ids and
classes of common consent platforms (Cookiebot, OneTrust, CookieYes, Didomi, Usercentrics, cookieconsent, Cookie
Information), also inside iframes.
Each visit uses a fresh browser profile, waits for the network to go quiet (at most ten seconds after the page has
loaded) and two more seconds, and records what is left: cookies (with first or third party and expiry), localStorage and
sessionStorage keys, and requests to other sites. After a click it waits for the site to save the choice (no request
open for two seconds, at most ten seconds), reloads the page and records again. If the button it clicked is back after
the reload, the choice was not saved and the report says "not tested" for that visit. Banners often appear late, so kiks
keeps looking for one for 4 more seconds, and for up to 10 seconds when a consent platform's script loaded. If a consent platform loaded or
a cookie notice seems to be on the page, but kiks finds no buttons, the report says so instead of "no banner".

## What it does

kiks measures, with no AI and no key. Your agent, or you, identifies what was found. `cookies.json` is the handover
between the two.

Here today:

- **Scan.** `npx github:Dvinge/kiks scan <url>` opens the site three times: before any choice, after "Reject" and after
  "Accept". It lists every cookie, every item in browser storage and every other site the page calls, then gives a grade
  and an image you can share. [How the grade works](docs/grading.md).
- **Describe.** One `cookies.json` in your repo says what each cookie is for, who sets it and how long it lives. Your
  agent writes it with the [skill](#use-it-with-an-ai-agent), or you write it by hand.
  [The cookies.json format](docs/cookies-json.md); check yours with `npx github:Dvinge/kiks validate`.
- **Ask.** A small banner, built from `cookies.json`, where rejecting is as easy as accepting and nothing flashes on
  load. [The web component](docs/banner.md) is a first version.
- **A cookie page** built from the same `cookies.json`, so the page and the banner can't drift apart.
  [Two lines of HTML](docs/banner.md#cookie-page).
- **React: a hook, the element works as is.** `useConsent("analytics")` tells a component whether the visitor said yes.
  [How to use it](docs/banner.md#react).
- **Keep it true.** A GitHub Action scans your site every month. The job fails when the grade is D or F, or when
  something is on the site that `cookies.json` does not list. [Set up the Action](docs/action.md).

kiks reports what it measured. It is not legal advice.

## Develop

Node.js 20 or newer. No build step: the source in `src/` and `banner/` is what runs.

```sh
npm install
npm run lint
npm run typecheck
npm test
```

The scanner tests serve the pages in `test/fixtures/` from a local server and need Chromium
(`npx playwright install chromium`). No test touches the internet.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
