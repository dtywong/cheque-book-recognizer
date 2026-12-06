import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Locale;
import java.util.Scanner;

/**
 * Reads cheque-book characters drawn with '*' and spaces.
 * All operations are static. The program needs only the Java 8 standard library.
 */
public class CBRecognizer {
    static final String LABELS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    static final int WIDTH = 32;
    static final int HEIGHT = 48;
    static final int CELLS = WIDTH * HEIGHT;

    // These are counts of grid cells, not probabilities.
    static final int MAX_ERRORS = 230;  // About 15% of 1,536 cells.
    static final int MIN_LEAD = 24;     // Require a clear lead over second place.

    // 1. Command line and output

    /** Start the prompt in IntelliJ or Windows. Explicit paths still allow a batch run. */
    public static void main(String[] args) {
        try {
            boolean explain = args.length > 0 && args[args.length - 1].equals("--explain");
            int paths = explain ? args.length - 1 : args.length;
            if (paths != 0 && paths != 2) {
                throw new IllegalArgumentException("Usage: java CBRecognizer [charset input] [--explain]");
            }

            File charset = new File(paths == 0 ? "datafiles/charset" : args[0]);
            boolean[][] templates = loadTemplates(charset);
            if (explain) {
                System.err.printf("Grid %d x %d. Accept at most %d differences out of %d"
                        + " and a lead of at least %d cells.%n",
                        WIDTH, HEIGHT, MAX_ERRORS, CELLS, MIN_LEAD);
            }
            if (paths == 0) {
                promptForFiles(templates, explain);
                return;
            }

            File input = new File(args[1]);
            if (input.isFile()) {
                processFile(input, "", templates, explain);
            } else if (processFolder(input, "", templates, explain) == 0) {
                throw new IOException("No .txt inputs in " + input);
            }
        } catch (IOException | IllegalArgumentException error) {
            System.err.println("Cannot recognize input. " + error.getMessage());
            System.exit(1);
        }
    }

    /** Read a whole filename, including spaces. A bad file does not end the session. */
    static void promptForFiles(boolean[][] templates, boolean explain) {
        Scanner keyboard = new Scanner(System.in);
        System.out.println("Cheque Book Character Recognizer");
        System.out.println("Enter a filename such as CB-Digits.txt or CB-Brown Fox.txt.");
        System.out.println("A filename alone uses the standard file first.");
        System.out.println("For a bonus file, include its folder, e.g. testdata.hard/CB-Test1.txt.");
        System.out.println("Type exit or quit to finish.");

        while (true) {
            System.out.print("\nText file (exit or quit to finish) > ");
            System.out.flush();
            if (!keyboard.hasNextLine()) {
                break;
            }
            String name = keyboard.nextLine().trim();
            if (name.equalsIgnoreCase("exit") || name.equalsIgnoreCase("quit")) {
                break;
            }
            if (name.isEmpty()) {
                System.out.println("Please enter a text filename.");
                continue;
            }
            try {
                File input = findInput(name);
                processFile(input, input.getPath(), templates, explain);
            } catch (IOException | IllegalArgumentException error) {
                System.out.println("Cannot read file. " + error.getMessage());
                System.out.println("Check the filename and try again.");
            }
        }
        System.out.println("Goodbye.");
    }

    /** Accept a name, a relative path or a full Windows path, with or without .txt. */
    static File findInput(String name) throws IOException {
        if (name.length() >= 2 && name.startsWith("\"") && name.endsWith("\"")) {
            name = name.substring(1, name.length() - 1);
        }
        if (!name.toLowerCase(Locale.ROOT).endsWith(".txt")) {
            name += ".txt";
        }
        File input = new File(name);
        if (!input.isAbsolute()) {
            String[] folders = {"datafiles/testdata", ".", "datafiles", "datafiles/testdata.bonus"};
            for (String folder : folders) {
                File candidate = new File(folder, name);
                if (candidate.isFile()) {
                    return candidate;
                }
            }
            // Some bonus line fragments exist only inside nested directories.
            if (input.getParent() == null) {
                input = findInBonus(new File("datafiles/testdata.bonus"), name);
            }
        }
        if (input == null || !input.isFile()) {
            throw new IOException("File not found: " + name);
        }
        return input;
    }

    /** Search bonus subfolders in name order and stop at the first matching filename. */
    static File findInBonus(File folder, String name) {
        File[] entries = folder.listFiles();
        if (entries == null) {
            return null;
        }
        Arrays.sort(entries);
        for (File entry : entries) {
            if (Files.isSymbolicLink(entry.toPath())) {
                continue;
            }
            if (entry.isDirectory()) {
                File match = findInBonus(entry, name);
                if (match != null) {
                    return match;
                }
            } else if (entry.getName().equalsIgnoreCase(name)) {
                return entry;
            }
        }
        return null;
    }

    /** Visit text files in name order. Subfolders may contain bonus line fragments. */
    static int processFolder(File folder, String prefix, boolean[][] templates,
                             boolean explain) throws IOException {
        File[] entries = folder.listFiles();
        if (entries == null) {
            throw new IOException("Cannot list " + folder);
        }
        Arrays.sort(entries);
        int count = 0;
        for (File entry : entries) {
            String name = prefix + entry.getName();
            if (Files.isSymbolicLink(entry.toPath())) {
                continue;
            }
            if (entry.isDirectory()) {
                count += processFolder(entry, name + File.separator, templates, explain);
            } else if (entry.getName().toLowerCase(Locale.ROOT).endsWith(".txt")) {
                processFile(entry, name, templates, explain);
                count++;
            }
        }
        return count;
    }

    /** Keep the transcription on standard output and the optional audit on standard error. */
    static void processFile(File file, String name, boolean[][] templates,
                            boolean explain) throws IOException {
        String[] image = readPicture(file);
        if (explain) {
            System.err.println("Input " + (name.isEmpty() ? file.getName() : name));
        }
        String text = recognize(image, templates, explain);
        if (!name.isEmpty()) {
            System.out.println("=== " + name + " ===");
        }
        System.out.println(text.isEmpty() ? "[blank]" : text);
        if (!name.isEmpty()) {
            System.out.println();
        }
        if (text.contains("?")) {
            System.err.println("Review '?' in " + file.getName() + " against the original.");
        }
    }

    // 2. Reading the picture and the reference alphabet

    /** Read the width, height and picture. Keep spaces because they are part of the image. */
    static String[] readPicture(File file) throws IOException {
        if (!file.isFile()) {
            throw new IOException("File not found: " + file);
        }
        String[] rows = Files.readAllLines(file.toPath(), StandardCharsets.UTF_8)
                             .toArray(new String[0]);
        if (rows.length == 0) {
            throw new IOException("Empty file " + file);
        }
        if (rows[0].startsWith("\uFEFF")) {
            rows[0] = rows[0].substring(1);
        }

        // A few bonus fragments have no header. Use their actual rectangle.
        if (rows[0].trim().matches("[0-9]+")) {
            if (rows.length < 3 || !rows[1].trim().matches("[0-9]+")) {
                throw new IOException("Missing height or picture in " + file);
            }
            int width = Integer.parseInt(rows[0].trim());
            int height = Integer.parseInt(rows[1].trim());
            rows = Arrays.copyOfRange(rows, 2, rows.length);
            checkSize(file, rows, width, height);
        }

        for (int y = 0; y < rows.length; y++) {
            if (rows[y].isEmpty() || rows[y].length() != rows[0].length()
                    || !rows[y].matches("[ *]+")) {
                throw new IOException("Invalid picture row " + (y + 1) + " in " + file
                        + ". Use equal-width rows of spaces and '*'.");
            }
        }
        return rows;
    }

    /** Allow a one-cell rounding difference and the extra blank rows in standard files. */
    static void checkSize(File file, String[] rows, int width, int height) throws IOException {
        if (width < 1 || height < 1 || rows.length < height
                || rows[0].length() < width || rows[0].length() - width > 1) {
            throw new IOException("Dimensions disagree with the picture in " + file);
        }
        if (rows.length - height > 1) {
            for (int y = height; y < rows.length; y++) {
                if (rows[y].contains("*")) {
                    throw new IOException("Unexpected ink after the declared height in " + file);
                }
            }
        }
    }

    /** Store each template at the index of its digit or letter in LABELS. */
    static boolean[][] loadTemplates(File folder) throws IOException {
        boolean[][] templates = new boolean[LABELS.length()][];
        for (int i = 0; i < LABELS.length(); i++) {
            File file = new File(folder, "Char_" + LABELS.charAt(i) + ".txt");
            String[] image = readPicture(file);
            templates[i] = normalize(image);
            if (templates[i] == null) {
                throw new IOException("Blank template " + file);
            }
        }
        return templates;
    }

    // 3. Separating lines, words and characters

    /** Find runs of nonblank rows. A full line-height gap preserves a blank line. */
    static String recognize(String[] image, boolean[][] templates, boolean explain) {
        String text = "";
        int y = 0;
        int previousEnd = 0;
        int previousHeight = 0;
        while (y < image.length) {
            while (y < image.length && !image[y].contains("*")) {
                y++;
            }
            if (y == image.length) {
                break;
            }
            int top = y;
            while (y < image.length && image[y].contains("*")) {
                y++;
            }

            if (previousHeight > 0) {
                text += System.lineSeparator();
                if (top - previousEnd >= previousHeight) {
                    text += System.lineSeparator();
                }
            }
            if (explain) {
                System.err.printf("Rows %d-%d. Word gap starts at %d columns.%n",
                        top + 1, y, (y - top + 2) / 3);
            }
            String[] line = Arrays.copyOfRange(image, top, y);
            text += recognizeLine(line, templates, explain);
            previousEnd = y;
            previousHeight = y - top;
        }
        if (explain && text.isEmpty()) {
            System.err.println("No '*' cells found.");
        }
        return text;
    }

    /** Read each run of inked columns. Wider gaps separate words. */
    static String recognizeLine(String[] line, boolean[][] templates, boolean explain) {
        String text = "";
        int width = line[0].length();
        int x = 0;
        while (x < width) {
            int gapStart = x;
            while (x < width && blankColumn(line, x)) {
                x++;
            }
            if (x == width) {
                break;
            }
            int left = x;
            int gap = left - gapStart;
            if (!text.isEmpty() && gap * 3 >= line.length) {
                text += " ";
            }
            while (x < width && !blankColumn(line, x)) {
                x++;
            }

            String[] symbol = new String[line.length];
            for (int y = 0; y < line.length; y++) {
                symbol[y] = line[y].substring(left, x);
            }
            if (explain) {
                System.err.printf("  Columns %4d-%-4d  gap %3d  ", left + 1, x, gap);
            }
            text += identify(normalize(symbol), templates, explain);
        }
        return text;
    }

    /** A column is blank only when every row has a space at that position. */
    static boolean blankColumn(String[] line, int x) {
        for (String row : line) {
            if (row.charAt(x) == '*') {
                return false;
            }
        }
        return true;
    }

    // 4. Comparing the shapes

    /** Crop the ink and sample the centre of each grid cell. Return null for no ink. */
    static boolean[] normalize(String[] image) {
        int top = image.length;
        int bottom = -1;
        int left = image[0].length();
        int right = -1;
        for (int y = 0; y < image.length; y++) {
            int first = image[y].indexOf('*');
            if (first >= 0) {
                top = Math.min(top, y);
                bottom = y;
                left = Math.min(left, first);
                right = Math.max(right, image[y].lastIndexOf('*'));
            }
        }
        if (bottom == -1) {
            return null;
        }

        int w = right - left + 1;
        int h = bottom - top + 1;
        boolean[] grid = new boolean[CELLS];
        for (int y = 0; y < HEIGHT; y++) {
            int sourceY = top + (int) ((y + 0.5) * h / HEIGHT);
            for (int x = 0; x < WIDTH; x++) {
                int sourceX = left + (int) ((x + 0.5) * w / WIDTH);
                grid[y * WIDTH + x] = image[sourceY].charAt(sourceX) == '*';
            }
        }
        return grid;
    }

    /** Count cells where one grid has ink and the other has a space. */
    static int differences(boolean[] a, boolean[] b) {
        int count = 0;
        for (int i = 0; i < CELLS; i++) {
            if (a[i] != b[i]) {
                count++;
            }
        }
        return count;
    }

    /** Pick the two closest templates. Return '?' if the evidence is insufficient. */
    static char identify(boolean[] symbol, boolean[][] templates, boolean explain) {
        int best = CELLS + 1;
        int second = CELLS + 1;
        char firstLabel = '?';
        char secondLabel = '?';
        for (int i = 0; i < templates.length; i++) {
            int errors = differences(symbol, templates[i]);
            if (errors < best) {
                second = best;
                secondLabel = firstLabel;
                best = errors;
                firstLabel = LABELS.charAt(i);
            } else if (errors < second) {
                second = errors;
                secondLabel = LABELS.charAt(i);
            }
        }

        int lead = second - best;
        char answer = firstLabel;
        String reason = "accepted";
        if (best > MAX_ERRORS) {
            answer = '?';
            reason = "too many differences";
        } else if (lead < MIN_LEAD) {
            answer = '?';
            reason = "too close to second place";
        }
        if (explain) {
            System.err.printf("best %c %4d  second %c %4d  lead %4d  -> %c (%s)%n",
                    firstLabel, best, secondLabel, second, lead, answer, reason);
        }
        return answer;
    }
}
