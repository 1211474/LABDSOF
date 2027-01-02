package pt.isep.careplatform.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.dto.VolunteerInboxResponse;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * US48: a volunteer sees the OPEN requests in their district matching their support types.
 * Only requests that are eligible for the volunteer (ADR-014: approved vetting and notifications
 * enabled) are visible, and a request accepted, cancelled, expired or past due disappears.
 */
@Service
public class VolunteerInboxService {

    private final VolunteerProfileRepository volunteerProfileRepository;
    private final SupportRequestRepository supportRequestRepository;
    private final Clock clock;

    public VolunteerInboxService(
            VolunteerProfileRepository volunteerProfileRepository,
            SupportRequestRepository supportRequestRepository,
            Clock clock
    ) {
        this.volunteerProfileRepository = volunteerProfileRepository;
        this.supportRequestRepository = supportRequestRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public VolunteerInboxResponse inbox(String email) {
        Optional<VolunteerProfile> found = volunteerProfileRepository.findByUser_EmailIgnoreCase(email);
        if (found.isEmpty()) {
            return VolunteerInboxResponse.empty();
        }
        VolunteerProfile profile = found.get();
        if (!profile.isEligibleForRequests()) {
            return VolunteerInboxResponse.empty();
        }
        Set<VolunteerSupportType> supportTypes = profile.getSupportTypes();
        if (supportTypes.isEmpty()) {
            return VolunteerInboxResponse.empty();
        }
        List<SupportTaskCategory> categories = supportTypes.stream()
                .map(type -> SupportTaskCategory.valueOf(type.name()))
                .toList();
        List<SupportRequest> matching = supportRequestRepository.findAvailableForVolunteers(
                SupportRequestAudience.VOLUNTEERS,
                SupportRequestStatus.OPEN,
                clock.instant(),
                profile.getDistrict(),
                categories
        );
        return VolunteerInboxResponse.of(matching);
    }
}
