import en from './locales/en.json';
import ru from './locales/ru.json';
import { formatTime } from '../game/stats';

export type Language = 'en' | 'ru';
const names: Record<Language, Record<string, string>> = { en, ru };

export function countryName(id: string, lang: Language, fallback?: string) {
  return names[lang][id] ?? names.en[id] ?? fallback ?? id;
}

export function duration(ms: number | null, lang: Language) {
  const value = formatTime(ms);
  return lang === 'ru' ? value.replace('.', ',').replace('ms', 'мс').replace('s', 'с') : value;
}
