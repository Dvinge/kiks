import { describe, expect, it } from 'vitest';
import { ACCEPT_TEXT, REJECT_TEXT } from '../src/banner.js';

describe('banner button text', () => {
  const accept = ['Acceptér', 'Acceptér alle', 'Acceptér', 'Accepter alle cookies', 'Jeg acceptérer', 'Tillad alle'];
  accept.push('Ja tak', 'Accept all', 'Allow all', 'OK');
  const reject = ['Afvis', 'Afvis alle', 'Kun nødvendige', 'Nej tak', 'Reject all', 'Deny'];
  const neither = ['Luk', 'Fortsæt', 'Tilpas', 'Indstillinger', 'Tillad udvalgte', 'Nej'];

  it.each(accept)('accept: %s', (t) => expect(ACCEPT_TEXT.test(t)).toBe(true));
  it.each(reject)('reject: %s', (t) => expect(REJECT_TEXT.test(t)).toBe(true));
  it.each(neither)('neither: %s', (t) => {
    expect(ACCEPT_TEXT.test(t)).toBe(false);
    expect(REJECT_TEXT.test(t)).toBe(false);
  });
});
