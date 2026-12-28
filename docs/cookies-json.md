# cookies.json

`cookies.json` lives in your repo and lists every cookie and browser storage item your site sets: what it is for, who
sets it and how long it lives. `kiks scan --declared` compares your site with it. The [kiks banner](banner.md) reads
it too, and the [cookie page](banner.md#cookie-page) is built from it.

A small site, from [examples/cookies.json](../examples/cookies.json):

```json
{
  "$schema": "https://raw.githubusercontent.com/Dvinge/kiks/main/schema/cookies.schema.json",
  "version": 1,
  "items": [
    {
      "name": "kiks-consent",
      "kind": "localStorage",
      "category": "essential",
      "provider": "This site",
      "lifetime": "until cleared",
      "purpose": {
        "en": "Remembers your cookie choice so we don't ask again.",
        "da": "Husker dit cookievalg, så vi ikke spørger igen."
      }
    },
    {
      "name": "_ga_*",
      "kind": "cookie",
      "category": "analytics",
      "provider": "Google Analytics",
      "lifetime": "2 years",
      "purpose": {
        "en": "Keeps track of the current visit for our visitor statistics.",
        "da": "Holder styr på det aktuelle besøg til vores besøgsstatistik."
      }
    }
  ]
}
```

The `$schema` line is optional. With it, editors such as VS Code complete the fields and flag mistakes as you type.

An AI agent can write the file for you: see [Use it with an AI agent](../README.md#use-it-with-an-ai-agent).

## Fields

| Field | Required | What it holds |
| --- | --- | --- |
| `version` | yes | The consent version, a whole number from 1. Raise it when you add something that needs consent, together with the [banner's `version`](banner.md#ask-again), and the banner asks visitors again. |
| `items` | yes | The list of items below. |

Each item:

| Field | Required | What it holds |
| --- | --- | --- |
| `name` | yes | The exact name, or a prefix ending in `*` for names that vary (`_ga_*` covers `_ga_ABC123`). One `*`, at the end only. |
| `kind` | yes | `cookie`, `localStorage` or `sessionStorage`. |
| `category` | yes | `essential`, `preferences`, `analytics`, `replay` (session recording) or `marketing`. Only `essential` items are set without consent. |
| `provider` | yes | Who sets it: a company or service, or your own site. |
| `lifetime` | yes | How long it lives, in words: `1 year`, `session`, `until cleared`. |
| `purpose` | yes | What it is for, one short text per language code: `{ "en": "...", "da": "..." }`. English is required; add more languages as you like (`de`, `pt-BR`). |

Which category:

- The record of the visitor's cookie choice is `essential`.
- State the page needs to work as the visitor expects is `essential`: scroll position, theme, language, login session.
  You can still list a theme or a language as `preferences` if you want to ask first, as
  [examples/cookies.json](../examples/cookies.json) does.
- When in doubt about something that measures or identifies the visitor, pick the category that needs consent.

The same name may appear once per kind: a `theme` cookie and a `theme` localStorage key are two items.

## Check it

```sh
npx github:Dvinge/kiks validate            # reads ./cookies.json
npx github:Dvinge/kiks validate path/to/cookies.json
```

A valid file prints one line and exits with `0`:

```text
cookies.json: 4 items, ok
```

Otherwise kiks prints one line per problem, with where it is, and exits with `1` (`2` when the file can't be read or
isn't JSON):

```text
cookies.json: version: must be a whole number of 1 or more
cookies.json: items[0].category: "stats" is not one of essential, preferences, analytics, replay, marketing
cookies.json: items[0].purpose.en: missing (English is required)
cookies.json: items[1].name: "_ga" (cookie) is declared twice
```

`kiks validate` and the JSON Schema in [schema/cookies.schema.json](../schema/cookies.schema.json) check the same
rules.

## Compare it with your site

```sh
npx github:Dvinge/kiks scan example.com --declared cookies.json
```

The report ends with what differs. This is one of the test pages in this repo:

```text
  Compared with your cookies.json
  1 undeclared (found, not in the file)
    gmid (cookie on 127.0.0.1): before a choice, after Reject, after Accept, set by http://127.0.0.1:8765/declared.html
  1 early (declared non-essential, there without a yes)
    theme (localStorage, preferences): before a choice, after Reject
  1 unseen (declared, not found in this scan; not an error)
    old (cookie)
```

- **undeclared**: found on the page, but not in the file. Add it to the file, or remove it from the site.
- **early**: declared with any category except `essential`, but there before a choice or after Reject. Set it only after
  a yes, or correct its category if it really is essential.
- **unseen**: in the file, but not found. For information only: a scan opens one page and does not log in, so keys set
  behind a login, a click or on another page are listed here.

The exit code is `1` when something is undeclared or early, also when the grade is A, so you can run the command again
to check that you are done. A file that is not valid gives the same messages as `kiks validate`, and exit code `2`
without a scan. With `--json` the lists are in `comparison`; see [the JSON fields](scan-json.md#comparison).

An item is matched by `kind` and `name`: the exact name, or a prefix ending in `*`. If several match, the exact name
wins, then the longest prefix. Requests to other sites are not compared: the file only covers cookies and storage.

**The file never changes the grade.** If you declare a known tracker such as `_ga` as `essential`, the grade still
counts it as tracking, and the report says that the two disagree:

```text
  _ga (cookie) is declared essential, but is on the known tracker list (Google Analytics); the grade follows the list
```
