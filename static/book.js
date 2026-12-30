const filters = document.querySelector("#filters");
if (filters) {
  const download = document.querySelector(".download");
  const status = document.querySelector("#pdf-status");
  const downloadMessages = {
    en: { busy: "Preparing your cookbook…", error: "Couldn’t create the PDF. Please reload and try again." },
    de: { busy: "Kochbuch wird erstellt…", error: "PDF konnte nicht erstellt werden. Bitte lade die Seite neu und versuche es erneut." },
    es: { busy: "Preparando tu recetario…", error: "No se pudo crear el PDF. Recarga la página e inténtalo de nuevo." },
    fr: { busy: "Préparation du livre de recettes…", error: "Impossible de créer le PDF. Rechargez la page et réessayez." }
  };
  let downloadState;
  function updateDownloadStatus() {
    status.textContent = downloadMessages[document.documentElement.lang][downloadState] || "";
  }
  document.addEventListener("translated", updateDownloadStatus);
  download.hidden = false;
  download.addEventListener("click", async () => {
    download.disabled = true;
    downloadState = "busy";
    updateDownloadStatus();
    try {
      const { saveCookbook } = await import("/cookbook.js");
      await saveCookbook();
      downloadState = null;
    } catch (error) {
      console.error(error);
      downloadState = "error";
    } finally {
      updateDownloadStatus();
      download.disabled = false;
    }
  });
  filters.hidden = false;
  const form = filters;
  form.addEventListener("submit", event => event.preventDefault());
  function normalize(text) {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
      .replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function restoreFilters() {
    const params = new URLSearchParams(location.search);
    form.elements.query.value = params.get("query") || "";
    for (const input of form.querySelectorAll("input[type=checkbox]")) {
      input.checked = input.name === "course"
        ? params.getAll(input.name).includes(input.value)
        : params.get(input.name) === input.value;
    }
    if (form.querySelector(":checked")) form.querySelector("details").open = true;
    filterRecipes();
  }

  function filterRecipes(updateURL = false) {
    const selected = new FormData(form);
    if (updateURL) {
      const url = new URL(location.href);
      for (const key of ["query", "course", "diet", "minutes"]) url.searchParams.delete(key);
      for (const [key, value] of selected) {
        if (value.trim()) url.searchParams.append(key, value);
      }
      history.replaceState(history.state, "", url);
    }
    const courses = selected.getAll("course");
    const diet = selected.get("diet");
    const limit = Number(selected.get("minutes"));
    const query = normalize(form.querySelector("input[type=search]").value);
    const terms = query.split(/\s+/);
    document.querySelector("#favorites").hidden = Boolean(query || courses.length || diet || limit);
    let count = 0;
    for (const group of document.querySelectorAll(".group")) {
      const courseOK = !courses.length || courses.includes(group.dataset.course);
      const before = count;
      for (const link of group.querySelectorAll("a")) {
        const tags = link.dataset.tags.split(" ");
        const dietOK = !diet || tags.includes(diet) ||
          (diet === "vegetarian" && tags.includes("vegan"));
        const minutes = Number(link.dataset.minutes);
        const text = normalize(link.dataset.search + " " + link.dataset.tags + " " + link.textContent);
        link.hidden = !(terms.every(term => text.includes(term)) && courseOK && dietOK && (!limit || (minutes && minutes <= limit)));
        if (!link.hidden) count++;
      }
      group.hidden = before === count;
    }
    const [none, one, many] = {
      en: ["No matches", "result", "results"],
      de: ["Keine Treffer", "Treffer", "Treffer"],
      es: ["Sin resultados", "resultado", "resultados"],
      fr: ["Aucun résultat", "résultat", "résultats"]
    }[document.documentElement.lang];
    document.querySelector("#count").textContent = count ? count + " " + (count === 1 ? one : many) : none;
  }
  form.addEventListener("input", ({ target }) => {
    // Courses can be combined. Each time or diet tag replaces the previous one.
    if (target.type === "checkbox" && target.name !== "course" && target.checked) {
      for (const input of form.elements[target.name]) input.checked = input === target;
    }
    filterRecipes(true);
  });
  form.addEventListener("reset", () => requestAnimationFrame(() => filterRecipes(true)));
  restoreFilters();
  window.addEventListener("pageshow", restoreFilters);
  window.addEventListener("popstate", restoreFilters);
  document.addEventListener("translated", () => filterRecipes());
}

// Scale quantities, leaving temperatures, descriptions and size hints alone.
function scaled(text, factor) {
  if (factor === 1) return text;
  const quantity = /^(?:Zest of |Approximately |\(Optional\) )?\d+(?:\.\d+)?(?:(?:[-–]| to )\d+(?:\.\d+)?)?/;
  return text.split(" or ").map(part => part.replace(quantity, match =>
    match.replace(/\d+(?:\.\d+)?/g, value => Number(value) * factor)
  )).join(" or ");
}

const scale = document.querySelector("#scale");
if (scale) {
  scale.hidden = false;
  const amounts = [];
  const yieldLabel = document.querySelector("#yield");
  if (yieldLabel) amounts.push(yieldLabel);
  for (const item of document.querySelectorAll("#ingredients li")) {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    const amount = document.createElement("span");
    amount.textContent = item.textContent;
    amounts.push(amount);
    label.append(check, amount);
    item.replaceChildren(label);
  }
  const originals = amounts.map(el => el.textContent);
  const select = scale.querySelector("select");
  function resizeBatch() {
    document.querySelector("#batch-note").hidden = select.value === "1";
    amounts.forEach((el, i) => el.firstChild.data = scaled(originals[i], Number(select.value)));
  }
  resizeBatch();
  select.addEventListener("change", resizeBatch);
  document.addEventListener("restore-batch", resizeBatch);
  window.addEventListener("pageshow", event => {
    if (!event.persisted && document.documentElement.lang === "en") resizeBatch();
  });
}
