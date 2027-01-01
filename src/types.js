// Shapes shared by the scanner, the grader and the report. Types only, no runtime code.

/**
 * Who set an item. `script`: the script URLs on the call stack, nearest first, at most 3 (empty when the code has no
 * URL). `http`: the URL of the response with the `Set-Cookie` header. URLs have no query string or fragment.
 * @typedef {object} SetBy
 * @property {'script' | 'http'} via
 * @property {string[]} urls
 */

/**
 * What a value looks like. The value itself is never recorded.
 * @typedef {object} ValueShape
 * @property {number} length  In characters.
 * @property {'digits' | 'uuid' | 'json-like' | 'other'} kind
 */

/**
 * A cookie as the browser stored it.
 * @typedef {object} Cookie
 * @property {string} name
 * @property {string} domain  As the browser reports it, e.g. ".example.com".
 * @property {boolean} [thirdParty]  Set by the scanner: the cookie belongs to another site than the page.
 * @property {string | null} [expires]  Set by the scanner: ISO 8601 expiry, null for a session cookie.
 * @property {boolean} [httpOnly]
 * @property {boolean} [secure]
 * @property {'Strict' | 'Lax' | 'None'} [sameSite]
 * @property {SetBy | null} [setBy]  Set by the scanner: null when the write was not seen.
 * @property {ValueShape} [valueShape]
 */

/**
 * A key in localStorage or sessionStorage.
 * @typedef {object} StorageItem
 * @property {string} key
 * @property {'local' | 'session'} area
 * @property {SetBy | null} [setBy]  Set by the scanner: null when the write was not seen.
 * @property {ValueShape} [valueShape]
 * @property {true} [loadStatusOnly]  Set by the scanner: a tracker's key that holds no ID, so it does not count as tracking.
 */

/**
 * A request the page made to another site (first-party requests are left out by the scanner).
 * @typedef {object} Request
 * @property {string} url  Without query string and fragment.
 */

/**
 * What one visit left behind.
 * @typedef {object} Run
 * @property {Cookie[]} cookies
 * @property {StorageItem[]} storage
 * @property {Request[]} requests
 */

/**
 * The consent banner as the scanner found it. `accept` and `reject` mean a button on the first layer.
 * @typedef {object} Banner
 * @property {boolean} found
 * @property {boolean} accept
 * @property {boolean} reject
 * @property {string | null} [platform]  The consent platform whose script loaded (e.g. "Cookiebot"), null if none seen.
 * @property {boolean} [notice]  No buttons were found, but something that looks like a cookie notice is on the page.
 */

/**
 * One scan of one URL: three visits in fresh browser profiles.
 * `reject` and `accept` are null when that button was not found, could not be clicked, or did not save the choice.
 * @typedef {object} ScanResult
 * @property {string} url
 * @property {string} scannedAt  ISO 8601 time of the scan.
 * @property {Banner} banner
 * @property {{ before: Run, reject: Run | null, accept: Run | null }} runs
 */

export {};
