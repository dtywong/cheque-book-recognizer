// Run with Node.js after changing the original templates or the three examples.
// Packaging these as a classic script lets the page work directly from disk.
const fs = require("node:fs");
const path = require("node:path");

function pack(folder, name) {
  const file = path.join(__dirname, "..", "datafiles", folder, name + ".txt");
  const text = fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
  // Only the two numeric header lines contain digits. Each picture run is
  // stored as a count followed by its character, retaining trailing spaces.
  if (!/^\d+\n\d+\n[ *\n]+$/.test(text)) throw new Error("Invalid grid in " + file);
  return text.replace(/ +|\*+/g, run => run.length + run[0]);
}

const templates = {};
for (const label of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  templates[label] = pack("charset", "Char_" + label);
}
const samples = {
  digits: pack("testdata", "CB-Digits"),
  letters: pack("testdata", "CB-Letters"),
  lines: pack("testdata", "CB-Power Corrupts")
};

const source = [
  "// Generated from datafiles by web/build-data.cjs. Regenerate after editing the source grids.",
  "const ChequeData = (() => {",
  "  const data = " + JSON.stringify({ templates, samples }, null, 2).replace(/\n/g, "\n  ") + ";",
  "  for (const group of [data.templates, data.samples]) {",
  "    for (const key of Object.keys(group)) {",
  "      group[key] = group[key].replace(/(\\d+)([ *])/g, (_, n, cell) => cell.repeat(Number(n)));",
  "    }",
  "  }",
  "  return data;",
  "})();",
  'if (typeof module !== "undefined") module.exports = ChequeData;',
  ""
].join("\n");

fs.writeFileSync(path.join(__dirname, "data.js"), source);
