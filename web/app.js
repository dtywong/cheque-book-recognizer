"use strict";

const byId = id => document.getElementById(id);
const language = byId("language");
const theme = byId("theme");
const samples = { digits: "CB-Digits.txt", letters: "CB-Letters.txt", lines: "CB-Power Corrupts.txt" };
let current = null;
let problem = null;
let request = 0;
let previousButton = byId("browse");

function t(key, values = {}) {
  return messages[language.value][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

// Draw the sample previews from the same type shapes that the reader uses.
function preview(key) {
  const shapes = { digits: ["123"], letters: ["ABC"], lines: ["POWER", "CORRUPTS"] };
  const paths = [];
  let width = 0;
  shapes[key].forEach((word, line) => {
    let x = 0;
    for (const letter of word) {
      const rows = ChequeData.templates[letter].split("\n").slice(2);
      rows.forEach((row, y) => {
        for (const run of row.matchAll(/\*+/g)) {
          paths.push("M" + (x + run.index) + " " + (line * 48 + y) + "h" + run[0].length + "v1H" + (x + run.index) + "Z");
        }
      });
      x += rows[0].length;
    }
    width = Math.max(width, x);
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 " + width + " " + shapes[key].length * 48);
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", paths.join(""));
  svg.append(path);
  return svg;
}

function addSamples() {
  for (const [key, name] of Object.entries(samples)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sample";
    button.innerHTML = '<span class="preview"></span><span><span></span><small></small></span>' +
      '<svg class="icon" aria-hidden="true"><use href="#arrow"/></svg>';
    const graphic = button.firstElementChild;
    graphic.classList.add(key);
    graphic.append(preview(key));
    button.querySelector("span > span").dataset.t = key;
    button.querySelector("small").dataset.t = key + "Hint";
    button.addEventListener("click", () => {
      previousButton = button;
      request++;
      analyze(name, ChequeData.samples[key]);
    });
    byId("samples").append(button);
  }
}

function translate() {
  document.documentElement.lang = language.value;
  document.title = t("title") + " · ChequeScan";
  for (const element of document.querySelectorAll("[data-t]")) {
    element.textContent = t(element.dataset.t);
  }
  byId("feedback").textContent = "";
  byId("status").textContent = "";
  if (problem) byId("error").textContent = t(problem.code, problem);
  if (current) renderResult();
}

function showError(code, row) {
  problem = { code, row };
  byId("status").textContent = "";
  byId("error").textContent = t(code, problem);
}

async function openFiles(files) {
  const id = ++request;
  problem = null;
  byId("error").textContent = "";
  if (files.length !== 1) return showError("single");
  const file = files[0];
  if (!/\.txt$/i.test(file.name)) return showError("type");
  if (file.size > 2 * 1024 * 1024) return showError("size");
  byId("status").textContent = t("working");
  previousButton = byId("browse");
  try {
    const bytes = await file.arrayBuffer();
    if (id !== request) return;
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    analyze(file.name, text);
  } catch (error) {
    if (id === request) showError(error instanceof TypeError ? "encoding" : "readError");
  }
}

function analyze(name, text) {
  try {
    current = { name, ...Recognizer.analyze(text) };
  } catch (error) {
    showError(error.code || "readError", error.row);
    return;
  }
  problem = null;
  byId("error").textContent = "";
  byId("chooser").hidden = true;
  byId("result").hidden = false;
  renderResult();
  byId("result-heading").focus();
  byId("status").textContent = current.text ? t("done", { count: current.characters.length }) : t("blank");
}

function renderResult() {
  const { name, text } = current;
  byId("filename").textContent = name;
  byId("reading").textContent = text || t("blank");
  byId("reading").lang = text ? "en" : language.value;
  byId("reading").classList.toggle("blank", !text);
  byId("actions").hidden = byId("matches").hidden = !text;
  byId("review").hidden = !text.includes("?");
  byId("review").textContent = t("review");
  if (byId("matches").open) renderMatches();
}

// Build long explanations only when the user opens the disclosure.
function renderMatches() {
  const items = document.createDocumentFragment();
  for (const character of current.characters) {
    const item = document.createElement("li");
    const symbol = document.createElement("strong");
    symbol.textContent = character.label;
    item.append(symbol);
    for (const key of ["position", "scores", "lead"]) {
      const cell = document.createElement("span");
      cell.textContent = t(key, character);
      if (key === "lead") {
        const reason = document.createElement("span");
        reason.textContent = t(character.reason);
        if (character.label === "?") reason.className = "flag";
        cell.prepend(reason, document.createElement("br"));
      }
      item.append(cell);
    }
    items.append(item);
  }
  byId("list").replaceChildren(items);
}

function reset() {
  request++;
  current = null;
  byId("result").hidden = true;
  byId("matches").open = false;
  for (const id of ["reading", "filename", "feedback", "status", "list"]) byId(id).replaceChildren();
  byId("chooser").hidden = false;
  previousButton.focus();
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText() {
  const result = current;
  try {
    await navigator.clipboard.writeText(result.text);
    if (result === current) byId("feedback").textContent = t("copied");
  } catch {
    if (result !== current) return;
    const selection = window.getSelection();
    selection.selectAllChildren(byId("reading"));
    byId("feedback").textContent = t("copyError");
  }
}

language.value = Preferences.language;
theme.value = Preferences.theme;
byId("theme-symbol").setAttribute("href", "#" + theme.value);
language.addEventListener("change", () => {
  Preferences.save("language", language.value);
  translate();
});
theme.addEventListener("change", () => {
  Preferences.setTheme(theme.value);
  byId("theme-symbol").setAttribute("href", "#" + theme.value);
});
byId("browse").addEventListener("click", () => byId("file").click());
byId("file").addEventListener("change", event => {
  if (event.target.files.length) openFiles(event.target.files);
  event.target.value = "";
});

const drop = byId("drop");
drop.addEventListener("dragover", event => {
  event.preventDefault();
  drop.classList.add("over");
});
drop.addEventListener("dragleave", event => {
  if (!drop.contains(event.relatedTarget)) drop.classList.remove("over");
});
drop.addEventListener("drop", event => {
  event.preventDefault();
  drop.classList.remove("over");
  openFiles(event.dataTransfer.files);
});
byId("matches").addEventListener("toggle", event => {
  if (event.target.open && current) renderMatches();
});
byId("again").addEventListener("click", reset);
byId("copy-result").addEventListener("click", copyText);
byId("save").addEventListener("click", () => download("recognized.txt", current.text));
byId("example").addEventListener("click", () => download(samples.digits, ChequeData.samples.digits));
addSamples();
translate();
