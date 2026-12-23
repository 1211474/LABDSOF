package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.ServiceAuditAction;
import pt.isep.careplatform.entity.ServiceAuditEntry;
import pt.isep.careplatform.entity.ServiceAuditField;
import pt.isep.careplatform.entity.UserRole;

import java.time.Instant;
import java.util.UUID;

/** Identifies the actor by reference, role and organisation, never by email. */
public record ServiceAuditEntryResponse(
        UUID id,
        UUID actorId,
        UserRole actorRole,
        String actorOrganisation,
        ServiceAuditAction action,
        ServiceAuditField field,
        String oldValue,
        String newValue,
        Instant createdAt
) {

    public static ServiceAuditEntryResponse from(ServiceAuditEntry entry) {
        return new ServiceAuditEntryResponse(
                entry.getId(),
                entry.getActorId(),
                entry.getActorRole(),
                entry.getActorOrganisation(),
                entry.getAction(),
                entry.getField(),
                entry.getOldValue(),
                entry.getNewValue(),
                entry.getCreatedAt()
        );
    }
}
