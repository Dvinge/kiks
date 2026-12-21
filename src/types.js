// Shapes shared by the scanner, the grader and the report. Types only, no runtime code.

/**
 * A cookie as the browser stored it.
 * @typedef {object} Cookie
 * @property {string} name
 * @property {string} domain  As the browser reports it, e.g. ".example.com".
 * @property {boolean} [thirdParty]  Set by the scanner: the cookie belongs to another site than the page.
 * @property {string | null} [expires]  Set by the scanner: ISO 8601 expiry, null for a session cookie.
 */

/**
 * A key in localStorage or sessionStorage.
 * @typedef {object} StorageItem
 * @property {string} key
 * @property {'local' | 'session'} area
 */

/**
 * A request the page made to another site (first-party requests are left out by the scanner).
 * @typedef {object} Request
 * @property {string} url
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
 */

/**
 * One scan of one URL: three visits in fresh browser profiles.
 * `reject` and `accept` are null when that button was not found, so the visit could not be made.
 * @typedef {object} ScanResult
 * @property {string} url
 * @property {string} scannedAt  ISO 8601 time of the scan.
 * @property {Banner} banner
 * @property {{ before: Run, reject: Run | null, accept: Run | null }} runs
 */

export {};
