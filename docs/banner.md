# The banner

`<kiks-banner>` asks your visitors for consent, one category at a time, from your [`cookies.json`](cookies-json.md). It is
one JavaScript file, under 5 KB gzipped, with no dependencies and no build step. This is a first version.

The banner, the cookie page and the React hook are tested in Chromium, Firefox and WebKit (the engine of Safari), in the
versions that come with Playwright. They are not tested on real phones or in Safari itself.

![The banner: a dark bar with "We would like to use cookies for statistics and marketing. Is that okay?", and the buttons Reject all, Accept all and Choose](img/banner.png)

## Add it to your site

1. Copy [`banner/kiks-banner.js`](../banner/kiks-banner.js) and your `cookies.json` to the folder your site is served
   from.
2. Put this in every page:

```html
<head>
  <script>
    try { if (JSON.parse(localStorage.getItem("kiks-consent")).v >= 1) document.documentElement.dataset.kiksConsent = ""; } catch {}
  </script>
  <script type="module" src="/kiks-banner.js"></script>
</head>
<body>
  <kiks-banner src="/cookies.json" lang="en"></kiks-banner>
```

Place `<kiks-banner>` first in `<body>`. It shows at the bottom of the window wherever you put it, and keyboard and screen
reader users then reach it first.

3. [Load your scripts only after a yes](#load-a-script-only-after-a-yes). The banner saves the answer; it does not
   block anything by itself.
4. Add `kiks-consent` to `cookies.json` as an `essential` `localStorage` item, as in the
   [example](cookies-json.md). That is where the choice is stored.
5. Check it: `npx github:Dvinge/kiks scan your-site.example --declared cookies.json`.

You can also load the file from a pinned version on jsDelivr:
`https://cdn.jsdelivr.net/gh/Dvinge/kiks@v0.3.0/banner/kiks-banner.js`. Your visitors' browsers then
call jsDelivr before they have chosen anything; with a copy on your own site they don't. The [cookie page](#cookie-page)
is in the same folder there, as `kiks-cookies.js`; load both files from the same place.

### What the head snippet does

It puts `data-kiks-consent` on `<html>` before the page is painted when the visitor has already chosen, so your own CSS can
use it from the first paint. The banner keeps the attribute up to date after that. The banner itself never flashes, with or
without the snippet: it draws nothing until it has checked for a saved choice.

## What visitors see

- A bar at the bottom. The rest of the page still works.
- **Reject all** and **Accept all**, two buttons that look the same.
- **Choose** opens a list with a checkbox for each category and the names of its items. Nothing is ticked beforehand.

![The banner after Choose: checkboxes for Statistics and Marketing with their cookie names, and the buttons Reject all, Accept all and Save](img/banner-choose.png)

Only categories with at least one item in `cookies.json` are shown. If everything in the file is `essential`, the
banner shows nothing, because there is nothing to ask about.

| Attribute | |
| --- | --- |
| `src` | Where your `cookies.json` is. Required. If it can't be read, the banner stays away, nothing gets a yes, and the browser console says why. |
| `lang` | `en` or `da`. Without it, the banner uses the `lang` of the page. Any other language gets English. |
| `version` | The consent version, `1` if left out. See [Ask again](#ask-again). |

## Load a script only after a yes

```html
<script type="module">
  import { hasConsent } from "/kiks-banner.js";

  let started = false;
  function start() {
    if (started || !hasConsent("analytics")) return;
    started = true;
    const script = document.createElement("script");
    script.src = "https://analytics.example/script.js";
    document.head.append(script);
  }

  start(); // said yes on an earlier visit
  document.addEventListener("kiks:consent-changed", start); // says yes now
</script>
```

The categories are the ones in `cookies.json`: `preferences`, `analytics`, `replay` and `marketing`.

| From `kiks-banner.js` | |
| --- | --- |
| `hasConsent(category)` | `true` after a yes to that category. Always `true` for `essential`. |
| `getConsent()` | The whole choice, such as `{ analytics: true, marketing: false }`, or `null` when there is none. |
| `setConsent(categories)` | Saves a choice, for when you build your own form. |
| `reset()` | Forgets the choice. The banner asks again. |

`kiks:consent-changed` fires on `document` after every choice, with the categories in `event.detail` (`null` after
`reset()`).

## React

React 19 renders `<kiks-banner>` as it is, so there is no wrapper component. For the visitor's answer there is a hook:
`useConsent("analytics")` is `true` after a yes, and your component renders again when the answer changes.

1. Copy [`banner/react.js`](../banner/react.js) and [`banner/kiks-banner.js`](../banner/kiks-banner.js) to one folder in
   your source code, for example `src/kiks/`, both from the same version. `react.js` imports `react` by name, so your
   bundler has to load it; a jsDelivr link in a `<script>` does not work for this file. `cookies.json` still goes in the
   folder your site is served from, often `public/`.
2. Make a component that loads your script after a yes:

```jsx
"use client"; // for Next.js; other setups ignore it

import { useEffect } from "react";
import { useConsent } from "./kiks/react.js";

let started = false;

export function Analytics() {
  const allowed = useConsent("analytics");
  useEffect(() => {
    if (!allowed || started) return;
    started = true;
    const script = document.createElement("script");
    script.src = "https://analytics.example/script.js";
    document.head.append(script);
  }, [allowed]);
  return null;
}
```

3. Put the head snippet, the banner and that component in your root layout:

```jsx
import { Analytics } from "./Analytics";

const snippet = `try { if (JSON.parse(localStorage.getItem("kiks-consent")).v >= 1) document.documentElement.dataset.kiksConsent = ""; } catch {}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: snippet }} />
      </head>
      <body>
        <kiks-banner src="/cookies.json" lang="en" />
        <Analytics />
        {children}
      </body>
    </html>
  );
}
```

- Importing `react.js` also registers `<kiks-banner>`, so you need no script tag for it. On a page where nothing uses the
  hook, import `kiks-banner.js` in a client component instead.
- `suppressHydrationWarning` is there because the snippet changes `<html>` before React starts. It covers only the
  attributes of that one element.
- `useConsent` is `false` on the server and in the first render in the browser, also for `essential`. The saved answer
  follows right after, so the server and the browser agree on the first render.
- A "Cookie settings" button: `<button type="button" onClick={() => document.querySelector("kiks-banner").open()}>`.

With TypeScript, turn on `allowJs` so the types in `react.js` are used, and tell JSX about the element in a file such as
`kiks.d.ts`:

```ts
import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "kiks-banner": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { src: string; version?: string };
    }
  }
}
```

The hook and the element are tested with React 19 only.

## Let visitors change their mind

Put a button on every page, for example in the footer:

```html
<button type="button" onclick="document.querySelector('kiks-banner').open()">Cookie settings</button>
```

When a yes becomes a no, scripts that already run keep running, and cookies they set stay. Delete those cookies and reload
the page in your `kiks:consent-changed` listener.

## Cookie page

`<kiks-cookies>` lists everything in your `cookies.json`, one table per category. The banner reads the same file, so the
two can't drift apart. Copy [`banner/kiks-cookies.js`](../banner/kiks-cookies.js) to the same folder as `kiks-banner.js`
(it imports that file, so take both from the same version), and put this where the list should be:

```html
<script type="module" src="/kiks-cookies.js"></script>
<kiks-cookies src="/cookies.json" lang="en"></kiks-cookies>
```

![A cookie page with a table each for strictly necessary, preferences and statistics, showing name, provider, purpose, lifetime and type, and a button "Change your choice"](img/cookie-page.png)

- `src` and `lang` work as on the banner. With `lang="da"` the headings and purposes are Danish; a purpose without a
  Danish text is shown in English. Provider and lifetime are shown as you wrote them.
- When a `<kiks-banner>` is on the page and there is something to choose, a **Change your choice** button opens it.
- If `cookies.json` can't be read, nothing is listed and the browser console says why.
- Items in a category kiks does not have are left out. `npx github:Dvinge/kiks validate` finds them.

The list is plain HTML in your page, so your own CSS for headings, tables and buttons applies. kiks only lets a wide table
scroll sideways in its own box on a narrow screen. The picture above uses this:

```css
kiks-cookies table { width: 100%; border-collapse: collapse; }
kiks-cookies caption { text-align: left; color: #595959; }
kiks-cookies :is(th, td) { padding: 8px 16px 8px 0; border-bottom: 1px solid #d9d9d9; text-align: left; vertical-align: top; }
kiks-cookies button { margin-top: 24px; padding: 8px 16px; font: inherit; }
```

## Ask again

When you add something that needs consent, raise the version in three places: the `version` attribute
(`<kiks-banner version="2" …>`), the number in the head snippet (`v >= 2`), and `version` in `cookies.json`. Visitors who
chose under a lower version are asked again, and `hasConsent()` is `false` until they answer. The attribute is the one that
decides.

## Colours and font

Set these on `kiks-banner` or on `:root`:

```css
kiks-banner {
  --kiks-bg: #ffffff;
  --kiks-fg: #1a1a1a;
  --kiks-accent: #0a5c36;
  --kiks-radius: 0;
  --kiks-font: Georgia, serif;
}
```

| Variable | What it colours | Default |
| --- | --- | --- |
| `--kiks-bg` | The bar, and the text on the buttons | `#17181c` |
| `--kiks-fg` | The text, and the ring around what has keyboard focus | `#f4f2ec` |
| `--kiks-accent` | The buttons and ticked checkboxes | `#f4f2ec` |
| `--kiks-radius` | The corners of the buttons | `6px` |
| `--kiks-font` | The font | `system-ui, sans-serif` |

Pick a `--kiks-accent` that stands out clearly from `--kiks-bg`: the button text has the colour of the bar. Reject and
Accept always share their look.

While the bar is open, the banner sets `padding-bottom` and `scroll-padding-bottom` on `<html>`, so it never hides the end
of the page or the element that has keyboard focus.
