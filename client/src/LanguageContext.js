import { createContext, useContext } from "react";

export const LanguageContext = createContext(null);

// const { lang, setLang, t, num, date } = useLang();
export const useLang = () => {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLang must be used inside <LanguageProvider>");
  return value;
};
