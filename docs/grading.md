# How kiks grades a site

`kiks scan` opens the page three times, each in a fresh browser with nothing stored:

1. **Before**: load the page and click nothing.
2. **Reject**: click the banner's Reject button (only if one is on the banner's first layer).
3. **Accept**: click the banner's Accept button (only if one is there).

After the click kiks waits until the site has saved the choice: no request open for two seconds, at most ten seconds in
all. Then it reloads the page and [checks that the banner is gone](#when-the-choice-was-not-saved).

After each visit kiks records every cookie, every localStorage and sessionStorage key, and every request to another
site. Each of these is an **item**. The grade comes only from those facts, and you can check it by hand with your
browser's developer tools.

The rule kiks holds itself to: **a wrong low grade on a clean site is worse than a missed one.** When kiks is not sure
an item tracks, it does not count it against you.

## Which items count as tracking

An item counts as **tracking** only when it is on kiks's list of well-known trackers ([src/trackers.js](../src/trackers.js)).
Each entry names the provider and a category (analytics or advertising). Examples:

| Item | Provider |
| --- | --- |
| cookies `_ga`, `_ga_*`, `_gid`, `_gat*` | Google Analytics |
| requests to `google-analytics.com`, `analytics.google.com` | Google Analytics |
| cookies `_gcl_*`, `__gads`, `__gpi`; `IDE` and `test_cookie` on `doubleclick.net` | Google Ads |
| requests to `doubleclick.net`, `googleadservices.com`, to `/gampad/ads` and `/ccm/collect` on `googlesyndication.com`, and to `/ccm/collect`, `/pagead/1p-conversion/` and `/pagead/1p-user-list/` on `google.com` | Google Ads |
| cookies `_fbp`, `_fbc`; requests to `facebook.com/tr`, and to `fbevents.js` and `/signals/` on `connect.facebook.net` | Meta |
| cookies `_pk_id`, `_pk_ses`, `_pk_cvar`, `_pk_ref`, also with a suffix (`_pk_id.1.608e`) | Matomo |
| cookies `nmstat`, `siteimproveses`; requests to `siteimproveanalytics.com`, `siteimproveanalytics.io` | Siteimprove |
| cookies and storage keys `_hj*`; requests to `hotjar.com`, `hotjar.io` | Hotjar |
| cookies `_clck`, `_clsk`; requests to `clarity.ms` | Microsoft Clarity |
| cookies `_uetsid`, `_uetvid`; requests to `bat.bing.com` | Microsoft Advertising |
| requests to `px.ads.linkedin.com`, `linkedin.com/px` | LinkedIn |
| cookie `_ttp`; requests to `analytics.tiktok.com` | TikTok |
| cookies `AMCV_*@AdobeOrg`, `s_ecid`; `demdex` on `demdex.net`; requests to `demdex.net` | Adobe |
| cookie `uid` on `adform.net`; requests to `track.adform.net`, `adx.adform.net`, `cm.adform.net/cookie`, `c1.adform.net/serving/cookie/match` | Adform |

Hosts include their subdomains (`region1.google-analytics.com` matches `google-analytics.com`). Cookie names also match
storage keys of the same name.

One exception: the storage key `_gcl_ls` is unknown while it holds only the load status of Google's tag (no fields but
`schema`, `version` and `gtg_load_status`). That says whether a script loaded, and has no visitor or click ID. With any
other field, or a value kiks cannot read, it counts as tracking.

Loading Google Tag Manager (`googletagmanager.com`) is not tracking by itself. If the tags it loads set `_ga` or call
`google-analytics.com`, those items count.

Loading Google's ad library (Google Publisher Tag) is not tracking by itself either: `gpt.js` and the other files under
`/tag/js/` and `/pagead/managed/` on `securepubads.g.doubleclick.net`. Every other request to `doubleclick.net`
counts, such as one for an ad (`/gampad/ads`), and so do cookies such as `__gads`. The library can also ask for ads on
`pagead2.googlesyndication.com`. There only `/gampad/ads` and the Google Ads measurement ping (`/ccm/collect`) count,
because the host also serves the library's own files.

On `www.google.com` only the Google Ads pings count: the same measurement ping (`/ccm/collect`),
`/pagead/1p-conversion/` and `/pagead/1p-user-list/`. Nothing else there does, because reCAPTCHA, maps, search and
sign-in use the same host.

Meta's SDK for Facebook login (`sdk.js` on `connect.facebook.net`) is not tracking either. Only the Meta Pixel counts.

Cookieless analytics such as Plausible, hosted or on your own domain, is not on the list and never lowers the grade.

Every other item is **unknown**: kiks lists it in the report so you can see it, and it never lowers the grade.
A site's own session or language cookie is unknown, not tracking.

An unknown cookie or storage key does change one sentence. When there is no banner, kiks says "none needed" only if the
page stored nothing before a choice. If it stored something kiks does not know, the first line says how many items
there are, so you can check that they are necessary. The grade stays A.

A `cookies.json` never changes the grade. With `--declared`, kiks reports what is undeclared or set too early next to
the grade, but a site gets the same grade with and without the file. Declaring a known tracker as `essential` does not
help either: the list above wins, and the report says the two disagree.
[How the comparison works](cookies-json.md#compare-it-with-your-site).

## The grades

The first rule that matches, from F up, gives the grade. "Sets" means a tracking cookie or a tracking storage key.
"Calls" means a request to a tracking host. "After Reject" only counts when the Reject visit was made.

| Grade | Rule |
| --- | --- |
| **F** | Sets tracking before you click anything, and still sets it after Reject. Or sets tracking and there is no banner. |
| **D** | Sets tracking before you click anything, or after Reject. |
| **C** | Sets nothing, but calls a tracker before you click anything or after Reject. |
| **B** | Nothing tracking before a choice, but the banner has Accept and no Reject on its first layer. |
| **A** | Nothing tracking before a choice, and nothing after Reject. |

**A, no banner needed**: no banner, no cookies, no storage keys and no tracking requests before a choice. Such a site has
nothing to ask about. Requests to unknown other sites do not change this.

**A, no banner but unknown items stored**: nothing on the tracker list, but at least one cookie or storage key kiks does
not know. Whether these need a banner depends on what they are for, which kiks cannot see.

What happens after Accept never lowers the grade. It is in the report so you can see what a "yes" turns on.

### When a consent tool loaded but no buttons were found

kiks knows the script hosts of common consent platforms (Cookiebot, OneTrust, CookieYes, Didomi, Usercentrics,
Cookie Information; see `CONSENT_PLATFORMS` in [src/trackers.js](../src/trackers.js)). If one of them loaded, kiks
waits longer for the banner and records the platform in the result (`banner.platform`). If it still finds no Accept
or Reject button, the first line says `a consent tool loaded (Cookiebot), but kiks could not find its buttons`. It
never says "none needed" then, and the "no banner" part of the F rule does not apply: a banner kiks could not read is
not a missing banner.

### When a cookie notice is there but its buttons were not found

A site can also have a banner of its own with button texts kiks does not know. If kiks finds no Accept or Reject button,
it looks for something that seems to be a cookie notice: a bar that stays in view, a dialog, or an element whose id or
class contains `cookie` or `consent`. It must be visible, mention cookies and hold a button. Then the first line says
`a cookie notice seems to be there, but kiks could not find its buttons`, `banner.notice` is `true` in `--json`, and the
grade follows the same rule as for a consent tool: never "none needed", and no F for a missing banner.

A link to a cookie policy or a lone "Cookie settings" button is not a notice. This is a guess from how the page looks, so
check the page yourself when you see this line.

### When the page did not load fully

If a connection breaks while the page loads (you switch Wi-Fi or VPN, or a server drops the connection), the consent
banner or a tracker may be missing, and the grade would be wrong. kiks then makes that visit again in a fresh browser, at
most three tries in all. If requests are still lost on the third try, there is no grade: kiks exits with `2` and names
the error and the request:

```
kiks: could not scan https://example.com: the page did not load fully in 3 tries, so there is no grade (net::ERR_NETWORK_CHANGED: https://example.com/consent.js)
```

These failed requests are normal and change nothing: ones the page or browser cancelled or blocked (`ERR_ABORTED`,
`ERR_BLOCKED_BY_*`), and ones to a host that does not exist or refuses the connection (`ERR_NAME_NOT_RESOLVED`,
`ERR_CONNECTION_REFUSED`), such as an old script tag. If your network blocks trackers by DNS, kiks can't tell that from
a dead host, so scan from a network without such a filter.

### When the site answered with an error

An error page says nothing about the site's cookies, so it gets no grade and no card. If the page a visit ends on answered
with status 400 or higher, kiks exits with `2` and names the status:

```
kiks: could not scan https://example.com: the site answered 403, so there is no grade (it may block automated browsers)
```

This goes for all three visits, and for the reload after a click. Some sites answer 403 while they check the browser, and
then load the real page by themselves. kiks waits up to ten seconds for that and grades the real page. A block page that
answers 200 looks like any other page to kiks, so check the site yourself if a result surprises you.

The page can also load while the site refuses its own scripts, which bot protection does. Then the banner or a tracker may
be missing. If a script on the same site answers 403 or 429, kiks makes that visit again in a fresh browser, at most three
tries in all, as it does [when the page did not load fully](#when-the-page-did-not-load-fully). If a script is still
refused on the third try, there is no grade and no card: kiks exits with `2` and names the status and the script:

```
kiks: could not scan https://example.com: the page did not load fully in 3 tries, so there is no grade (the site answered 403: https://example.com/app.js)
```

These change nothing: a script that is missing (404), a refused image or data request, and a refused script on another
site. Some file hosts answer 403 for a file that does not exist. If the script in the message is a dead one, remove its
tag and scan again.

### When Reject is not found

If the banner has no Reject button on its first layer, kiks does not make the Reject visit. The report says
"not tested" and never claims that rejecting works. Such a site can still get a D or F from the before visit.

### When the choice was not saved

After the click and the reload, kiks looks for the same button again. If it is back, the site did not save the choice,
and what is on the page says nothing about a visitor who chose. The same goes for a button kiks found but could not
click. The report then says `after Reject: not tested, the choice was not saved` (or `after Accept: ...`), the run is
`null` in `--json`, and the grade comes from the other visits.

## Example report lines

The lines state what was measured, nothing more.

| Grade | Example lines |
| --- | --- |
| A | `banner found with Accept and Reject`<br>`before you click anything: no tracking cookies, storage or requests`<br>`after Reject: no tracking cookies, storage or requests`<br>`after Accept: sets 2 tracking cookies, sends requests to Google Analytics` |
| A | `no banner found, and none needed` |
| A | `no banner found; 3 stored items kiks does not know (check that they are necessary)`<br>`before you click anything: no tracking cookies, storage or requests` |
| A | `a consent tool loaded (Cookiebot), but kiks could not find its buttons`<br>`before you click anything: no tracking cookies, storage or requests` |
| A | `a cookie notice seems to be there, but kiks could not find its buttons`<br>`before you click anything: no tracking cookies, storage or requests` |
| B | `banner found with Accept, but no Reject on the first layer`<br>`after Reject: not tested, no Reject button was clicked` |
| C | `before you click anything: sends requests to Google Analytics` |
| D | `before you click anything: sets 2 tracking cookies, sends requests to Google Analytics`<br>`after Reject: no tracking cookies, storage or requests` |
| F | `no banner found`<br>`before you click anything: sets 2 tracking cookies, sends requests to Google Analytics` |

Unknown items get one line, for example `3 other items not on the known tracker list (listed, not graded)`.

## Details

- Requests are counted once per host per visit, so a page that pings the same tracker 40 times shows one provider.
- `IDE` and `test_cookie` only count on `doubleclick.net`, `demdex` on `demdex.net` and `uid` on `adform.net`; the names
  alone are too common.

## Missing a tracker, or a false match?

Open an issue with the cookie name or host and where it comes from. A wrong match is a bug; please report it.

## Further reading

kiks reports facts and is not legal advice. For what the rules say, read the
[Danish Data Protection Agency on cookies](https://www.datatilsynet.dk/regler-og-vejledning/cookies-og-lignende-teknologier)
and the [EDPB cookie banner taskforce report](https://www.edpb.europa.eu/our-work-tools/our-documents/other/report-work-undertaken-cookie-banner-taskforce_en).
