import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import fr from './fr.json';

export type Lang = 'fr' | 'en';

/** French by default; English when the device prefers it. */
export function deviceLang(): Lang {
  return getLocales()[0]?.languageCode === 'en' ? 'en' : 'fr';
}

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: deviceLang(),
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
});

export default i18n;
