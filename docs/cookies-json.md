# cookies.json

`cookies.json` lives in your repo and lists every cookie and browser storage item your site sets: what it is for, who
sets it and how long it lives. The kiks banner and cookie page will be built from it, and the scan will compare what it
finds with it, so the three can't drift apart.

A small site, from [examples/cookies.json](../examples/cookies.json):

```json
{
  "$schema": "https://raw.githubusercontent.com/Dvinge/kiks/main/schema/cookies.schema.json",
  "version": 1,
  "items": [
    {
      "name": "kiks_consent",
      "kind": "cookie",
      "category": "essential",
      "provider": "This site",
      "lifetime": "1 year",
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

## Fields

| Field | Required | What it holds |
| --- | --- | --- |
| `version` | yes | The consent version, a whole number from 1. Raise it when you add something that needs consent; the banner then asks visitors again. |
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
