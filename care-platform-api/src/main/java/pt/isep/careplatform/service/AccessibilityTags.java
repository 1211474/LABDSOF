package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.entity.AccessibilityTag;

import java.util.Arrays;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Parses API tag values into the closed {@link AccessibilityTag} set, rejecting anything else. */
final class AccessibilityTags {

    private AccessibilityTags() {
    }

    static Set<AccessibilityTag> parse(Collection<String> values) {
        return values.stream()
                .map(AccessibilityTags::parse)
                .collect(Collectors.toUnmodifiableSet());
    }

    private static AccessibilityTag parse(String value) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "As tags de acessibilidade são inválidas");
        }
        String normalizedValue = value.trim().toLowerCase(Locale.ROOT)
                .replace('-', '_')
                .replace(' ', '_');
        if (normalizedValue.equals("requires_wheelchair_access")) {
            normalizedValue = "wheelchair_accessible";
        }
        String normalized = normalizedValue;
        return Arrays.stream(AccessibilityTag.values())
                .filter(tag -> tag.name().toLowerCase(Locale.ROOT).equals(normalized))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "A tag de acessibilidade não é suportada: " + value));
    }
}
