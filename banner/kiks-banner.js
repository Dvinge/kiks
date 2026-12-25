// The kiks cookie banner: the visitor's choice (consent) and the <kiks-banner> element, in one file with no
// dependencies. Copy it to your site as it is. How to use it: https://github.com/Dvinge/kiks/blob/main/docs/banner.md

/** @typedef {Record<string, boolean>} Categories  For example { analytics: true, marketing: false }. */

const KEY = 'kiks-consent';
const EVENT = 'kiks:consent-changed';

/** The consent version the page asks for: <kiks-banner version="2">. */
const version = () => Number(document.querySelector('kiks-banner')?.getAttribute('version')) || 1;

/**
 * The visitor's choice per category, or null when there is none, or only one for an older version.
 * @returns {Categories | null}
 */
export function getConsent() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '');
    return (saved.v >= version() && saved.categories) || null;
  } catch {
    return null; // nothing saved, not ours, or storage is blocked
  }
}

/**
 * Whether the visitor said yes to a category. Always true for "essential".
 * @param {string} category
 */
export const hasConsent = (category) => category === 'essential' || getConsent()?.[category] === true;

/**
 * Save a choice, as the banner's buttons do.
 * @param {Categories} categories
 */
export function setConsent(categories) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: version(), categories, at: new Date().toISOString() }));
  } catch {
    // Storage is blocked: hasConsent() stays false, and the next page asks again.
  }
  changed(categories);
}

/** Forget the choice. The banner asks again. */
export function reset() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so there is nothing to forget.
  }
  changed(null);
}

/** @param {Categories | null} detail */
function changed(detail) {
  markPage();
  document.dispatchEvent(new CustomEvent(EVENT, { detail }));
}

/** Keep the attribute that the <head> snippet sets in step with the choice. */
const markPage = () => document.documentElement.toggleAttribute('data-kiks-consent', !!getConsent());

// TEXT, el, Base, langOf and readDeclared are shared with kiks-cookies.js. They are not meant for your own scripts.

export const TEXT = {
  en: {
    label: 'Cookies',
    ask: (/** @type {string} */ list) => `We would like to use cookies for ${list}. Is that okay?`,
    reject: 'Reject all',
    accept: 'Accept all',
    choose: 'Choose',
    save: 'Save',
    categories: { preferences: 'preferences', analytics: 'statistics', replay: 'session recording', marketing: 'marketing' },
  },
  da: {
    label: 'Cookies',
    ask: (/** @type {string} */ list) => `Vi vil gerne bruge cookies til ${list}. Er det i orden?`,
    reject: 'Afvis alle',
    accept: 'Accepter alle',
    choose: 'Vælg',
    save: 'Gem',
    categories: { preferences: 'præferencer', analytics: 'statistik', replay: 'optagelse af besøg', marketing: 'marketing' },
  },
};

const CSS = `
:host {
  --bg: var(--kiks-bg, #17181c);
  --fg: var(--kiks-fg, #f4f2ec);
  --accent: var(--kiks-accent, #f4f2ec);
  --radius: var(--kiks-radius, 6px);
  position: fixed;
  inset: auto 0 0;
  z-index: 2147483000;
  max-height: 80vh;
  overflow: auto;
  box-shadow: inset 0 1px color-mix(in srgb, var(--fg) 25%, var(--bg));
  background: var(--bg);
  color: var(--fg);
  font: 16px/1.5 var(--kiks-font, system-ui, sans-serif);
}
section {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 32px;
  max-width: 1120px;
  margin: auto;
  padding: 16px 20px max(16px, env(safe-area-inset-bottom));
}
p { flex: 1 1 320px; margin: 0; text-wrap: pretty; }
fieldset { flex: 1 1 100%; display: grid; gap: 4px; margin: 0; padding: 0; border: 0; }
[hidden] { display: none; }
label { display: flex; gap: 12px; padding: 8px 0; cursor: pointer; }
input { flex: none; width: 20px; height: 20px; margin: 2px 0; accent-color: var(--accent); }
b { display: block; font-weight: 600; }
b::first-letter { text-transform: uppercase; }
small { font-size: 14px; overflow-wrap: anywhere; }
div { display: flex; flex-wrap: wrap; gap: 8px; }
button {
  min-width: 128px;
  min-height: 44px;
  padding: 8px 16px;
  border: 1px solid var(--accent);
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--bg);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
button.quiet { min-width: 0; border-color: transparent; background: none; color: var(--fg); text-decoration: underline; text-underline-offset: 3px; }
:focus-visible { outline: 3px solid var(--fg); outline-offset: 2px; }
section:focus-visible { outline-offset: -3px; }
@media (max-width: 480px) {
  div { flex: 1 1 100%; }
  button { flex: 1 1 40%; min-width: 0; padding: 8px; }
  button:nth-child(n + 3) { flex-basis: 100%; }
}
@media (prefers-reduced-motion: no-preference) {
  section { animation: appear 0.2s ease-out; }
  @keyframes appear { from { opacity: 0; } }
}
@media print { :host { display: none; } }
`;

/**
 * Make an element. Texts from cookies.json go in as text, never as HTML.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, unknown>} props
 * @param {(Node | string)[]} children
 */
export const el = (tag, props, ...children) => {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
};

// Outside a browser (server rendering) there is no HTMLElement; importing the file must still work there.
export const Base = globalThis.HTMLElement ?? /** @type {typeof HTMLElement} */ (class {});

/** The language to use for an element: its own `lang`, or that of the page. @param {Element} node @returns {'da' | 'en'} */
export const langOf = (node) => (/** @type {HTMLElement | null} */ (node.closest('[lang]'))?.lang.startsWith('da') ? 'da' : 'en');

/** Fetch a cookies.json. @param {string} src */
export async function readDeclared(src) {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** `<kiks-banner src="/cookies.json" lang="da" version="1">` */
export class KiksBanner extends Base {
  #root = this.attachShadow({ mode: 'open' });
  /** @type {HTMLElement | null} */
  #opener = null;
  // The bar covers the end of the page, so give the page that much extra room, and scroll focused elements clear of it.
  #resize = new ResizeObserver(() => this.#makeRoom(this.offsetHeight));

  constructor() {
    super();
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    this.#root.adoptedStyleSheets = [sheet];
  }

  connectedCallback() {
    document.addEventListener(EVENT, this.#onChange);
    this.#resize.observe(this);
    markPage();
    if (!getConsent()) this.#show();
  }

  disconnectedCallback() {
    document.removeEventListener(EVENT, this.#onChange);
    this.#resize.disconnect();
    this.#makeRoom(0);
  }

  /** Show the banner again, for a "Cookie settings" link. */
  async open() {
    const from = document.activeElement;
    await this.#show(true);
    const bar = this.#root.querySelector('section');
    if (!bar) return;
    this.#opener = /** @type {HTMLElement | null} */ (from);
    bar.focus();
  }

  #onChange = (/** @type {Event} */ event) => {
    if (!(/** @type {CustomEvent} */ (event).detail)) return void this.#show();
    const hadFocus = document.activeElement === this;
    this.#root.replaceChildren();
    if (hadFocus) this.#opener?.focus();
    this.#opener = null;
  };

  /** @param {number} height */
  #makeRoom(height) {
    const { style } = document.documentElement;
    style.scrollPaddingBottom = style.paddingBottom = height ? `${height}px` : '';
  }

  async #show(again = false) {
    const src = this.getAttribute('src') ?? '';
    try {
      const declared = await readDeclared(src);
      if (declared.version > version()) {
        console.warn(`kiks-banner: ${src} has version ${declared.version}, but the banner asks for version ${version()}`);
      }
      // The visitor or the page may have chosen while the list loaded.
      if (again || !getConsent()) this.#draw(declared.items);
    } catch (error) {
      // Without the list there is nothing to ask about, and without a yes hasConsent() stays false.
      console.error(`kiks-banner: could not read "${src}"`, error);
    }
  }

  /** @param {{ name: string, category: string }[]} items */
  #draw(items) {
    const lang = langOf(this);
    const text = TEXT[lang];
    const names = Object.entries(text.categories)
      .map(([id, title]) => ({ id, title, items: items.filter((item) => item.category === id).map((item) => item.name) }))
      .filter((category) => category.items.length);
    if (!names.length) return; // only essential items: no banner needed

    const now = getConsent();
    const boxes = names.map(({ id }) => el('input', { type: 'checkbox', name: id, checked: now?.[id] === true }));
    const choose = (/** @type {(box: HTMLInputElement) => boolean} */ yes) => () =>
      setConsent(Object.fromEntries(boxes.map((box) => [box.name, yes(box)])));

    const list = el(
      'fieldset',
      { hidden: true, ariaLabel: text.choose },
      ...names.map(({ title, items }, i) => el('label', {}, boxes[i], el('span', {}, el('b', {}, title), el('small', {}, items.join(', '))))),
    );
    const save = el('button', { type: 'button', hidden: true, onclick: choose((box) => box.checked) }, text.save);
    const more = el('button', { type: 'button', className: 'quiet' }, text.choose);
    more.onclick = () => {
      list.hidden = save.hidden = false;
      more.hidden = true;
      boxes[0].focus();
    };
    this.#root.replaceChildren(
      el(
        'section',
        { role: 'region', ariaLabel: text.label, lang, tabIndex: -1 },
        el('p', {}, text.ask(new Intl.ListFormat(lang).format(names.map(({ title }) => title)))),
        list,
        el(
          'div',
          {},
          // Rejecting must be as easy as accepting: the same button, and Reject comes first.
          el('button', { type: 'button', onclick: choose(() => false) }, text.reject),
          el('button', { type: 'button', onclick: choose(() => true) }, text.accept),
          save,
          more,
        ),
      ),
    );
  }
}

if (globalThis.customElements && !customElements.get('kiks-banner')) customElements.define('kiks-banner', KiksBanner);
