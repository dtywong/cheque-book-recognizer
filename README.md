# Cheque Book Character Recognizer

Read cheque-book characters drawn with `*` and spaces in plain-text files. The browser and Java versions recognize digits `0–9` and uppercase letters `A–Z`, reconstruct word spaces and line breaks, and mark uncertain characters with `?`.

## Run in a browser

Download and extract the repository ZIP or clone the branch. Open [web/index.html](web/index.html) from the extracted folder in a modern browser. Keep the files in `web/` together. The browser version includes the templates, samples, artwork and font, so it works offline.

1. Select **Choose file**, drop a UTF-8 `.txt` grid into the upload area, or try a built-in sample. Analysis starts automatically. The reader handles one file at a time, up to 2 MiB and 2,048 detected characters.
2. Read the transcription and check any `?` against your original. Open **Character matches** to inspect the best two candidates, their differences and the reason for each decision.
3. Copy the result or download it as `recognized.txt`. Select **Read another file** to return to the file picker.

The interface supports English, Traditional Chinese and Simplified Chinese. Select light, dark or system appearance in the header. Only the language and appearance preferences are saved in browser storage when available. The browser processes the file locally.

The interface targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/). Use Tab and Shift+Tab to navigate, Enter to activate a button and the arrow keys to change a selection. The page offers a skip link, visible focus, keyboard alternatives to dragging, announced errors and results, and text explanations of uncertainty.

## Run the Java console program

The console version uses static methods and the Java standard library. It loads 36 templates once per session. For setup, troubleshooting and a function reference, see the [Java PDF user guide](docs/Cheque-Book-Recognizer-User-Guide.pdf).

Use a Java Development Kit (JDK) with `java` and `javac` available. The project was tested with JDK 8. Keep the `datafiles` folder alongside `CBRecognizer.java`.

| Where | Steps |
| --- | --- |
| IntelliJ IDEA | Open the project folder, select a Java 8 SDK, and run **Recognize a text file** or run `main` in `CBRecognizer.java`. Leave **Program arguments** empty and use the project folder as the working directory. |
| Windows | Double-click `Run.cmd`. The launcher compiles the source into `build` and opens the filename prompt. |
| Terminal | From the project folder, run the two commands below. |

```sh
javac CBRecognizer.java
java CBRecognizer
```

### Recognize a file

At the prompt, type a filename and press **Enter**. The program displays the file it opened and the recognized text, then asks for another file. Enter `exit` or `quit` to end the session. Both exit commands are case-insensitive.

```text
Text file (exit or quit to finish) > CB-Digits.txt
=== datafiles\testdata\CB-Digits.txt ===
0123456789

Text file (exit or quit to finish) > CB-Test1
=== datafiles\testdata\CB-Test1.txt ===
WHEN YOU WISH UPON A STAR

Text file (exit or quit to finish) > quit
Goodbye.
```

| You want to open | Enter at the prompt |
| --- | --- |
| Standard sample with spaces in its filename | `CB-Brown Fox.txt` |
| Standard sample without typing the extension | `CB-Letters` |
| Hard version of a standard sample | `testdata.hard/CB-Test1.txt` |
| Scaled bonus sample | `testdata.v085/CB-Digits.txt` |
| Specific nested bonus fragment | `testdata.hard/CB-Brown Fox/CB-Brown Fox-Line2.txt` |
| File elsewhere on Windows | An absolute path such as `C:\Samples\CB Example.txt` |

A bare filename selects the standard copy first. The remaining search locations are the project folder, `datafiles`, and the bonus folders. Include the folder when multiple copies share a name. A missing or malformed file produces an error and returns you to the prompt.

### See how each character was recognized

Select **Recognize with explanations** in IntelliJ IDEA or use the command below after compilation. The program reports each character’s location, its two closest templates, their mismatch counts, and the reason for accepting a label or printing `?`.

```sh
java CBRecognizer --explain
```

For a one-time run, give the template directory and either a file or a directory. A directory scans its `.txt` files and subfolders.

```sh
java CBRecognizer datafiles/charset "datafiles/testdata/CB-Brown Fox.txt"
java CBRecognizer datafiles/charset datafiles/testdata.bonus
```

## Input and output

Each input is a rectangular UTF-8 text grid. Typical files start with the width on the first line and the height on the second. Picture rows contain asterisks for ink and ordinary spaces for blank cells. Preserve leading and trailing spaces because they are part of the picture. A few supplied bonus fragments have a rectangular grid with no dimension header.

The console prints `[blank]` for an input grid with no ink. A `?` means the closest template exceeded the mismatch threshold or had too small a lead over the second candidate. Review uncertain characters against the original grid. Explanation details and uncertainty notices go to standard error.

## Recognition method

1. Find groups of nonblank rows to identify lines of text.
2. Split each line into character regions at blank columns. Insert a word space when the gap reaches one third of the line’s height.
3. Crop the blank border from each character and resize its grid to **32 × 48** cells. Apply the same normalization to the templates.
4. Count the differing cells against all 36 templates. Accept the closest label when it has at most **230** mismatches and at least **24** fewer mismatches than the second closest template. Otherwise, print `?`.

These mismatch counts measure differences between grids. Accuracy on unfamiliar fonts, joined characters or noisy input is unverified. Check important transcriptions against the original.

## Project structure

| Path | Contents |
| --- | --- |
| [web](web) | Offline browser interface, translations, packaged templates and Java comparison check |
| [CBRecognizer.java](CBRecognizer.java) | Interactive prompt, file parsing, segmentation, template matching, and explanations |
| [Run.cmd](Run.cmd) | Windows launcher |
| [datafiles/charset](datafiles/charset) | 36 labeled glyph templates |
| [datafiles/testdata](datafiles/testdata) | 8 standard inputs |
| [datafiles/testdata.bonus](datafiles/testdata.bonus) | 62 hard and scaled inputs, including nested fragments |
| [docs](docs) | PDF user guide |

## Verification

Run `node web/check-parity.cjs` with Node.js 18 or later and a JDK on your path to compare browser and Java transcriptions across the supplied files. If you edit the original templates or the three embedded samples, run `node web/build-data.cjs` to regenerate `web/data.js` before checking parity.

All 70 supplied files matched their expected transcriptions in one interactive session, including 1,420 recognized characters, nine blank grids, and the expected word spaces and line breaks. The Windows launcher, both exit commands, and recovery after a missing or malformed input were also checked. The bonus total includes repeated samples and individual line fragments.
