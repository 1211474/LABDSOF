package pt.isep.careplatform.integration.external;

import org.springframework.stereotype.Component;
import pt.isep.careplatform.config.ExternalDataProperties;

import java.util.Map;
import java.util.Optional;

/**
 * Maps a raw CKAN record (property bag) onto {@link ExternalServiceRecord} using the configured
 * field keys (US39 §5 — data mapping). A record missing a required field is skipped rather than
 * guessed, so one malformed row never corrupts a service listing.
 */
@Component
public class ExternalServiceRecordMapper {

    private static final String FALLBACK_HOURS = "Horário não disponível — confirme por telefone";

    private final ExternalDataProperties properties;

    public ExternalServiceRecordMapper(ExternalDataProperties properties) {
        this.properties = properties;
    }

    public Optional<ExternalServiceRecord> map(Map<String, Object> record) {
        String externalId = text(record.get(properties.idField()));
        String name = text(record.get(properties.nameField()));
        String contactPhone = text(record.get(properties.phoneField()));

        if (externalId.isBlank() || name.isBlank() || contactPhone.isBlank()) {
            return Optional.empty();
        }

        String coarseLocation = text(record.get(properties.locationField()));
        if (coarseLocation.isBlank()) {
            coarseLocation = properties.defaultCoarseLocation();
        }

        String operatingHours = text(record.get(properties.hoursField()));
        if (operatingHours.isBlank()) {
            operatingHours = FALLBACK_HOURS;
        }

        return Optional.of(new ExternalServiceRecord(externalId, name, coarseLocation, operatingHours, contactPhone));
    }

    private static String text(Object value) {
        return value == null ? "" : value.toString().trim();
    }
}
