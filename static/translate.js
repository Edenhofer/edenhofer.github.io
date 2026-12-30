if (window.Translator?.availability && window.Translator.create) {
  const controls = document.querySelector("#translation");
  const select = controls.querySelector("select");
  const start = controls.querySelector("button");
  const status = controls.querySelector("small");
  const languages = [...select.options].map(option => option.value);
  const messages = {
    en: { label: "Page language", error: "Local translation unavailable. Showing English." },
    de: { label: "Seitensprache", busy: "Übersetzung auf diesem Gerät…", done: "Maschinell übersetzt", error: "Lokale Übersetzung nicht verfügbar. Die Seite bleibt auf Englisch." },
    es: { label: "Idioma de la página", busy: "Traduciendo en este dispositivo…", done: "Traducción automática", error: "Traducción local no disponible. Se muestra la página en inglés." },
    fr: { label: "Langue de la page", busy: "Traduction sur cet appareil…", done: "Traduction automatique", error: "Traduction locale indisponible. La page reste en anglais." }
  };
  const browserLanguage = navigator.languages.map(tag => tag.split("-")[0])
    .find(lang => languages.includes(lang)) || "en";
  function preferredLanguage() {
    try {
      const saved = sessionStorage.getItem("page-language");
      if (languages.includes(saved)) return saved;
    } catch { /* Storage is optional. */ }
    return browserLanguage;
  }

  // Keep the actual nodes so links, checkboxes and the batch selector stay intact.
  const english = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const skip = '[translate="no"], svg, script, style, pre, code, [role="status"]';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest(skip) || !/[a-z]/i.test(node.data)) continue;
    english.set(node, node.data);
  }
  const title = document.querySelector("title").firstChild;
  const suffix = " · Gordian Edenhofer";
  if (title.data.endsWith(suffix)) english.set(title, title.data);
  for (const el of document.body.querySelectorAll("[placeholder], [aria-label], [alt], [title]")) {
    if (el.closest(skip)) continue;
    for (const name of ["placeholder", "aria-label", "alt", "title"]) {
      const attr = el.getAttributeNode(name);
      if (attr?.value) english.set(attr, attr.value);
    }
  }

  let request = 0;
  let cache = new Map();
  let language;
  function restore() {
    for (const [node, text] of english) node.nodeValue = text;
    document.dispatchEvent(new Event("restore-batch"));
    document.documentElement.lang = "en";
    document.dispatchEvent(new Event("translated"));
  }

  async function show(target, automatic = false) {
    const id = ++request;
    const options = { sourceLanguage: "en", targetLanguage: target };
    start.hidden = true;
    controls.lang = target;
    select.setAttribute("aria-label", messages[target].label);
    status.textContent = "";
    select.value = target;
    restore();
    if (target === "en") return;
    if (language !== target) cache = new Map();
    language = target;
    const translations = cache;
    let translator;
    try {
      if (automatic) {
        const state = await Translator.availability(options);
        if (id !== request) return;
        if (state === "unavailable") {
          select.value = "en";
          return;
        }
        if (state !== "available") {
          select.value = "en";
          start.textContent = { de: "Auf Deutsch", es: "En español", fr: "En français" }[target];
          start.lang = target;
          start.onclick = () => choose(target);
          start.hidden = false;
          return;
        }
      }
      status.textContent = messages[target].busy;
      translator = await Translator.create(options);
      // Stage the whole result so failed or superseded requests never mix languages.
      const result = new Map();
      for (const node of english.keys()) {
        if (id !== request) return;
        const text = node === title ? node.data.slice(0, -suffix.length) : node.nodeValue.trim();
        if (!translations.has(text)) translations.set(text, await translator.translate(text));
        result.set(node, node.nodeValue.replace(text, () => translations.get(text)));
      }
      if (id !== request) return;
      for (const [node, text] of result) node.nodeValue = text;
      document.documentElement.lang = target;
      document.dispatchEvent(new Event("translated"));
      status.textContent = messages[target].done;
    } catch {
      if (id !== request) return;
      select.value = "en";
      status.textContent = messages[target].error;
    } finally {
      translator?.destroy();
    }
  }

  controls.hidden = false;
  function choose(target) {
    try { sessionStorage.setItem("page-language", target); } catch { /* Storage is optional. */ }
    show(target);
  }
  select.onchange = () => choose(select.value);
  document.querySelector("#scale select")?.addEventListener("change", () => {
    if (select.value !== "en") show(select.value);
  });
  show(preferredLanguage(), true);
  window.addEventListener("pageshow", event => {
    if (event.persisted) show(preferredLanguage(), true);
  });
}
