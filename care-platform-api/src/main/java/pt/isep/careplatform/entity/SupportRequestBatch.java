package pt.isep.careplatform.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Column;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "support_request_batches")
public class SupportRequestBatch {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "caregiver_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Caregiver caregiver;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected SupportRequestBatch() {
    }

    public SupportRequestBatch(Caregiver caregiver, Instant createdAt) {
        this.caregiver = caregiver;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }
}
