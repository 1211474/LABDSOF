package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

import java.time.Instant;
import java.util.UUID;

/**
 * One changed field of a service (US25). Append-only: the entity cannot be modified, its
 * repository has no delete, and the database rejects updates and deletes.
 */
@Entity
@Immutable
@Table(name = "service_audit_entries")
public class ServiceAuditEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "service_id", nullable = false, updatable = false)
    private UUID serviceId;

    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "actor_role", nullable = false, updatable = false, length = 30)
    private UserRole actorRole;

    /** Name at the time of the change, as the actor can later move to another organisation. */
    @Column(name = "actor_organisation", updatable = false, length = 255)
    private String actorOrganisation;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private ServiceAuditAction action;

    /** Null for {@link ServiceAuditAction#CONFIRM}. */
    @Enumerated(EnumType.STRING)
    @Column(updatable = false, length = 40)
    private ServiceAuditField field;

    @Column(name = "old_value", updatable = false, length = 255)
    private String oldValue;

    @Column(name = "new_value", updatable = false, length = 255)
    private String newValue;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ServiceAuditEntry() {
    }

    public ServiceAuditEntry(
            UUID serviceId,
            User actor,
            ServiceAuditAction action,
            ServiceAuditField field,
            String oldValue,
            String newValue,
            Instant createdAt
    ) {
        this.serviceId = serviceId;
        this.actorId = actor.getId();
        this.actorRole = actor.getRole();
        this.actorOrganisation = actor.getOrganisation() == null ? null : actor.getOrganisation().getName();
        this.action = action;
        this.field = field;
        this.oldValue = oldValue;
        this.newValue = newValue;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getServiceId() {
        return serviceId;
    }

    public UUID getActorId() {
        return actorId;
    }

    public UserRole getActorRole() {
        return actorRole;
    }

    public String getActorOrganisation() {
        return actorOrganisation;
    }

    public ServiceAuditAction getAction() {
        return action;
    }

    public ServiceAuditField getField() {
        return field;
    }

    public String getOldValue() {
        return oldValue;
    }

    public String getNewValue() {
        return newValue;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
