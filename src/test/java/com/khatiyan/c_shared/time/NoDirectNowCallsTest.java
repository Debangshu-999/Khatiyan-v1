package com.khatiyan.c_shared.time;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * Every "now" goes through the injected clock (user, 2026-11-23, see {@link AppTime}).
 *
 * <p>A bare {@code LocalDate.now()} reads the server's zone, and a hard-coded now cannot
 * be set by a test. The files that still do it are listed in
 * {@code direct-now-allowlist.txt}: a file moved to the clock comes off the list, and the
 * list only ever shrinks. A new file with a direct call fails here.
 */
class NoDirectNowCallsTest {

    private static final Path MAIN = Path.of("src/main/java");
    private static final Path ALLOWLIST = Path.of("src/test/resources/time/direct-now-allowlist.txt");

    /** A java.time "now" whose first argument is not the clock. */
    private static final Pattern DIRECT_NOW = Pattern.compile(
            "\\b(LocalDate|LocalDateTime|LocalTime|Instant|ZonedDateTime|OffsetDateTime|YearMonth|Year|MonthDay)"
                    + "\\.now\\((?!\\s*(this\\.)?clock\\b)");

    @Test
    void noFileOutsideTheListReadsTheTimeDirectly() throws IOException {
        Set<String> offenders = offenders();
        Set<String> allowed = allowlist();

        Set<String> newOffenders = new TreeSet<>(offenders);
        newOffenders.removeAll(allowed);
        assertThat(newOffenders)
                .as("Use the injected Clock (AppTime) instead of a direct now() in these files")
                .isEmpty();
    }

    @Test
    void theListOnlyNamesFilesThatStillNeedIt() throws IOException {
        Set<String> stale = new TreeSet<>(allowlist());
        stale.removeAll(offenders());
        assertThat(stale)
                .as("These files no longer read the time directly: take them off direct-now-allowlist.txt")
                .isEmpty();
    }

    private static Set<String> offenders() throws IOException {
        Set<String> found = new TreeSet<>();
        try (Stream<Path> files = Files.walk(MAIN)) {
            for (Path file : files.filter(path -> path.toString().endsWith(".java")).toList()) {
                if (hasDirectNow(Files.readAllLines(file, StandardCharsets.UTF_8))) {
                    found.add(MAIN.relativize(file).toString().replace('\\', '/'));
                }
            }
        }
        return found;
    }

    private static boolean hasDirectNow(List<String> lines) {
        for (String line : lines) {
            String code = line.strip();
            if (code.startsWith("*") || code.startsWith("//") || code.startsWith("/*")) {
                continue;
            }
            if (DIRECT_NOW.matcher(code).find()) {
                return true;
            }
        }
        return false;
    }

    private static Set<String> allowlist() throws IOException {
        Set<String> listed = new TreeSet<>();
        for (String line : Files.readAllLines(ALLOWLIST, StandardCharsets.UTF_8)) {
            String entry = line.strip();
            if (!entry.isEmpty() && !entry.startsWith("#")) {
                listed.add(entry);
            }
        }
        return listed;
    }
}
