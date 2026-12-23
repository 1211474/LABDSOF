package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.CareProfileAccessGrant;

import java.time.Instant;
import java.util.UUID;

/** Deliberately says nothing about whether an account with this email exists. */
public record AccessGrantResponse(UUID id, String email, Instant createdAt) {

    public static AccessGrantResponse from(CareProfileAccessGrant grant) {
        return new AccessGrantResponse(grant.getId(), grant.getEmail(), grant.getCreatedAt());
    }
}
