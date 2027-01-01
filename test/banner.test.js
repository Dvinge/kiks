import { describe, expect, it } from 'vitest';
import { ACCEPT_TEXT, findBanner, REJECT_TEXT } from '../src/banner.js';

describe('banner button text', () => {
  const accept = ['Acceptér', 'Acceptér alle', 'Acceptér', 'Accepter alle cookies', 'Jeg acceptérer', 'Tillad alle'];
  accept.push('Ja tak', 'Accept all', 'Allow all', 'OK');
  accept.push('Ja til cookies', 'Ja tak til cookies', 'Ja til alle cookies', 'Yes to cookies');
  accept.push('OK til alle', 'OK til alle cookies');
  const reject = ['Afvis', 'Afvis alle', 'Kun nødvendige', 'Nej tak', 'Reject all', 'Deny'];
  reject.push('Nej til cookies', 'Nej tak til cookies', 'No to cookies');
  reject.push('Brug kun nødvendige', 'Brug kun nødvendige cookies');
  reject.push('Kun påkrævede', 'Kun påkrævede cookies');
  reject.push('OK til nødvendige', 'OK til nødvendige cookies');
  const neither = ['Accepter valgte', 'OK til valgte', 'Luk', 'Fortsæt', 'Tilpas', 'Indstillinger', 'Tillad udvalgte', 'Nej', 'Ja', 'Læs mere om cookies'];

  it.each(accept)('accept: %s', (t) => expect(ACCEPT_TEXT.test(t)).toBe(true));
  it.each(reject)('reject: %s', (t) => expect(REJECT_TEXT.test(t)).toBe(true));
  it.each(accept)('not reject: %s', (t) => expect(REJECT_TEXT.test(t)).toBe(false));
  it.each(reject)('not accept: %s', (t) => expect(ACCEPT_TEXT.test(t)).toBe(false));
  it.each(neither)('neither: %s', (t) => {
    expect(ACCEPT_TEXT.test(t)).toBe(false);
    expect(REJECT_TEXT.test(t)).toBe(false);
  });
});

it('finds both buttons when the banner is drawn between the look for Accept and the look for Reject', async () => {
  let looks = 0;
  const locator = { or: () => locator, filter: () => locator, first: () => locator, count: async () => (looks++ ? 1 : 0) };
  const frame = { locator: () => locator, getByRole: () => locator };
  const page = /** @type {import('playwright').Page} */ (/** @type {unknown} */ ({ frames: () => [frame] }));
  expect(await findBanner(page)).toEqual({ accept: locator, reject: locator });
});
