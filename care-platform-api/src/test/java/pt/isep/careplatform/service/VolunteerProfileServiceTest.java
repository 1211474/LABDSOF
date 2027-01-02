package pt.isep.careplatform.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.VolunteerProfileRequest;
import pt.isep.careplatform.dto.VolunteerProfileResponse;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VolunteerProfileServiceTest {

    @Mock
    private VolunteerProfileRepository volunteerProfileRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private VolunteerProfileService service;

    @Test
    void createSavesPendingProfileForVolunteer() {
        User volunteer = new User("ines@example.com", "hash", UserRole.VOLUNTEER);
        when(userRepository.findByEmailIgnoreCase("ines@example.com")).thenReturn(Optional.of(volunteer));
        when(volunteerProfileRepository.findByUser_EmailIgnoreCase("ines@example.com")).thenReturn(Optional.empty());
        when(volunteerProfileRepository.save(any(VolunteerProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        VolunteerProfileResponse response = service.create("ines@example.com", new VolunteerProfileRequest(
                "PORTO", Set.of("COMPANIONSHIP", "SHOPPING"), true,
                null,
                null
        ));

        assertThat(response.district()).isEqualTo(District.PORTO);
        assertThat(response.supportTypes()).containsExactly(
                VolunteerSupportType.COMPANIONSHIP, VolunteerSupportType.SHOPPING
        );
        assertThat(response.notificationsEnabled()).isTrue();
        assertThat(response.vettingStatus()).isEqualTo(VolunteerVettingStatus.PENDING);
        assertThat(response.eligibleForRequests()).isFalse();
    }

    @Test
    void createRejectsMissingUserNonVolunteerAndDuplicates() {
        when(userRepository.findByEmailIgnoreCase("missing@example.com")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.create("missing@example.com",
                new VolunteerProfileRequest("PORTO", Set.of("SHOPPING"), true, null, null)))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);

        User caregiver = new User("ana@example.com", "hash", UserRole.CAREGIVER);
        when(userRepository.findByEmailIgnoreCase("ana@example.com")).thenReturn(Optional.of(caregiver));
        assertThatThrownBy(() -> service.create("ana@example.com",
                new VolunteerProfileRequest("PORTO", Set.of("SHOPPING"), true, null, null)))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        User volunteer = new User("ines@example.com", "hash", UserRole.VOLUNTEER);
        when(userRepository.findByEmailIgnoreCase("ines@example.com")).thenReturn(Optional.of(volunteer));
        when(volunteerProfileRepository.findByUser_EmailIgnoreCase("ines@example.com"))
                .thenReturn(Optional.of(new VolunteerProfile(
                        volunteer, District.PORTO, Set.of(VolunteerSupportType.SHOPPING), false, Instant.now()
                )));
        assertThatThrownBy(() -> service.create("ines@example.com",
                new VolunteerProfileRequest("PORTO", Set.of("SHOPPING"), true, null, null)))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void getAndUpdateEnforceOwnership() {
        UUID profileId = UUID.randomUUID();
        User owner = new User("ines@example.com", "hash", UserRole.VOLUNTEER);
        VolunteerProfile profile = new VolunteerProfile(
                owner, District.PORTO, Set.of(VolunteerSupportType.TRANSPORT), true, Instant.now()
        );
        when(volunteerProfileRepository.findById(profileId)).thenReturn(Optional.of(profile));

        assertThatThrownBy(() -> service.getById("other@example.com", profileId))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        VolunteerProfileResponse updated = service.update("ines@example.com", profileId,
                new VolunteerProfileRequest("BRAGA", Set.of("COMPANIONSHIP"), false, null, null));
        assertThat(updated.district()).isEqualTo(District.BRAGA);
        assertThat(updated.notificationsEnabled()).isFalse();
        assertThat(updated.supportTypes()).containsExactly(VolunteerSupportType.COMPANIONSHIP);
    }

    @Test
    void findEligibleDelegatesToRepository() {
        when(volunteerProfileRepository.findEligibleForRequests(District.PORTO, VolunteerSupportType.TRANSPORT))
                .thenReturn(List.of());

        List<VolunteerProfile> result = service.findEligibleForRequests(
                District.PORTO, VolunteerSupportType.TRANSPORT
        );

        assertThat(result).isEmpty();
        verify(volunteerProfileRepository).findEligibleForRequests(District.PORTO, VolunteerSupportType.TRANSPORT);
    }
}
