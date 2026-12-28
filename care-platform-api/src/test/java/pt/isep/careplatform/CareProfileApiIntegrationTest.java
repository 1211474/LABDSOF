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
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.CareRecipient;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * US34 - Data minimisation: no mandatory medical documents, care needs expressed
 * as coarse non-sensitive tags only, and the caregiver profile API never accepts
 * or exposes fields beyond that minimal contract.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CareProfileApiIntegrationTest {

    private static final Set<String> NON_SENSITIVE_ACCESSIBILITY_TAGS = Set.of(
            "WHEELCHAIR_ACCESSIBLE", "HEARING_ASSISTANCE", "VISUAL_ASSISTANCE",
            "MOBILITY_ASSISTANCE", "COGNITIVE_ASSISTANCE"
    );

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
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        emergencyContactRepository.deleteAll();
        careRecipientRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void accessibilityTagEnumExposesOnlyTheApprovedNonSensitiveCategories() {
        Set<String> actual = java.util.Arrays.stream(AccessibilityTag.values())
                .map(Enum::name)
                .collect(Collectors.toUnmodifiableSet());

        assertThat(actual).isEqualTo(NON_SENSITIVE_ACCESSIBILITY_TAGS);
    }

    @Test
    void createsCaregiverProfileAndRecipientWithOnlyCoarseAccessibilityTags() throws Exception {
        String token = registerAndLogin("ana@example.com");
        String caregiverId = createCaregiverProfile(token);

        String response = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Mãe",
                                  "coarseAccessibilityTags": ["wheelchair_accessible", "hearing_assistance"]
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode body = objectMapper.readTree(response);
        assertThat(fieldNames(body)).containsExactlyInAnyOrder("id", "displayName", "coarseAccessibilityTags");
        assertThat(careRecipientRepository.count()).isEqualTo(1);
    }

    @Test
    void rejectsCareNeedsExpressedAsFreeTextOrDiagnosisInsteadOfApprovedTags() throws Exception {
        String token = registerAndLogin("bruno@example.com");
        String caregiverId = createCaregiverProfile(token);

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Pai",
                                  "coarseAccessibilityTags": ["type_2_diabetes"]
                                }
                                """))
                .andExpect(status().isBadRequest());

        assertThat(careRecipientRepository.count()).isZero();
    }

    @Test
    void rejectsUnexpectedFieldsSuchAsMedicalDocumentsOnRecipientPayload() throws Exception {
        String token = registerAndLogin("carla@example.com");
        String caregiverId = createCaregiverProfile(token);

        mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Avó",
                                  "coarseAccessibilityTags": ["mobility_assistance"],
                                  "medicalDocumentUrl": "https://example.com/report.pdf"
                                }
                                """))
                .andExpect(status().isBadRequest());

        assertThat(careRecipientRepository.count()).isZero();
    }

    @Test
    void rejectsUnexpectedFieldsOnCaregiverProfilePayload() throws Exception {
        String token = registerAndLogin("duarte@example.com");

        mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Duarte",
                                  "phoneNumber": "+351910000005",
                                  "coarseLocation": "Boavista",
                                  "diagnosisNotes": "n/a"
                                }
                                """))
                .andExpect(status().isBadRequest());

        assertThat(caregiverRepository.count()).isZero();
    }

    @Test
    void emergencyContactResponseExposesOnlyWhatIsNeededToContactTheBackupContact() throws Exception {
        String token = registerAndLogin("eva@example.com");
        String caregiverId = createCaregiverProfile(token);

        String response = mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/emergency-contacts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Rita",
                                  "phoneNumber": "+351910000006",
                                  "relationship": "Irmã"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode body = objectMapper.readTree(response);
        assertThat(fieldNames(body))
                .containsExactlyInAnyOrder("id", "displayName", "phoneNumber", "relationship", "email");
    }

    @Test
    void caregiverCanManageTheFullRecipientAndContactLifecycle() throws Exception {
        String token = registerAndLogin("filomena@example.com");
        String caregiverId = createCaregiverProfile(token);

        String recipientId = objectMapper.readTree(
                mockMvc.perform(post("/api/v1/caregivers/" + caregiverId + "/recipients")
                                .header("Authorization", "Bearer " + token)
                                .contentType(APPLICATION_JSON)
                                .content("""
                                        {"displayName": "Tio", "coarseAccessibilityTags": ["visual_assistance"]}
                                        """))
                        .andExpect(status().isCreated())
                        .andReturn().getResponse().getContentAsString()
        ).get("id").asText();

        mockMvc.perform(patch("/api/v1/caregivers/" + caregiverId + "/recipients/" + recipientId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Tio João", "coarseAccessibilityTags": ["cognitive_assistance"]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Tio João"))
                .andExpect(jsonPath("$.coarseAccessibilityTags[0]").value("cognitive_assistance"));

        mockMvc.perform(delete("/api/v1/caregivers/" + caregiverId + "/recipients/" + recipientId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        assertThat(careRecipientRepository.count()).isZero();

        mockMvc.perform(get("/api/v1/caregivers/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipients").isEmpty());
    }

    @Test
    void caregiverCannotAccessAnotherCaregiversRecipientOrContact() throws Exception {
        String anaToken = registerAndLogin("ana2@example.com");
        String anaCaregiverId = createCaregiverProfile(anaToken);
        Caregiver anaCaregiver = caregiverRepository.findById(UUID.fromString(anaCaregiverId)).orElseThrow();
        CareRecipient anaRecipient = careRecipientRepository.save(
                new CareRecipient(anaCaregiver, "Mãe", Set.of(AccessibilityTag.WHEELCHAIR_ACCESSIBLE)));
        EmergencyContact anaContact = emergencyContactRepository.save(
                new EmergencyContact(anaCaregiver, "Rita", "+351910000007", "Prima"));

        String brunoToken = registerAndLogin("bruno2@example.com");
        String brunoCaregiverId = createCaregiverProfile(brunoToken);

        mockMvc.perform(patch("/api/v1/caregivers/" + brunoCaregiverId + "/recipients/" + anaRecipient.getId())
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Hijacked", "coarseAccessibilityTags": []}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/caregivers/" + brunoCaregiverId + "/emergency-contacts/" + anaContact.getId())
                        .header("Authorization", "Bearer " + brunoToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/caregivers/" + anaCaregiverId)
                        .header("Authorization", "Bearer " + brunoToken)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"displayName": "Hijacked", "phoneNumber": "+351910000008", "coarseLocation": "Campanhã"}
                                """))
                .andExpect(status().isForbidden());
    }

    private String createCaregiverProfile(String token) throws Exception {
        String body = mockMvc.perform(post("/api/v1/caregivers")
                        .header("Authorization", "Bearer " + token)
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "Cuidador",
                                  "phoneNumber": "+351910000000",
                                  "coarseLocation": "Boavista"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("id").asText();
    }

    private String registerAndLogin(String email) throws Exception {
        userRepository.save(new User(email, passwordEncoder.encode("password"), UserRole.CAREGIVER));

        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("token").asText();
    }

    private Set<String> fieldNames(JsonNode node) {
        Set<String> names = new java.util.HashSet<>();
        node.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
