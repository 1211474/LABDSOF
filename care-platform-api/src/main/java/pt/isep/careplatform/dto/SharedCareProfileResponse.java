package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.Caregiver;

import java.util.UUID;

/** Just enough to choose which shared profile to open. */
public record SharedCareProfileResponse(UUID id, String displayName) {

    public static SharedCareProfileResponse from(Caregiver caregiver) {
        return new SharedCareProfileResponse(caregiver.getId(), caregiver.getDisplayName());
    }
}
