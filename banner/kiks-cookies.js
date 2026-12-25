// The kiks cookie page: <kiks-cookies> lists what is in cookies.json, one table per category. Copy it to your site next
// to kiks-banner.js, which it shares its texts with. How to use it:
// https://github.com/Dvinge/kiks/blob/main/docs/banner.md#cookie-page
import { Base, TEXT, el, langOf, readDeclared } from './kiks-banner.js';

/** @typedef {{ name: string, kind: string, category: string, provider: string, lifetime: string, purpose: Record<string, string> }} Item */

const PAGE_TEXT = {
  en: {
    essential: 'strictly necessary',
    caption: 'Cookies and browser storage',
    columns: ['Name', 'Provider', 'Purpose', 'Lifetime', 'Type'],
    change: 'Change your choice',
  },
  da: {
    essential: 'strengt nødvendige',
    caption: 'Cookies og lagring i browseren',
    columns: ['Navn', 'Udbyder', 'Formål', 'Levetid', 'Type'],
    change: 'Skift dit valg',
  },
};

/** `<kiks-cookies src="/cookies.json" lang="da">` */
export class KiksCookies extends Base {
  async connectedCallback() {
    const src = this.getAttribute('src') ?? '';
    try {
      this.#draw((await readDeclared(src)).items);
    } catch (error) {
      console.error(`kiks-cookies: could not read "${src}"`, error);
    }
  }

  /** @param {Item[]} items */
  #draw(items) {
    const lang = langOf(this);
    const text = PAGE_TEXT[lang];
    const categories = Object.entries({ essential: text.essential, ...TEXT[lang].categories })
      .map(([id, title]) => ({ id, title, items: items.filter((item) => item.category === id) }))
      .filter((category) => category.items.length);

    const page = el('div', { lang }, ...categories.flatMap(({ title, items }) => [
      el('h2', {}, title[0].toUpperCase() + title.slice(1)),
      table(`${text.caption}: ${title}`, text.columns, items, lang),
    ]));

    const banner = /** @type {import('./kiks-banner.js').KiksBanner | null} */ (document.querySelector('kiks-banner'));
    // With only essential items the banner has nothing to ask, so a button would do nothing.
    if (banner && categories.some(({ id }) => id !== 'essential')) {
      page.append(el('button', { type: 'button', onclick: () => banner.open() }, text.change));
    }
    this.replaceChildren(page);
  }
}

/** @param {string} caption @param {string[]} columns @param {Item[]} items @param {'da' | 'en'} lang */
function table(caption, columns, items, lang) {
  const rows = items.map(({ name, provider, purpose, lifetime, kind }) =>
    el(
      'tr',
      {},
      el('th', { scope: 'row' }, name),
      el('td', {}, provider),
      el('td', { lang: purpose[lang] ? lang : 'en' }, purpose[lang] ?? purpose.en),
      el('td', {}, lifetime),
      el('td', {}, kind),
    ),
  );
  // On a narrow screen the table scrolls sideways in its own box, also by keyboard, and the page stays still.
  const box = el(
    'div',
    { role: 'region', ariaLabel: caption, tabIndex: 0 },
    el(
      'table',
      {},
      el('caption', {}, caption),
      el('thead', {}, el('tr', {}, ...columns.map((column) => el('th', { scope: 'col' }, column)))),
      el('tbody', {}, ...rows),
    ),
  );
  box.style.overflowX = 'auto';
  return box;
}

if (globalThis.customElements && !customElements.get('kiks-cookies')) customElements.define('kiks-cookies', KiksCookies);
