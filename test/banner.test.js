import { describe, expect, it } from 'vitest';
import { ACCEPT_TEXT, REJECT_TEXT } from '../src/banner.js';

describe('banner button text', () => {
  const accept = ['Acceptér', 'Acceptér alle', 'Acceptér', 'Accepter alle cookies', 'Jeg acceptérer', 'Tillad alle'];
  accept.push('Ja tak', 'Accept all', 'Allow all', 'OK');
  accept.push('Ja til cookies', 'Ja tak til cookies', 'Ja til alle cookies', 'Yes to cookies');
  const reject = ['Afvis', 'Afvis alle', 'Kun nødvendige', 'Nej tak', 'Reject all', 'Deny'];
  reject.push('Nej til cookies', 'Nej tak til cookies', 'No to cookies');
  reject.push('Brug kun nødvendige', 'Brug kun nødvendige cookies');
  const neither = ['Luk', 'Fortsæt', 'Tilpas', 'Indstillinger', 'Tillad udvalgte', 'Nej', 'Ja', 'Læs mere om cookies'];

  it.each(accept)('accept: %s', (t) => expect(ACCEPT_TEXT.test(t)).toBe(true));
  it.each(reject)('reject: %s', (t) => expect(REJECT_TEXT.test(t)).toBe(true));
  it.each(neither)('neither: %s', (t) => {
    expect(ACCEPT_TEXT.test(t)).toBe(false);
    expect(REJECT_TEXT.test(t)).toBe(false);
  });
});
