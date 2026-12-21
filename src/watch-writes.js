// Runs inside the scanned page, before its own scripts.
/* global window, Document, CookieStore */

/**
 * One write, as the page reports it.
 * @typedef {object} Write
 * @property {'cookie' | 'local' | 'session'} kind
 * @property {string} origin
 * @property {string} text   The cookie line, or the storage key.
 * @property {string} stack
 */

/**
 * Wrap the cookie and storage setters to report each write. The original always runs, and nothing here may throw into
 * the page. Playwright sends this function's source to the browser, so it can't use anything outside itself.
 */
export function watchWrites() {
  const PageError = Error;

  /** @param {() => Pick<Write, 'kind' | 'text'>} describe */
  const note = (describe) => {
    try {
      const limit = PageError.stackTraceLimit;
      PageError.stackTraceLimit = 50; // the page may have set it to 0
      const stack = String(new PageError().stack);
      PageError.stackTraceLimit = limit;
      // @ts-expect-error added by context.exposeBinding
      window.__kiksWrite({ ...describe(), origin: window.origin, stack }).catch(() => {});
    } catch {
      // the page matters more than the record
    }
  };

  try {
    const cookie = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'));
    Object.defineProperty(Document.prototype, 'cookie', {
      ...cookie,
      set(line) {
        cookie.set?.call(this, line);
        note(() => ({ kind: 'cookie', text: String(line) }));
      },
    });

    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (...args) {
      setItem.apply(this, args);
      note(() => ({ kind: this === window.sessionStorage ? 'session' : 'local', text: String(args[0]) }));
    };

    // only there on https and localhost
    if (typeof CookieStore !== 'undefined') {
      const { set } = CookieStore.prototype;
      CookieStore.prototype.set = function (/** @type {any[]} */ ...args) {
        note(() => {
          const { name, domain } = typeof args[0] === 'object' ? args[0] : { name: args[0], domain: null };
          return { kind: 'cookie', text: `${name}=; domain=${domain ?? ''}` };
        });
        return set.apply(this, /** @type {any} */ (args));
      };
    }
  } catch {
    // a page without these APIs is scanned without setBy
  }
}
