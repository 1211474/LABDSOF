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
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * US27 - Assisted care profile setup runs inside the caregiver's own authenticated session,
 * reusing the caregiver-only profile and emergency-contact endpoints. No cross-account access
 * is granted: other roles and other caregivers are rejected by the backend.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AssistedCareProfileSetupIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CaregiverRepository caregiverRepository;

    @Autowired
    private CareRecipientRepository careRecipientRepository;

    @Autowired
    private EmergencyContactRepository emergencyContactRepository;

    @Autowired
    private SupportRequestRepository supportRequestRepository;

    @Autowired
    private NotificationOutboxRepository outboxRepository;

    @Autowired
    private NotificationDeliveryRepository deliveryRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        deliveryRepository.deleteAll();
        emergencyContactRepository.deleteAll();
        careRecipientRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void assistedSetupSavesBasicProfileAndContactsSoCaregiverCanAskForSupport() throws Exception {
        String token = registerAndLogin("ana.us27@example.com", UserRole.CAREGIVER);

        String createBody = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana",
                                  "phoneNumber": "+351912345678",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.emergencyContacts").isEmpty())
                .andReturn().getResponse().getContentAsString();

        String caregiverId = objectMapper.readTree(createBody).get("id").asText();

        mockMvc.perform(patch("/api/v1/caregivers/" + caregiverId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Ana Silva",
                                  "phoneNumber": "+351912345678",
                                  "coarseLocation": "Campanhã"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coarseLocation").value("Campanhã"));

        assertThat(caregiverRepository.count()).isEqualTo(1);

        String contactBody = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "João",
                                  "phoneNumber": "+351912345679",
                                  "relationship": "Irmão",
                                  "email": "joao.us27@example.com"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode contact = objectMapper.readTree(contactBody);
        assertThat(fieldNames(contact))
                .containsExactlyInAnyOrder("id", "displayName", "phoneNumber", "relationship", "email");

        String neededAt = Instant.now().plusSeconds(3600).toString();
        mockMvc.perform(post("/api/v1/support-requests")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientContactId": "%s",
                                  "taskCategory": "MEAL_PREPARATION",
                                  "coarseLocation": "Campanhã",
                                  "neededAt": "%s"
                                }
                                """.formatted(contact.get("id").asText(), neededAt)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Ana Silva"))
                .andExpect(jsonPath("$.coarseLocation").value("Campanhã"))
                .andExpect(jsonPath("$.emergencyContacts.length()").value(1))
                .andExpect(jsonPath("$.emergencyContacts[0].displayName").value("João"));
    }

    @Test
    void nonCaregiverRolesCannotUseAssistedSetupEndpointsEvenForAnExistingProfile() throws Exception {
        String anaToken = registerAndLogin("ana.owner@example.com", UserRole.CAREGIVER);
        String anaCaregiverId = createBasicProfile(anaToken);
        String anaContactId = createEmergencyContact(anaToken, anaCaregiverId);

        for (UserRole role : new UserRole[]{UserRole.PROVIDER, UserRole.SUPPORT_MEMBER, UserRole.PLATFORM_ADMIN}) {
            String token = registerAndLogin(role.name().toLowerCase() + "@example.com", role);

            mockMvc.perform(post("/api/v1/caregivers")
                            .header("Authorization", "Bearer " + token)
                            .contentType(APPLICATION_JSON)
                            .content("""
                                    {"displayName": "Helper", "phoneNumber": "+351910000099", "coarseLocation": "Porto"}
                                    """))
                    .andExpect(status().isForbidden());

            mockMvc.perform(get("/api/v1/caregivers/me")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());

            mockMvc.perform(patch("/api/v1/caregivers/" + anaCaregiverId)
                            .header("Authorization", "Bearer " + token)
                            .contentType(APPLICATION_JSON)
                            .content("""
                                    {"displayName": "Hijack", "phoneNumber": "+351910000098", "coarseLocation": "Porto"}
                                    """))
                    .andExpect(status().isForbidden());

            mockMvc.perform(post("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts")
                            .header("Authorization", "Bearer " + token)
                            .contentType(APPLICATION_JSON)
                            .content("""
                                    {"displayName": "Intruder", "phoneNumber": "+351910000097"}
                                    """))
                    .andExpect(status().isForbidden());

            mockMvc.perform(delete("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts/" + anaContactId)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }

        assertThat(caregiverRepository.count()).isEqualTo(1);
        assertThat(emergencyContactRepository.count()).isEqualTo(1);
    }

    @Test
    void caregiverCannotSetUpAnotherCaregiversProfileOrContacts() throws Exception {
        String anaToken = registerAndLogin("ana.target@example.com", UserRole.CAREGIVER);
        String anaCaregiverId = createBasicProfile(anaToken);
        String anaContactId = createEmergencyContact(anaToken, anaCaregiverId);

        String brunoToken = registerAndLogin("bruno.other@example.com", UserRole.CAREGIVER);
        createBasicProfile(brunoToken);

        mockMvc.perform(post("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Intruder", "phoneNumber": "+351910000096"}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/caregivers/" + anaCaregiverId)
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Hijack", "phoneNumber": "+351910000095", "coarseLocation": "Matosinhos"}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/caregivers/" + anaCaregiverId + "/emergency-contacts/" + anaContactId)
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Duplicate", "phoneNumber": "+351910000094", "coarseLocation": "Matosinhos"}
                                """))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(org.hamcrest.Matchers.not(anaCaregiverId)));

        assertThat(emergencyContactRepository.count()).isEqualTo(1);
    }

    @Test
    void assistedSetupEndpointsRejectUnauthenticatedCallsAndClinicalOrUnknownFields() throws Exception {
        String token = registerAndLogin("carla.us27@example.com", UserRole.CAREGIVER);
        String caregiverId = createBasicProfile(token);

        mockMvc.perform(post("/api/v1/caregivers"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "João", "phoneNumber": "+351912345679"}
                                """))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Carla",
                                  "phoneNumber": "+351912345678",
                                  "coarseLocation": "Porto",
                                  "homeAddress": "Rua das Flores 123"
                                }
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "João",
                                  "phoneNumber": "+351912345679",
                                  "clinicalNotes": "diabetes"
                                }
                                """))
                .andExpect(status().isBadRequest());

        assertThat(emergencyContactRepository.count()).isZero();
    }

    private String createBasicProfile(String token) throws Exception {
        String body = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Cuidador", "phoneNumber": "+351910000000", "coarseLocation": "Boavista"}
                                """))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String createEmergencyContact(String token, String caregiverId) throws Exception {
        String body = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Rita", "phoneNumber": "+351910000007", "relationship": "Prima"}
                                """))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String registerAndLogin(String email, UserRole role) throws Exception {
        userRepository.save(new User(email, passwordEncoder.encode("password"), role));

        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("token").asText();
    }

    private Set<String> fieldNames(JsonNode node) {
        Set<String> names = new HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
