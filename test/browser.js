// The browser the banner tests run in: Chromium, or the one named in KIKS_BROWSER.
import { chromium, firefox, webkit } from 'playwright';

const name = process.env.KIKS_BROWSER || 'chromium';
const found = [chromium, firefox, webkit].find((type) => type.name() === name);
if (!found) throw new Error(`KIKS_BROWSER is "${name}"; use chromium, firefox or webkit`);
export const browserType = found;
