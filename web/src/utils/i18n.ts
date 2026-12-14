import { useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'hi' | 'pa';

const LANG_KEY = 'ap_app_language';

const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  en: {
    tabParty: 'Party',
    tabDiscover: 'Discover',
    tabMessage: 'Message',
    tabMy: 'My',
    meHeader: 'Me • Profile Hub',
    settingsTitle: 'App Settings & Privacy',
    languageLabel: 'App Language',
    clearCacheBtn: 'Clear App Cache',
    deleteAccountBtn: 'Request / Delete Account',
    vipKendra: 'VIP Kendra (VIP 1–10)',
    wallet: 'Wallet',
    store: 'Store',
    signOut: 'Sign Out',
  },
  hi: {
    tabParty: 'पार्टी',
    tabDiscover: 'डिस्कवर',
    tabMessage: 'मैसेज',
    tabMy: 'प्रोफ़ाइल',
    meHeader: 'मेरा प्रोफ़ाइल हब',
    settingsTitle: 'ऐप सेटिंग्स और प्राइवेसी',
    languageLabel: 'ऐप की भाषा',
    clearCacheBtn: 'ऐप कैश साफ़ करें',
    deleteAccountBtn: 'अकाउंट हमेशा के लिए हटाएं',
    vipKendra: 'VIP केंद्र (VIP 1–10)',
    wallet: 'वॉलेट',
    store: 'स्टोर',
    signOut: 'लॉग आउट',
  },
  pa: {
    tabParty: 'ਪਾਰਟੀ',
    tabDiscover: 'ਡਿਸਕਵਰ',
    tabMessage: 'ਸੁਨੇਹੇ',
    tabMy: 'ਪ੍ਰੋਫਾਈਲ',
    meHeader: 'ਮੇਰਾ ਪ੍ਰੋਫਾਈਲ ਹੱਬ',
    settingsTitle: 'ਐਪ ਸੈਟਿੰਗਾਂ ਅਤੇ ਪ੍ਰਾਈਵੇਸੀ',
    languageLabel: 'ਐਪ ਦੀ ਭਾਸ਼ਾ',
    clearCacheBtn: 'ਐਪ ਕੈਸ਼ ਸਾਫ਼ ਕਰੋ',
    deleteAccountBtn: 'ਖਾਤਾ ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾਓ',
    vipKendra: 'VIP ਕੇਂਦਰ (VIP 1–10)',
    wallet: 'ਵਾਲਿਟ',
    store: 'ਸਟੋਰ',
    signOut: 'ਸਾਈਨ ਆਉਟ',
  },
};

export function getAppLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'hi' || saved === 'pa' || saved === 'en') return saved;
  } catch {
    // Ignore storage error in SSR
  }
  return 'en';
}

export function setAppLanguage(lang: AppLanguage) {
  try {
    localStorage.setItem(LANG_KEY, lang);
    window.dispatchEvent(new CustomEvent('auraparty_lang_change', { detail: lang }));
  } catch {
    // Ignore storage error
  }
}

export function useAppLanguage(): AppLanguage {
  const [lang, setLang] = useState<AppLanguage>(() => getAppLanguage());
  useEffect(() => {
    const handler = () => setLang(getAppLanguage());
    window.addEventListener('auraparty_lang_change', handler);
    return () => window.removeEventListener('auraparty_lang_change', handler);
  }, []);
  return lang;
}

export function tr(key: string, lang: AppLanguage = getAppLanguage()): string {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}

export function clearAppCacheSafe(): { clearedKeys: number; freedBytes: number } {
  let clearedKeys = 0;
  let freedBytes = 0;
  const preservePrefixes = ['ap_token', 'auraparty_token', 'ap_account_vault', 'ap_server_url', LANG_KEY];
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) keys.push(k);
    }
    for (const k of keys) {
      if (preservePrefixes.some((p) => k.startsWith(p))) continue;
      const v = localStorage.getItem(k) || '';
      freedBytes += (k.length + v.length) * 2;
      localStorage.removeItem(k);
      clearedKeys += 1;
    }
    sessionStorage.clear();
  } catch {
    // Ignore storage restrictions
  }
  return { clearedKeys, freedBytes };
}
