package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.VolunteerSupportType;

import java.util.Arrays;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Parses API values into the closed {@link District} and
 * {@link VolunteerSupportType} enums, rejecting anything outside those lists.
 */
final class VolunteerProfileFields {

    private VolunteerProfileFields() {
    }

    static District parseDistrict(String value) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O distrito é obrigatório");
        }
        String normalized = normalize(value);
        return Arrays.stream(District.values())
                .filter(district -> district.name().equalsIgnoreCase(normalized))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "O distrito indicado não é válido: " + value));
    }

    static Set<VolunteerSupportType> parseSupportTypes(Collection<String> values) {
        if (values == null || values.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Selecione pelo menos um tipo de apoio");
        }
        return values.stream()
                .map(VolunteerProfileFields::parseSupportType)
                .collect(Collectors.toUnmodifiableSet());
    }

    private static VolunteerSupportType parseSupportType(String value) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Os tipos de apoio são inválidos");
        }
        String normalized = normalize(value);
        return Arrays.stream(VolunteerSupportType.values())
                .filter(type -> type.name().equalsIgnoreCase(normalized))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "O tipo de apoio não é suportado: " + value));
    }

    private static String normalize(String value) {
        return value.trim()
                .toUpperCase(Locale.ROOT)
                .replace('-', '_')
                .replace(' ', '_');
    }
}
