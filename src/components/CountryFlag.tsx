import { useInsertionEffect } from 'react';
import { flags } from '../map/world';

const loaded = new Set<string>();
let sheet: CSSStyleSheet;

function loadFlag(key: string) {
  if (loaded.has(key) || !Object.hasOwn(flags, key)) return;
  sheet ??= document.head.appendChild(document.createElement('style')).sheet!;
  const image = 'data:image/svg+xml,' + encodeURIComponent(flags[key]);
  sheet.insertRule(`.fi-${key.toLowerCase()}{background-image:url("${image}")}`);
  loaded.add(key);
}

export function CountryFlag({ code, label }: { code: string; label?: string }) {
  const id = code.toUpperCase();
  useInsertionEffect(() => loadFlag(id), [id]);
  return <span className={'fi fi-' + id.toLowerCase()} role={label ? 'img' : undefined} aria-label={label}/>;
}
