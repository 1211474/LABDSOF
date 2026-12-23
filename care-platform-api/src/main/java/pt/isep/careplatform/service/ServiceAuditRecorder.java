package pt.isep.careplatform.service;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.entity.ServiceAuditAction;
import pt.isep.careplatform.entity.ServiceAuditEntry;
import pt.isep.careplatform.entity.ServiceAuditField;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.repository.ServiceAuditEntryRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Writes the audit history of a service (US25). It only runs inside the transaction that changes
 * the service, so neither can be committed without the other.
 */
@Component
public class ServiceAuditRecorder {

    private final ServiceAuditEntryRepository repository;
    private final Clock clock;

    public ServiceAuditRecorder(ServiceAuditEntryRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** The audited values of a service at one moment; blank values and an unknown status count as absent. */
    public record Snapshot(Map<ServiceAuditField, String> values) {

        public static Snapshot of(SupportService service) {
            Map<ServiceAuditField, String> values = new EnumMap<>(ServiceAuditField.class);
            put(values, ServiceAuditField.STATUS, service.getCurrentStatus() == ServiceStatus.UNKNOWN
                    ? null : service.getCurrentStatus().name());
            put(values, ServiceAuditField.OPERATING_HOURS, service.getOperatingHours());
            put(values, ServiceAuditField.OFFICIAL_NOTICE, service.getOfficialNotice());
            put(values, ServiceAuditField.ACCESSIBILITY_TAGS, service.getAccessibilityTags().stream()
                    .map(tag -> tag.name().toLowerCase(Locale.ROOT))
                    .sorted()
                    .collect(Collectors.joining(",")));
            put(values, ServiceAuditField.VALID_UNTIL,
                    service.getValidUntil() == null ? null : service.getValidUntil().toString());
            put(values, ServiceAuditField.CONTACT_PHONE, service.getContactPhone());
            return new Snapshot(values);
        }

        private static void put(Map<ServiceAuditField, String> values, ServiceAuditField field, String value) {
            if (value != null && !value.isBlank()) {
                values.put(field, value);
            }
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(User actor, UUID serviceId, Snapshot before, Snapshot after) {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        boolean changed = false;

        for (ServiceAuditField field : ServiceAuditField.values()) {
            String oldValue = before.values().get(field);
            String newValue = after.values().get(field);
            if (Objects.equals(oldValue, newValue)) {
                continue;
            }
            changed = true;
            repository.save(new ServiceAuditEntry(
                    serviceId,
                    actor,
                    newValue == null ? ServiceAuditAction.REMOVE : ServiceAuditAction.UPDATE,
                    field,
                    field.isValueRecorded() ? oldValue : null,
                    field.isValueRecorded() ? newValue : null,
                    now
            ));
        }

        if (!changed) {
            repository.save(new ServiceAuditEntry(
                    serviceId, actor, ServiceAuditAction.CONFIRM, null, null, null, now));
        }
    }
}
