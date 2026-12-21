// Checks a cookies.json declaration. Pure: no I/O. Kept in step with schema/cookies.schema.json by a test.

export const KINDS = ['cookie', 'localStorage', 'sessionStorage'];
export const CATEGORIES = ['essential', 'preferences', 'analytics', 'replay', 'marketing'];
export const ITEM_FIELDS = ['name', 'kind', 'category', 'provider', 'lifetime', 'purpose'];
export const TOP_FIELDS = ['$schema', 'version', 'items'];
/** Language codes for purpose texts: "en", "da", "pt-BR". */
export const LANG = /^[a-z]{2}(-[A-Z]{2})?$/;
/** An exact name, or a prefix with one * at the end. */
export const NAME = /^[^*]+\*?$/;

/**
 * @typedef {object} DeclaredItem
 * @property {string} name  Exact name, or a prefix ending in "*".
 * @property {'cookie' | 'localStorage' | 'sessionStorage'} kind
 * @property {'essential' | 'preferences' | 'analytics' | 'replay' | 'marketing'} category
 * @property {string} provider
 * @property {string} lifetime
 * @property {{ en: string, [lang: string]: string }} purpose
 */

/**
 * @typedef {object} Declaration
 * @property {number} version  Consent version: raise it to ask visitors again.
 * @property {DeclaredItem[]} items
 */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * Check a parsed cookies.json. Returns one readable line per problem ("items[2].category: ..."), empty when valid.
 * @param {unknown} obj
 * @returns {string[]}
 */
export function validate(obj) {
  if (!isObject(obj)) return ['top level: must be an object with "version" and "items"'];
  /** @type {string[]} */
  const problems = [];
  for (const key of Object.keys(obj)) {
    if (!TOP_FIELDS.includes(key)) problems.push(`${key}: unknown field (allowed: ${TOP_FIELDS.join(', ')})`);
  }
  if (!Number.isInteger(obj.version) || /** @type {number} */ (obj.version) < 1) {
    problems.push('version: must be a whole number of 1 or more');
  }
  if (!Array.isArray(obj.items)) {
    problems.push('items: must be a list');
    return problems;
  }
  /** @type {Set<string>} */
  const seen = new Set();
  obj.items.forEach((item, i) => {
    const at = `items[${i}]`;
    if (!isObject(item)) {
      problems.push(`${at}: must be an object`);
      return;
    }
    for (const key of Object.keys(item)) {
      if (!ITEM_FIELDS.includes(key)) problems.push(`${at}.${key}: unknown field (allowed: ${ITEM_FIELDS.join(', ')})`);
    }
    const { name, kind, category, provider, lifetime, purpose } = item;
    if (!isText(name)) problems.push(`${at}.name: missing`);
    else if (!NAME.test(/** @type {string} */ (name))) {
      problems.push(`${at}.name: "${name}" may only have one * and only at the end`);
    }
    if (kind === undefined) problems.push(`${at}.kind: missing (one of ${KINDS.join(', ')})`);
    else if (!KINDS.includes(/** @type {string} */ (kind))) {
      problems.push(`${at}.kind: "${kind}" is not one of ${KINDS.join(', ')}`);
    }
    if (category === undefined) problems.push(`${at}.category: missing (one of ${CATEGORIES.join(', ')})`);
    else if (!CATEGORIES.includes(/** @type {string} */ (category))) {
      problems.push(`${at}.category: "${category}" is not one of ${CATEGORIES.join(', ')}`);
    }
    if (!isText(provider)) problems.push(`${at}.provider: missing`);
    if (!isText(lifetime)) problems.push(`${at}.lifetime: missing (e.g. "1 year", "session")`);
    if (!isObject(purpose)) {
      problems.push(`${at}.purpose: missing (an object like { "en": "..." })`);
    } else {
      if (!('en' in purpose)) problems.push(`${at}.purpose.en: missing (English is required)`);
      for (const [lang, text] of Object.entries(purpose)) {
        if (!LANG.test(lang)) problems.push(`${at}.purpose.${lang}: not a language code like "en" or "da"`);
        else if (!isText(text)) problems.push(`${at}.purpose.${lang}: must be a non-empty text`);
      }
    }
    if (isText(name) && typeof kind === 'string') {
      const id = `${kind}\n${name}`;
      if (seen.has(id)) problems.push(`${at}.name: "${name}" (${kind}) is declared twice`);
      seen.add(id);
    }
  });
  return problems;
}
