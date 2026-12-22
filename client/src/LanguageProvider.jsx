import { useCallback, useEffect, useMemo, useState } from "react";
import { LanguageContext } from "./LanguageContext.js";
import { bnLabels, bnOptions } from "./bnLabels.js";
import { bnUi } from "./bnUi.js";

// The language people see first. Change "bn" to "en" to start in English instead.
export const DEFAULT_LANG = "bn";
const STORAGE_KEY = "lang";
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const readSavedLang = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "en" || saved === "bn" ? saved : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
};

export default function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readSavedLang);

  const setLang = useCallback((next) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode: the choice just lasts for this visit */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo(() => {
    const toBnDigits = (text) => String(text).replace(/[0-9]/g, (digit) => BN_DIGITS[digit]);
    // Numbers (counts, kg, dates) get Bangla digits in Bangla mode. Codes and free text are never touched.
    const num = (value) => (lang === "bn" ? toBnDigits(value) : String(value));
    const translate = (text) => {
      if (lang !== "bn" || typeof text !== "string") return text;
      if (has(bnUi, text)) return bnUi[text];
      if (has(bnLabels, text)) return bnLabels[text];
      if (has(bnOptions, text)) return bnOptions[text];
      return text;
    };
    // t("Plot {n}", { n: 3 }) -> "প্লট ৩". Numeric values get Bangla digits; strings are used as given.
    const t = (text, vars) => {
      let out = translate(text);
      if (vars && typeof out === "string") {
        out = out.replace(/\{(\w+)\}/g, (match, name) =>
          has(vars, name) ? (typeof vars[name] === "number" ? num(vars[name]) : String(vars[name])) : match,
        );
      }
      return out;
    };
    // "2026-12-18" -> "18/12/2026" (Bangla digits in Bangla mode)
    const date = (iso) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
      return match ? num(`${match[3]}/${match[2]}/${match[1]}`) : String(iso || "");
    };
    return { lang, setLang, t, num, date };
  }, [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
