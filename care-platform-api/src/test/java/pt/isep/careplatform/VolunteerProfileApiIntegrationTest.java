package pt.isep.careplatform;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:volunteer-profile;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VolunteerProfileApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VolunteerProfileRepository volunteerProfileRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        volunteerProfileRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void volunteerLogsInCreatesViewsAndUpdatesOwnProfile() throws Exception {
        userRepository.save(new User("ines@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        String token = login("ines@example.com", "password");

        mockMvc.perform(get("/api/v1/volunteers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());

        String createdJson = mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": ["COMPANIONSHIP", "TRANSPORT", "SHOPPING"],
                                  "notificationsEnabled": true
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.district").value("PORTO"))
                .andExpect(jsonPath("$.districtLabel").value("Porto"))
                .andExpect(jsonPath("$.notificationsEnabled").value(true))
                .andExpect(jsonPath("$.vettingStatus").value("PENDING"))
                .andExpect(jsonPath("$.eligibleForRequests").value(false))
                .andReturn()
                .getResponse()
                .getContentAsString();

        String profileId = objectMapper.readTree(createdJson).get("id").asText();

        mockMvc.perform(get("/api/v1/volunteers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(profileId));

        mockMvc.perform(get("/api/v1/volunteers/" + profileId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(profileId));

        // Duplicate creation returns 409
        mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": false
                                }
                                """))
                .andExpect(status().isConflict());

        // Turn notifications off and change district/types
        mockMvc.perform(patch("/api/v1/volunteers/" + profileId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "MADEIRA",
                                  "supportTypes": ["SHOPPING"],
                                  "notificationsEnabled": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.district").value("MADEIRA"))
                .andExpect(jsonPath("$.districtLabel").value("Região Autónoma da Madeira"))
                .andExpect(jsonPath("$.supportTypes[0]").value("SHOPPING"))
                .andExpect(jsonPath("$.notificationsEnabled").value(false))
                .andExpect(jsonPath("$.vettingStatus").value("PENDING"));
    }

    @Test
    void loginReturnsVolunteerRoleAndPermission() throws Exception {
        userRepository.save(new User("ines@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                { "email": "ines@example.com", "password": "password" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("VOLUNTEER"))
                .andExpect(jsonPath("$.permissions[0]").value("MANAGE_VOLUNTEER_PROFILE"));
    }

    @Test
    void anotherVolunteerCannotViewOrEditProfileAndReceives403() throws Exception {
        userRepository.save(new User("ines@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        userRepository.save(new User("joao@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        String inesToken = login("ines@example.com", "password");
        String joaoToken = login("joao@example.com", "password");

        String profileId = createProfile(inesToken, "PORTO", true);

        mockMvc.perform(get("/api/v1/volunteers/" + profileId)
                        .header("Authorization", "Bearer " + joaoToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/volunteers/" + profileId)
                        .header("Authorization", "Bearer " + joaoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "LISBOA",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": false
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void nonVolunteerRolesReceive403AndAnonymousReceives401() throws Exception {
        userRepository.save(new User("ines@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        userRepository.save(new User("ana@example.com", passwordEncoder.encode("password"), UserRole.CAREGIVER));
        userRepository.save(new User("sofia@example.com", passwordEncoder.encode("password"), UserRole.PROVIDER));
        userRepository.save(new User("rui@example.com", passwordEncoder.encode("password"), UserRole.SUPPORT_MEMBER));
        userRepository.save(new User("admin@example.com", passwordEncoder.encode("password"), UserRole.PLATFORM_ADMIN));

        String inesToken = login("ines@example.com", "password");
        String profileId = createProfile(inesToken, "PORTO", true);

        mockMvc.perform(get("/api/v1/volunteers/me")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/volunteers/" + profileId)).andExpect(status().isUnauthorized());

        for (String email : List.of("ana@example.com", "sofia@example.com", "rui@example.com", "admin@example.com")) {
            String token = login(email, "password");
            mockMvc.perform(get("/api/v1/volunteers/me")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/volunteers/" + profileId)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/api/v1/volunteers")
                            .header("Authorization", "Bearer " + token)
                            .contentType(APPLICATION_JSON)
                            .content("""
                                    {
                                      "district": "PORTO",
                                      "supportTypes": ["TRANSPORT"],
                                      "notificationsEnabled": true
                                    }
                                    """))
                    .andExpect(status().isForbidden());
        }

        mockMvc.perform(get("/api/v1/volunteers/" + UUID.randomUUID())
                        .header("Authorization", "Bearer " + inesToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsInvalidDistrictSupportTypesAndVettingStatusInjection() throws Exception {
        userRepository.save(new User("ines@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        String token = login("ines@example.com", "password");

        // Invalid district
        mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "UNKNOWN",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": true
                                }
                                """))
                .andExpect(status().isBadRequest());

        // Invalid support type
        mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": ["MEDICAL_PROCEDURE"],
                                  "notificationsEnabled": true
                                }
                                """))
                .andExpect(status().isBadRequest());

        // Empty support types
        mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": [],
                                  "notificationsEnabled": true
                                }
                                """))
                .andExpect(status().isBadRequest());

        // Attempt to self-approve vettingStatus
        mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": true,
                                  "vettingStatus": "APPROVED"
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void eligibilityQueryRequiresApprovedStatusAndNotificationsOn() throws Exception {
        User approvedOn = userRepository.save(
                new User("approved-on@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        User approvedOff = userRepository.save(
                new User("approved-off@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        User pendingOn = userRepository.save(
                new User("pending-on@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        User rejectedOn = userRepository.save(
                new User("rejected-on@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));
        User otherDistrict = userRepository.save(
                new User("lisboa@example.com", passwordEncoder.encode("password"), UserRole.VOLUNTEER));

        Instant now = Instant.now();
        VolunteerProfile eligibleProfile = saveVolunteer(approvedOn, District.PORTO, true, VolunteerVettingStatus.APPROVED, now);
        saveVolunteer(approvedOff, District.PORTO, false, VolunteerVettingStatus.APPROVED, now);
        saveVolunteer(pendingOn, District.PORTO, true, VolunteerVettingStatus.PENDING, now);
        saveVolunteer(rejectedOn, District.PORTO, true, VolunteerVettingStatus.REJECTED, now);
        saveVolunteer(otherDistrict, District.LISBOA, true, VolunteerVettingStatus.APPROVED, now);

        List<VolunteerProfile> eligible = volunteerProfileRepository
                .findEligibleForRequests(District.PORTO, VolunteerSupportType.TRANSPORT);
        assertThat(eligible).extracting(VolunteerProfile::getId)
                .containsExactly(eligibleProfile.getId());

        // Turning notifications off removes volunteer from eligible requests immediately
        String token = login("approved-on@example.com", "password");
        mockMvc.perform(patch("/api/v1/volunteers/" + eligibleProfile.getId())
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "PORTO",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notificationsEnabled").value(false))
                .andExpect(jsonPath("$.vettingStatus").value("APPROVED"))
                .andExpect(jsonPath("$.eligibleForRequests").value(false));

        assertThat(volunteerProfileRepository
                .findEligibleForRequests(District.PORTO, VolunteerSupportType.TRANSPORT))
                .isEmpty();
    }

    private VolunteerProfile saveVolunteer(
            User user,
            District district,
            boolean notificationsEnabled,
            VolunteerVettingStatus status,
            Instant now
    ) {
        VolunteerProfile profile = new VolunteerProfile(
                user, district, java.util.Set.of(VolunteerSupportType.TRANSPORT), notificationsEnabled, now
        );
        profile.setVettingStatus(status, now);
        return volunteerProfileRepository.save(profile);
    }

    private String createProfile(String token, String district, boolean notificationsEnabled) throws Exception {
        String response = mockMvc.perform(post("/api/v1/volunteers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "district": "%s",
                                  "supportTypes": ["TRANSPORT"],
                                  "notificationsEnabled": %s
                                }
                                """.formatted(district, notificationsEnabled)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        JsonNode json = objectMapper.readTree(response);
        return json.get("id").asText();
    }

    private String login(String email, String password) throws Exception {
        String response = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                { "email": "%s", "password": "%s" }
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(response).get("token").asText();
    }
}
