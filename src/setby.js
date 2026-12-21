// Records who set each cookie and storage key: the scripts on the call stack, or the response with Set-Cookie.
// Values pass through here to be parsed, but are never kept.
import { watchWrites } from './watch-writes.js';

/** @typedef {import('./types.js').SetBy} SetBy */
/** @typedef {import('./types.js').ValueShape} ValueShape */
/** @typedef {import('./watch-writes.js').Write} Write */

/** IP addresses and single labels like "localhost". Cookies there belong to exactly that host. */
export const BARE_HOST = /^[\d.]+$|^\[|^[^.]+$/;

const MAX_URLS = 3;

/**
 * A URL without its query string, fragment and credentials, which can carry ids.
 * @param {string} url
 */
export function stripUrl(url) {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
}

/**
 * Name and domain of a cookie from a `Set-Cookie` header or a `document.cookie` write, with the domain written the way
 * the browser reports it: ".example.com" with a Domain attribute, "example.com" without.
 * `removes` is true when the line deletes the cookie.
 * @param {string} line
 * @param {string} host  The host that set it.
 */
export function parseCookie(line, host) {
  const [pair, ...rest] = line.split(';');
  const eq = pair.indexOf('=');
  /** @type {Record<string, string>} */
  const attrs = {};
  for (const attr of rest) {
    const [key, ...value] = attr.split('=');
    attrs[key.trim().toLowerCase()] = value.join('=').trim();
  }
  const domain = (attrs.domain ?? '').replace(/^\./, '').toLowerCase();
  return {
    name: eq < 0 ? '' : pair.slice(0, eq).trim(), // "foo" without "=" is a cookie with a value and no name
    domain: !domain || (domain === host && BARE_HOST.test(host)) ? host : `.${domain}`,
    removes: attrs['max-age'] ? Number(attrs['max-age']) <= 0 : Date.parse(attrs.expires ?? '') <= Date.now(), // Max-Age wins
  };
}

/**
 * The script URLs in a V8 stack trace, nearest first.
 * @param {string} stack
 */
export function stackUrls(stack) {
  const urls = [...stack.matchAll(/(?<!blob:)https?:\/\/\S+?(?=:\d+:\d+)/g)].map((m) => m[0]);
  return [...new Set(urls.filter((u) => URL.canParse(u)).map(stripUrl))].slice(0, MAX_URLS);
}

/**
 * What a value looks like, without the value.
 * @param {string} value
 * @returns {ValueShape}
 */
export function valueShape(value) {
  const { length } = value;
  if (/^\d+$/.test(value)) return { length, kind: 'digits' };
  if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)) return { length, kind: 'uuid' };
  // cookies often hold JSON percent-encoded
  if (/^(?:[{[]|%7B|%5B)[^]*(?:[}\]]|%7D|%5D)$/i.test(value)) return { length, kind: 'json-like' };
  return { length, kind: 'other' };
}

/**
 * Start recording writes in a browser context. Call it before the first page opens. The last write wins; deletions
 * are ignored.
 * @param {import('playwright').BrowserContext} context
 */
export async function watchSetters(context) {
  /** @type {Map<string, SetBy>} */
  const setters = new Map();
  /** @type {Set<Promise<void>>} */
  const pending = new Set();

  /** @param {string} line @param {string} host @param {SetBy} setBy */
  const addCookie = (line, host, setBy) => {
    const { name, domain, removes } = parseCookie(line, host);
    if (!removes) setters.set(`cookie ${domain} ${name}`, setBy);
  };

  await context.exposeBinding('__kiksWrite', (_source, /** @type {Write} */ { kind, origin, text, stack }) => {
    /** @type {SetBy} */
    const setBy = { via: 'script', urls: stackUrls(stack) };
    if (kind === 'cookie') addCookie(text, new URL(origin).hostname, setBy);
    else setters.set(`${kind} ${origin} ${text}`, setBy);
  });
  await context.addInitScript(watchWrites);

  context.on('response', (res) => {
    const read = res
      .headersArray()
      .then((headers) => {
        for (const h of headers) {
          if (h.name.toLowerCase() !== 'set-cookie') continue;
          addCookie(h.value, new URL(res.url()).hostname, { via: 'http', urls: [stripUrl(res.url())] });
        }
      })
      .catch(() => {}) // the page or the context closed first
      .finally(() => pending.delete(read));
    pending.add(read);
  });

  return {
    /** Wait for response headers still being read, but never long: a response can hang. */
    flush: () => Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 2_000))]),
    /** @param {string} name @param {string} domain  As the browser reports it. */
    cookie: (name, domain) => setters.get(`cookie ${domain} ${name}`) ?? null,
    /** @param {'local' | 'session'} area @param {string} origin @param {string} key */
    storage: (area, origin, key) => setters.get(`${area} ${origin} ${key}`) ?? null,
  };
}
