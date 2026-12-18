/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// English strings are the keys; Arabic translations live in i18n-ar.js.

import { AR } from './i18n-ar.js';

const LANG_KEY = 'rs_lang';
let current = localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en';

export const lang = () => current;

export function setLang(next) {
  current = next === 'ar' ? 'ar' : 'en';
  localStorage.setItem(LANG_KEY, current);
  applyDir();
}

export function applyDir() {
  document.documentElement.lang = current;
  document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
}

export function t(key, vars) {
  let s = (current === 'ar' && AR[key]) || key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
