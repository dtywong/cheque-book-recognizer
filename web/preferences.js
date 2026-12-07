// Only display preferences are saved. Restricted browser sessions can run in memory.
const Preferences = (() => {
  function read(key) {
    try { return localStorage.getItem("chequescan." + key); }
    catch { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem("chequescan." + key, value); }
    catch { /* Storage may be disabled when opening a local file. */ }
  }
  const media = matchMedia("(prefers-color-scheme: dark)");
  const savedTheme = read("theme");
  let theme = ["light", "dark"].includes(savedTheme) ? savedTheme : "system";
  const savedLanguage = read("language");
  const locale = navigator.language;
  const language = ["en", "zh-Hans", "zh-Hant"].includes(savedLanguage) ? savedLanguage :
    !/^zh/i.test(locale) ? "en" : /Hant|TW|MO|HK/i.test(locale) ? "zh-Hant" : "zh-Hans";

  function applyTheme() {
    document.documentElement.dataset.scheme = theme === "system"
      ? (media.matches ? "dark" : "light") : theme;
  }

  function setTheme(value) {
    theme = value;
    save("theme", value);
    applyTheme();
  }

  applyTheme();
  media.addEventListener("change", applyTheme);
  return { language, theme, setTheme, save };
})();
