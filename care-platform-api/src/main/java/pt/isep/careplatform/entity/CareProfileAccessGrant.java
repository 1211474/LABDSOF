package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

/** Lets the account with this email view and edit one care profile (US26). Revoking deletes it. */
@Entity
@Table(name = "care_profile_access_grants",
        uniqueConstraints = @UniqueConstraint(columnNames = {"caregiver_id", "email"}))
public class CareProfileAccessGrant {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "caregiver_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Caregiver caregiver;

    /** Always lowercase. */
    @Column(nullable = false, length = 320)
    private String email;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected CareProfileAccessGrant() {
    }

    public CareProfileAccessGrant(Caregiver caregiver, String email, Instant createdAt) {
        this.caregiver = caregiver;
        this.email = email;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public Caregiver getCaregiver() {
        return caregiver;
    }

    public String getEmail() {
        return email;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
