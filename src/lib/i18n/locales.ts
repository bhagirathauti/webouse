/**
 * Single source of truth for English + all 22 Eighth Schedule official languages of India.
 * Pure, Edge-safe module (no Node.js or database imports).
 */

export const LOCALES = [
  "en",
  "as",
  "bn",
  "brx",
  "doi",
  "gu",
  "hi",
  "kn",
  "ks",
  "kok",
  "mai",
  "ml",
  "mni",
  "mr",
  "ne",
  "or",
  "pa",
  "sa",
  "sat",
  "sd",
  "ta",
  "te",
  "ur",
] as const;

export type Locale = (typeof LOCALES)[number];

export const INDIAN_SCHEDULED_LOCALES = LOCALES.filter((l) => l !== "en") as Exclude<
  Locale,
  "en"
>[];

export interface LocaleMeta {
  code: Locale;
  name: string;
  nativeName: string;
  indicTrans2Code: string;
  intlTag: string;
  dir: "ltr" | "rtl";
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: {
    code: "en",
    name: "English",
    nativeName: "English",
    indicTrans2Code: "eng_Latn",
    intlTag: "en-IN",
    dir: "ltr",
  },
  as: {
    code: "as",
    name: "Assamese",
    nativeName: "অসমীয়া",
    indicTrans2Code: "asm_Beng",
    intlTag: "as-IN",
    dir: "ltr",
  },
  bn: {
    code: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    indicTrans2Code: "ben_Beng",
    intlTag: "bn-IN",
    dir: "ltr",
  },
  brx: {
    code: "brx",
    name: "Bodo",
    nativeName: "बड़ो",
    indicTrans2Code: "brx_Deva",
    intlTag: "brx-IN",
    dir: "ltr",
  },
  doi: {
    code: "doi",
    name: "Dogri",
    nativeName: "डोगरी",
    indicTrans2Code: "doi_Deva",
    intlTag: "doi-IN",
    dir: "ltr",
  },
  gu: {
    code: "gu",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    indicTrans2Code: "guj_Gujr",
    intlTag: "gu-IN",
    dir: "ltr",
  },
  hi: {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    indicTrans2Code: "hin_Deva",
    intlTag: "hi-IN",
    dir: "ltr",
  },
  kn: {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    indicTrans2Code: "kan_Knda",
    intlTag: "kn-IN",
    dir: "ltr",
  },
  ks: {
    code: "ks",
    name: "Kashmiri",
    nativeName: "کٲشُر",
    indicTrans2Code: "kas_Arab",
    intlTag: "ks-Arab-IN",
    dir: "rtl",
  },
  kok: {
    code: "kok",
    name: "Konkani",
    nativeName: "कोंकणी",
    indicTrans2Code: "gom_Deva",
    intlTag: "kok-IN",
    dir: "ltr",
  },
  mai: {
    code: "mai",
    name: "Maithili",
    nativeName: "मैथिली",
    indicTrans2Code: "mai_Deva",
    intlTag: "mai-IN",
    dir: "ltr",
  },
  ml: {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    indicTrans2Code: "mal_Mlym",
    intlTag: "ml-IN",
    dir: "ltr",
  },
  mni: {
    code: "mni",
    name: "Manipuri",
    nativeName: "ꯃꯩꯇꯩꯂꯣꯟ",
    indicTrans2Code: "mni_Mtei",
    intlTag: "mni-IN",
    dir: "ltr",
  },
  mr: {
    code: "mr",
    name: "Marathi",
    nativeName: "मराठी",
    indicTrans2Code: "mar_Deva",
    intlTag: "mr-IN",
    dir: "ltr",
  },
  ne: {
    code: "ne",
    name: "Nepali",
    nativeName: "नेपाली",
    indicTrans2Code: "npi_Deva",
    intlTag: "ne-IN",
    dir: "ltr",
  },
  or: {
    code: "or",
    name: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    indicTrans2Code: "ory_Orya",
    intlTag: "or-IN",
    dir: "ltr",
  },
  pa: {
    code: "pa",
    name: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    indicTrans2Code: "pan_Guru",
    intlTag: "pa-IN",
    dir: "ltr",
  },
  sa: {
    code: "sa",
    name: "Sanskrit",
    nativeName: "संस्कृतम्",
    indicTrans2Code: "san_Deva",
    intlTag: "sa-IN",
    dir: "ltr",
  },
  sat: {
    code: "sat",
    name: "Santali",
    nativeName: "ᱥᱟᱱᱛᱟᱲᱤ",
    indicTrans2Code: "sat_Olck",
    intlTag: "sat-IN",
    dir: "ltr",
  },
  sd: {
    code: "sd",
    name: "Sindhi",
    nativeName: "سنڌي",
    indicTrans2Code: "snd_Arab",
    intlTag: "sd-Arab-IN",
    dir: "rtl",
  },
  ta: {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    indicTrans2Code: "tam_Taml",
    intlTag: "ta-IN",
    dir: "ltr",
  },
  te: {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    indicTrans2Code: "tel_Telu",
    intlTag: "te-IN",
    dir: "ltr",
  },
  ur: {
    code: "ur",
    name: "Urdu",
    nativeName: "اردو",
    indicTrans2Code: "urd_Arab",
    intlTag: "ur-IN",
    dir: "rtl",
  },
};

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return Boolean(value && (LOCALES as readonly string[]).includes(value));
}

export function getLocaleMeta(locale: Locale): LocaleMeta {
  return LOCALE_META[locale] ?? LOCALE_META.en;
}

export function getLocaleDir(locale: Locale): "ltr" | "rtl" {
  return getLocaleMeta(locale).dir;
}

export function getIndicTrans2Code(locale: Locale): string {
  return getLocaleMeta(locale).indicTrans2Code;
}
