import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import LanguageProvider from "./LanguageProvider.jsx";
import LangSwitch from "./LangSwitch.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LanguageProvider>
      <BrowserRouter>
        <LangSwitch className="lang-switch-float" />
        <App />
      </BrowserRouter>
    </LanguageProvider>
  </React.StrictMode>,
);
