// Browser implementation of the matching rules in CBRecognizer.java.
const Recognizer = (() => {
  const data = typeof module === "undefined" ? ChequeData : require("./data.js");
  const width = 32;
  const height = 48;
  const maxErrors = 230;
  const minLead = 24;

  // Give the interface a stable error code to translate in the current language.
  function fail(code, row) {
    throw Object.assign(new Error(code), { code, row });
  }

  function readPicture(text) {
    if (text.length > 2 * 1024 * 1024) fail("complex");
    const rows = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/, 65540);
    if (rows.length === 65540) fail("complex");
    if (rows[rows.length - 1] === "") rows.pop();
    if (!rows.length) fail("empty");

    // Some line fragments have no header. Rounded images can have one extra
    // edge cell, and standard images can contain several extra blank rows.
    if (/^\d+$/.test(rows[0].trim())) {
      if (rows.length < 3 || !/^\d+$/.test(rows[1].trim())) fail("header");
      const w = Number(rows.shift());
      const h = Number(rows.shift());
      if (w < 1 || h < 1 || rows.length < h || rows[0].length < w || rows[0].length > w + 1) {
        fail("dimensions");
      }
      if (rows.length > h + 1 && rows.slice(h).some(row => row.includes("*"))) {
        fail("dimensions");
      }
    }
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].length || rows[i].length !== rows[0].length || /[^ *]/.test(rows[i])) {
        fail("row", i + 1);
      }
    }
    return rows;
  }

  // Crop each symbol individually so the tail of Q does not affect its neighbours.
  function normalize(rows) {
    let top = rows.length;
    let bottom = -1;
    let left = rows[0].length;
    let right = -1;
    rows.forEach((row, y) => {
      const first = row.indexOf("*");
      if (first < 0) return;
      top = Math.min(top, y);
      bottom = y;
      left = Math.min(left, first);
      right = Math.max(right, row.lastIndexOf("*"));
    });
    if (bottom < 0) fail("empty");
    const grid = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const sourceY = top + Math.floor((y + 0.5) * (bottom - top + 1) / height);
      for (let x = 0; x < width; x++) {
        const sourceX = left + Math.floor((x + 0.5) * (right - left + 1) / width);
        grid[y * width + x] = rows[sourceY][sourceX] === "*";
      }
    }
    return grid;
  }

  const templates = Object.entries(data.templates).map(([label, text]) => ({
    label, grid: normalize(readPicture(text))
  }));

  // Keep both scores so the reader can explain close decisions and rejected shapes.
  function identify(symbol) {
    const grid = normalize(symbol);
    let best, second;
    let errors = Infinity;
    let secondErrors = Infinity;
    for (const template of templates) {
      let difference = 0;
      for (let i = 0; i < grid.length; i++) {
        difference += grid[i] ^ template.grid[i];
      }
      if (difference < errors) {
        second = best;
        secondErrors = errors;
        best = template.label;
        errors = difference;
      } else if (difference < secondErrors) {
        second = template.label;
        secondErrors = difference;
      }
    }
    const lead = secondErrors - errors;
    let reason = "accepted";
    if (errors > maxErrors) reason = "weak";
    else if (lead < minLead) reason = "close";
    const label = reason === "accepted" ? best : "?";
    return { label, best, second, errors, secondErrors, lead, reason };
  }

  // Blank columns separate characters. A gap at least a third of the line
  // height starts a word. Position values are one-based and inclusive.
  function readLine(rows, line, characters) {
    const blank = x => rows.every(row => row[x] === " ");
    let result = "";
    let x = 0;
    while (x < rows[0].length) {
      const end = x;
      while (x < rows[0].length && blank(x)) x++;
      if (x === rows[0].length) break;
      if (characters.length >= 2048) fail("complex");
      if (result && (x - end) * 3 >= rows.length) result += " ";
      const start = x;
      while (x < rows[0].length && !blank(x)) x++;
      const match = identify(rows.map(row => row.slice(start, x)));
      characters.push({ ...match, line, left: start + 1, right: x });
      result += match.label;
    }
    return result;
  }

  // Find consecutive inked rows. A full line-height gap preserves an empty line.
  function analyze(text) {
    const rows = readPicture(text);
    const characters = [];
    const lines = [];
    let previousHeight = 0;
    let y = 0;
    while (y < rows.length) {
      const end = y;
      while (y < rows.length && !rows[y].includes("*")) y++;
      if (y === rows.length) break;
      if (previousHeight && y - end >= previousHeight) lines.push("");
      const top = y;
      while (y < rows.length && rows[y].includes("*")) y++;
      lines.push(readLine(rows.slice(top, y), lines.length + 1, characters));
      previousHeight = y - top;
    }
    return { text: lines.join("\n"), characters, width: rows[0].length, height: rows.length };
  }

  return { analyze };
})();

if (typeof module !== "undefined") module.exports = Recognizer;
