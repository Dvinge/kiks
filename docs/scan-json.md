# The scan as JSON

`kiks scan <url> --json` prints `{ "result": ..., "grade": ... }`. `result.runs` has one entry per visit: `before`,
`reject` and `accept` (the last two are `null` when that button was not clicked). Each lists `cookies`, `storage` and
`requests`.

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

A storage item has `key`, `area` (`local` or `session`), `setBy` and `valueShape`.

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
- writes made while the page is closing or reloading (`pagehide`)

## No values

Cookie and storage values can identify a visitor, so they are never in the output. `valueShape` has the length and a
rough kind: `digits`, `uuid`, `json-like` or `other`.

Query strings and fragments are removed from the URLs in `setBy` and `requests` for the same reason. `result.url` is
the address you typed, unchanged.
