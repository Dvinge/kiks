<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/kiks-dark.svg">
    <img src="assets/kiks-light.svg" width="72" height="72" alt="kiks">
  </picture>
</p>

# kiks

See what your website stores before a visitor says yes.

kiks is a free, open-source cookie banner and a scanner that checks it. It is being built in the open.

**Status: early.** The scan works; the report, the card and the banner are still being built. Watch the repo to follow
along.

```sh
npx playwright install chromium   # once: the browser kiks scans with
npx github:Dvinge/kiks scan example.com
npx github:Dvinge/kiks scan example.com --json   # the raw result: cookies, storage and requests per visit
```

The scan finds the banner's Accept and Reject buttons by their text (English and Danish) and by the button ids of
common consent platforms (Cookiebot, OneTrust, CookieYes, Didomi, Usercentrics, cookieconsent), also inside iframes.
Each visit uses a fresh browser profile, waits for the network to go quiet and two more seconds, and records what is
left: cookies (with first or third party and expiry), localStorage and sessionStorage keys, and requests to other
sites. After a click it reloads the page and records again.

## What it will do

- **Scan.** `npx kiks scan <url>` opens the site three times: before any choice, after "Reject" and after "Accept". It
  lists every cookie, every item in browser storage and every other site the page calls, then gives a grade and an
  image you can share. [How the grade works](docs/grading.md).
- **Describe.** One `cookies.json` in your repo says what each cookie is for, who sets it and how long it lives. The
  banner and your cookie page are built from that file, so they can't drift apart.
- **Ask.** A small banner, as a web component and a React component, where rejecting is as easy as accepting and
  nothing flashes on load.
- **Keep it true.** A GitHub Action runs the scan every month. When something new turns up, it opens a pull request
  with a description of the new cookie for you to check.

kiks reports what it measured. It is not legal advice.

## Develop

Node.js 20 or newer. No build step: the source in `src/` is what runs.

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
