# The scan as JSON

`kiks scan <url> --json` prints `{ "result": ..., "grade": ... }`, plus `"comparison"` with `--declared`. `result.runs` has one entry per visit: `before`,
`reject` and `accept` (the last two are `null` when that button was not clicked, or when the
[choice was not saved](grading.md#when-the-choice-was-not-saved)). Each lists `cookies`, `storage` and `requests`.

`result.banner` says what the first visit found: `found`, `accept` and `reject` (buttons on the first layer), `platform`
(the consent platform that loaded, or `null`) and `notice` (`true` when no button was found but a [cookie notice seems to
be there](grading.md#when-a-cookie-notice-is-there-but-its-buttons-were-not-found)).

When there is no grade (exit code `2`), stdout is empty and the reason is on stderr. That includes a page that [did not
load fully](grading.md#when-the-page-did-not-load-fully) and a site that [answered with an
error](grading.md#when-the-site-answered-with-an-error).

A cookie:

```json
{
  "name": "_ga",
  "domain": ".example.com",
  "thirdParty": false,
  "expires": "2028-01-24T09:36:00.000Z",
  "httpOnly": false,
  "secure": false,
  "sameSite": "Lax",
  "setBy": {
    "via": "script",
    "urls": ["https://www.googletagmanager.com/gtag/js", "https://example.com/"]
  },
  "valueShape": { "length": 27, "kind": "other" }
}
```

A storage item has `key`, `area` (`local` or `session`), `setBy` and `valueShape`. It also has
`"loadStatusOnly": true` when it is Google's `_gcl_ls` with [only a load status](grading.md#which-items-count-as-tracking)
in it, which does not count as tracking.

## setBy

Who set the item, so you can find out what it is for.

- `via: "script"`: JavaScript wrote it. `urls` are the scripts on the call stack, nearest first, at most three. An
  inline script shows up as the page's own URL. The list is empty when the code has no URL of its own.
- `via: "http"`: a server sent it in a `Set-Cookie` header. `urls` has the address of that response.
- `null`: kiks did not see the write.

When an item is written more than once, the last write counts. Deletions are ignored.

kiks can't see these writes, so they give `null`:

- direct assignment, such as `localStorage.theme = 'dark'` (only `setItem` is seen)
- cookies set inside a worker
- writes made while a frame closes, or while the page moves to another origin (`pagehide`); a reload is fine

## No values

Cookie and storage values can identify a visitor, so they are never in the output. `valueShape` has the length and a
rough kind: `digits`, `uuid`, `json-like` or `other`.

Query strings and fragments are removed from the URLs in `setBy` and `requests` for the same reason. `result.url` is
the address you typed, unchanged.

## comparison

Only with `--declared cookies.json`: how the scan differs from the file. [What the lists
mean](cookies-json.md#compare-it-with-your-site).

```json
{
  "undeclared": [
    {
      "name": "gmid",
      "kind": "cookie",
      "visits": ["before", "reject", "accept"],
      "domain": "example.com",
      "setBy": { "via": "script", "urls": ["https://example.com/login.js"] },
      "valueShape": { "length": 3, "kind": "other" }
    }
  ],
  "unseen": [{ "name": "old", "kind": "cookie" }],
  "early": [{ "name": "theme", "kind": "localStorage", "category": "preferences", "visits": ["before", "reject"] }],
  "conflicts": [{ "name": "_ga", "kind": "cookie", "provider": "Google Analytics", "visits": ["accept"] }]
}
```

- `kind` is the one `cookies.json` uses: `cookie`, `localStorage` or `sessionStorage`.
- `visits` are the visits the item was in. In `early` only `before` and `reject` are listed.
- An `undeclared` item also has the other fields of the cookie or storage item above (shortened here), from the first
  visit it was in. A cookie on two domains is listed twice.
- `conflicts` are items declared as `essential` that are on the known tracker list. They don't change the exit code by
  themselves; the grade counts them as tracking.
