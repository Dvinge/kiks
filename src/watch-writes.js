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
  const { getItem, setItem, removeItem } = Storage.prototype;

  // While a page is closing, calls out of it are lost. Its writes wait in sessionStorage for the next page in the tab,
  // which reports and removes them before its own scripts run.
  const LEFT = '__kiksLeft';
  let leaving = false;
  /** @returns {Write[]} */
  const left = () => JSON.parse(getItem.call(window.sessionStorage, LEFT) ?? '[]');
  /** @param {Write} write */
  const report = (write) => {
    // @ts-expect-error added by context.exposeBinding
    window.__kiksWrite(write).catch(() => {});
  };

  /** @param {() => Pick<Write, 'kind' | 'text'>} describe */
  const note = (describe) => {
    try {
      const limit = PageError.stackTraceLimit;
      PageError.stackTraceLimit = 50; // the page may have set it to 0
      const stack = String(new PageError().stack);
      PageError.stackTraceLimit = limit;
      const write = { ...describe(), origin: window.origin, stack };
      if (leaving) setItem.call(window.sessionStorage, LEFT, JSON.stringify([...left(), write]));
      else report(write);
    } catch {
      // the page matters more than the record
    }
  };

  // Only the tab's own page: a frame that closes has no next page to remove the note.
  if (window === window.top) {
    try {
      window.addEventListener('pagehide', () => (leaving = true), true);
      left().forEach(report);
      removeItem.call(window.sessionStorage, LEFT);
    } catch {
      // storage can be blocked
    }
  }

  try {
    const cookie = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'));
    Object.defineProperty(Document.prototype, 'cookie', {
      ...cookie,
      set(line) {
        cookie.set?.call(this, line);
        note(() => ({ kind: 'cookie', text: String(line) }));
      },
    });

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
