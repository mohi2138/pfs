import { useLang } from "./LanguageContext.js";
import "./LangSwitch.css";

// Small বাংলা | English toggle, shown at the top of every page
export default function LangSwitch({ className = "" }) {
  const { lang, setLang } = useLang();
  return (
    <div className={`lang-switch ${className}`.trim()} role="group" aria-label="Language">
      <button type="button" className={lang === "bn" ? "active" : ""} aria-pressed={lang === "bn"} onClick={() => setLang("bn")}>
        বাংলা
      </button>
      <button type="button" className={lang === "en" ? "active" : ""} aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        English
      </button>
    </div>
  );
}
