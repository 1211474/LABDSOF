package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

public record VolunteerProfileResponse(
        UUID id,
        UUID userId,
        District district,
        String districtLabel,
        List<VolunteerSupportType> supportTypes,
        boolean notificationsEnabled,
        VolunteerVettingStatus vettingStatus,
        boolean eligibleForRequests,
        Instant updatedAt,
        String displayName,
        String phoneNumber
) {
    public static VolunteerProfileResponse from(VolunteerProfile profile) {
        List<VolunteerSupportType> sortedSupportTypes = profile.getSupportTypes().stream()
                .sorted(Comparator.comparing(Enum::name))
                .toList();
        return new VolunteerProfileResponse(
                profile.getId(),
                profile.getUser().getId(),
                profile.getDistrict(),
                profile.getDistrict().getDisplayName(),
                sortedSupportTypes,
                profile.isNotificationsEnabled(),
                profile.getVettingStatus(),
                profile.isEligibleForRequests(),
                profile.getUpdatedAt(),
                profile.getDisplayName(),
                profile.getPhoneNumber()
        );
    }
}
