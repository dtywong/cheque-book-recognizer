// Run with Node.js and a JDK on PATH: node web/check-parity.cjs
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { analyze } = require("./recognizer.js");
const { samples, templates } = require("./data.js");

const root = path.join(__dirname, "..");
const classes = fs.mkdtempSync(path.join(os.tmpdir(), "cheque-parity-"));
const read = file => fs.readFileSync(path.join(root, "datafiles", file), "utf8").replace(/\r\n?/g, "\n");
let count = 0;
let characters = 0;

try {
  execFileSync("javac", ["-d", classes, "CBRecognizer.java"], { cwd: root });
  for (const [folder, expected] of [["testdata", 8], ["testdata.bonus", 62]]) {
    const output = execFileSync("java", ["-cp", classes, "CBRecognizer", "datafiles/charset",
      "datafiles/" + folder], { cwd: root, encoding: "utf8" }).replace(/\r\n/g, "\n");
    const entries = output.split(/^=== (.+) ===\n/gm);
    assert.equal(entries.length, 2 * expected + 1, folder);
    for (let i = 1; i < entries.length; i += 2) {
      const file = path.join(folder, entries[i]);
      const result = analyze(read(file));
      assert.equal((result.text || "[blank]") + "\n\n", entries[i + 1], file);
      count++;
      characters += result.characters.length;
    }
  }
} finally {
  fs.rmSync(path.join(classes, "CBRecognizer.class"), { force: true });
  fs.rmdirSync(classes);
}

for (const label of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  assert.equal(templates[label], read("charset/Char_" + label + ".txt"));
}
assert.equal(samples.digits, read("testdata/CB-Digits.txt"));
assert.equal(samples.letters, read("testdata/CB-Letters.txt"));
assert.equal(samples.lines, read("testdata/CB-Power Corrupts.txt"));
assert.deepEqual(analyze(samples.digits).characters[0], {
  label: "0", best: "0", second: "O", errors: 0, secondErrors: 316,
  lead: 316, reason: "accepted", line: 1, left: 1, right: 27
});
assert.equal(analyze("*****\n*****").text, "?");
assert.throws(() => analyze("3\n2\n***\n**"), { code: "row", row: 2 });
assert.throws(() => analyze("3\n3\n***\n***"), { code: "dimensions" });
console.log("Matched Java on " + count + " files and " + characters + " characters.");
