# Check your site every month with GitHub Actions

Sites change: a new plugin or a new script can set a cookie nobody wrote down. The kiks Action scans your site on a
schedule, grades it, and compares it with your [`cookies.json`](cookies-json.md). It uses no AI and needs no secret.

Add this file to your repo as `.github/workflows/kiks.yml`:

```yaml
name: Cookies
on:
  schedule: [{ cron: "0 6 1 * *" }] # 06:00 UTC on the first of every month
  workflow_dispatch: # adds a "Run workflow" button
permissions:
  contents: read
jobs:
  kiks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: Dvinge/kiks@v0.2.0
        with:
          url: https://example.com
          declared: cookies.json # optional
```

The tag you write is the version of kiks that scans your site. The Action is not in v0.1.0. Until
[v0.2.0 is released](https://github.com/Dvinge/kiks/releases), write `Dvinge/kiks@main` to try it.

| Input | |
| --- | --- |
| `url` | The page to scan. Required. |
| `declared` | Path to your `cookies.json`. Without it, the job only checks the grade. |
| `card` | Where to write the [share card](../README.md#share-card). Default: `kiks-card.png`. |

The output `grade` is the grade, `A` to `F`. It is empty when the scan could not run.

## When the job fails

The job fails when `kiks scan` does:

- the grade is D or F,
- something is on the site that `cookies.json` does not list (undeclared), or is there without a yes although the file
  says it needs one (early). [More about both](cookies-json.md#compare-it-with-your-site),
- the scan could not run: the site did not answer, or `cookies.json` is not valid.

For undeclared items, run your AI agent with the [kiks skill](../skills/kiks/SKILL.md) to find out what they are, or
add them to `cookies.json` by hand. The Action never changes your files and opens no issues or pull requests.

## What you see

The report is in the summary of the run, and the card is in its list of artifacts. This is from the run that tests the
Action [in this repo](../.github/workflows/ci.yml), on a page with three items the file does not list:

```text
kiks: grade A

    http://127.0.0.1:8765/declared.html
    Grade A

      banner found with Accept and Reject
      before you click anything: no tracking cookies, storage or requests
      after Reject: no tracking cookies, storage or requests
      after Accept: sets 1 tracking cookie
      3 other items not on the known tracker list (listed, not graded)

      Before a choice  0 tracking
                       2 unknown: gmid, theme
      After Reject     0 tracking
                       3 unknown: gmid, consent, theme
      After Accept     1 tracking: _ga_ABC123
                       3 unknown: gmid, consent, theme

      Compared with your cookies.json
      3 undeclared (found, not in the file)
        gmid (cookie on 127.0.0.1): before a choice, after Reject, after Accept, set by http://127.0.0.1:8765/declared.html
        theme (localStorage): before a choice, after Reject, after Accept, set by http://127.0.0.1:8765/declared.html
        _ga_ABC123 (cookie on 127.0.0.1): after Accept, set by http://127.0.0.1:8765/declared.html
      0 early (declared non-essential, there without a yes)
      1 unseen (declared, not found in this scan; not an error)
        _ga (cookie)

    How the grade works: https://github.com/Dvinge/kiks/blob/main/docs/grading.md

    Card: undeclared.png

To fix this, run your AI agent with the kiks skill, or add the undeclared items to
test/fixtures/banner-good.cookies.json by hand. What undeclared and early mean.
```

## Good to know

- It scans one page and does not log in. To check more pages, add a step for each, with its own `card` file name.
- In a public repo, GitHub [turns off scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
  after 60 days without activity in the repo. You can turn them on again under the Actions tab.
- On your own runner you need Node.js 20 or newer. GitHub's Ubuntu runners have it.
