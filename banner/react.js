'use client';
// The visitor's choice as a React hook. Copy it next to kiks-banner.js; importing it also registers <kiks-banner>.
// How to use it: https://github.com/Dvinge/kiks/blob/main/docs/banner.md#react

import { useEffect, useState, useSyncExternalStore } from 'react';
import { hasConsent } from './kiks-banner.js';

/** @param {() => void} onChange */
function subscribe(onChange) {
  document.addEventListener('kiks:consent-changed', onChange);
  return () => document.removeEventListener('kiks:consent-changed', onChange);
}

/**
 * Whether the visitor said yes to a category, kept up to date. Always false on the server and in the first render.
 * @param {string} category
 * @returns {boolean}
 */
export function useConsent(category) {
  const allowed = useSyncExternalStore(subscribe, () => hasConsent(category), () => false);
  // Before <kiks-banner version="2"> is on the page, a yes to version 1 would still count. So wait for the first mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && allowed;
}
