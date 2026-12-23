package pt.isep.careplatform;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.CareRecipient;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CareProfileAccessGrantRepository;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.http.HttpMethod.DELETE;
import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.PATCH;
import static org.springframework.http.HttpMethod.POST;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** US26 - A caregiver gives family members access to their care profile. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:profile-access;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CareProfileAccessApiIntegrationTest {

    private static final String ANA = "ana@example.com";
    private static final String RITA = "rita@example.com";
    private static final String BRUNO = "bruno@example.com";
    private static final String PROFILE = """
            {"displayName":"Ana Lopes","phoneNumber":"+351 912 345 678","coarseLocation":"Paranhos"}
            """;
    private static final String RECIPIENT = """
            {"displayName":"Tia Rosa","coarseAccessibilityTags":["hearing_assistance"]}
            """;
    private static final String CONTACT = """
            {"displayName":"Carlos","phoneNumber":"+351910000009"}
            """;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CaregiverRepository caregiverRepository;
    @Autowired
    private CareRecipientRepository recipientRepository;
    @Autowired
    private EmergencyContactRepository contactRepository;
    @Autowired
    private CareProfileAccessGrantRepository grantRepository;
    @Autowired
    private SupportRequestRepository supportRequestRepository;
    @Autowired
    private NotificationOutboxRepository outboxRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private UUID anaId;
    private UUID anaRecipientId;
    private UUID anaContactId;
    private UUID brunoId;
    private UUID brunoRecipientId;
    private UUID brunoContactId;

    @BeforeEach
    void setUp() {
        outboxRepository.deleteAll();
        supportRequestRepository.deleteAll();
        contactRepository.deleteAll();
        recipientRepository.deleteAll();
        caregiverRepository.deleteAll();
        userRepository.deleteAll();

        Caregiver ana = caregiver(ANA, "Ana");
        anaId = ana.getId();
        anaRecipientId = recipientRepository.save(
                new CareRecipient(ana, "Mãe", Set.of(AccessibilityTag.WHEELCHAIR_ACCESSIBLE))).getId();
        anaContactId = contactRepository.save(new EmergencyContact(ana, "João", "+351910000002", "Irmão")).getId();
        Caregiver bruno = caregiver(BRUNO, "Bruno");
        brunoId = bruno.getId();
        brunoRecipientId = recipientRepository.save(new CareRecipient(bruno, "Pai", Set.of())).getId();
        brunoContactId = contactRepository.save(new EmergencyContact(bruno, "Inês", "+351910000004", null)).getId();
        // Rita has an account but no care profile of her own.
        user(RITA, UserRole.CAREGIVER);
        user("sofia@example.com", UserRole.PROVIDER);
    }

    @Test
    void caregiverGrantsAccessAndTheFamilyMemberOpensTheProfile() throws Exception {
        call(RITA, GET, path(anaId)).andExpect(status().isForbidden());

        grant(ANA, "Rita@Example.com").andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$.email").value(RITA))
                .andExpect(jsonPath("$.createdAt").isNotEmpty());

        call(ANA, GET, path(anaId) + "/access-grants").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].email").value(RITA));
        call(RITA, GET, "/api/v1/caregivers/shared-with-me").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].length()").value(2))
                .andExpect(jsonPath("$[0].id").value(anaId.toString()))
                .andExpect(jsonPath("$[0].displayName").value("Ana"));
        call(RITA, GET, path(anaId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Ana"))
                .andExpect(jsonPath("$.recipients[0].displayName").value("Mãe"))
                .andExpect(jsonPath("$.emergencyContacts[0].displayName").value("João"));
        // The family member still has no profile of their own.
        call(RITA, GET, "/api/v1/caregivers/me").andExpect(status().isNotFound());
    }

    @Test
    void familyMemberEditsProfileRecipientsAndContacts() throws Exception {
        grant(ANA, RITA).andExpect(status().isCreated());

        call(RITA, PATCH, path(anaId), PROFILE).andExpect(status().isOk());
        String recipientId = idOf(call(RITA, POST, path(anaId) + "/recipients", RECIPIENT)
                .andExpect(status().isCreated()));
        call(RITA, PATCH, path(anaId) + "/recipients/" + anaRecipientId, RECIPIENT).andExpect(status().isOk());
        call(RITA, DELETE, path(anaId) + "/recipients/" + recipientId).andExpect(status().isNoContent());
        String contactId = idOf(call(RITA, POST, path(anaId) + "/emergency-contacts", CONTACT)
                .andExpect(status().isCreated()));
        call(RITA, PATCH, path(anaId) + "/emergency-contacts/" + anaContactId, CONTACT).andExpect(status().isOk());
        call(RITA, DELETE, path(anaId) + "/emergency-contacts/" + contactId).andExpect(status().isNoContent());

        call(ANA, GET, "/api/v1/caregivers/me").andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Ana Lopes"))
                .andExpect(jsonPath("$.coarseLocation").value("Paranhos"))
                .andExpect(jsonPath("$.recipients.length()").value(1))
                .andExpect(jsonPath("$.recipients[0].displayName").value("Tia Rosa"))
                .andExpect(jsonPath("$.emergencyContacts.length()").value(1))
                .andExpect(jsonPath("$.emergencyContacts[0].displayName").value("Carlos"));
    }

    @Test
    void familyMemberCannotManageAccess() throws Exception {
        String grantId = idOf(grant(ANA, RITA).andExpect(status().isCreated()));

        call(RITA, GET, path(anaId) + "/access-grants").andExpect(status().isForbidden());
        call(RITA, POST, path(anaId) + "/access-grants", emailBody(BRUNO)).andExpect(status().isForbidden());
        call(RITA, DELETE, path(anaId) + "/access-grants/" + grantId).andExpect(status().isForbidden());
        assertThat(grantRepository.count()).isEqualTo(1);
    }

    @Test
    void familyMemberCannotSeeOrCreateSupportRequests() throws Exception {
        grant(ANA, RITA).andExpect(status().isCreated());
        grant(ANA, BRUNO).andExpect(status().isCreated());
        String requestId = idOf(supportRequest(ANA, anaContactId).andExpect(status().isCreated()));

        call(RITA, GET, "/api/v1/support-requests/" + requestId).andExpect(status().isNotFound());
        call(RITA, GET, "/api/v1/support-requests").andExpect(status().isForbidden());
        supportRequest(RITA, anaContactId).andExpect(status().isForbidden());
        // Bruno has his own profile, and still cannot use Ana's contacts or see her requests.
        supportRequest(BRUNO, anaContactId).andExpect(status().isNotFound());
        call(BRUNO, GET, "/api/v1/support-requests").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        assertThat(supportRequestRepository.count()).isEqualTo(1);
    }

    @Test
    void everyProfileEndpointIsForbiddenWithoutAGrantAndAgainAfterItIsRevoked() throws Exception {
        assertNoAccess(RITA);

        String grantId = idOf(grant(ANA, RITA).andExpect(status().isCreated()));
        call(RITA, GET, path(anaId)).andExpect(status().isOk());
        call(ANA, DELETE, path(anaId) + "/access-grants/" + grantId).andExpect(status().isNoContent());

        assertNoAccess(RITA);
        call(RITA, GET, "/api/v1/caregivers/shared-with-me").andExpect(jsonPath("$.length()").value(0));
        // Access can be given again.
        grant(ANA, RITA).andExpect(status().isCreated());
        call(RITA, GET, path(anaId)).andExpect(status().isOk());
    }

    @Test
    void accessToOneProfileDoesNotReachAnother() throws Exception {
        grant(ANA, RITA).andExpect(status().isCreated());

        call(RITA, GET, path(brunoId)).andExpect(status().isForbidden());
        // Bruno's records cannot be reached through Ana's profile either.
        call(RITA, PATCH, path(anaId) + "/recipients/" + brunoRecipientId, RECIPIENT).andExpect(status().isForbidden());
        call(RITA, DELETE, path(anaId) + "/recipients/" + brunoRecipientId).andExpect(status().isForbidden());
        call(RITA, PATCH, path(anaId) + "/emergency-contacts/" + brunoContactId, CONTACT)
                .andExpect(status().isForbidden());
        call(RITA, DELETE, path(anaId) + "/emergency-contacts/" + brunoContactId).andExpect(status().isForbidden());
        // Granting is one way: Ana does not gain access to Rita's or Bruno's data.
        call(ANA, GET, "/api/v1/caregivers/shared-with-me").andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void caregiverCannotRevokeAGrantOfAnotherProfile() throws Exception {
        String brunoGrant = idOf(call(BRUNO, POST, path(brunoId) + "/access-grants", emailBody(RITA))
                .andExpect(status().isCreated()));

        call(ANA, DELETE, path(anaId) + "/access-grants/" + brunoGrant).andExpect(status().isNotFound());
        call(ANA, DELETE, path(brunoId) + "/access-grants/" + brunoGrant).andExpect(status().isForbidden());
        call(ANA, GET, path(brunoId) + "/access-grants").andExpect(status().isForbidden());
        call(ANA, POST, path(brunoId) + "/access-grants", emailBody(ANA)).andExpect(status().isForbidden());
        call(RITA, GET, path(brunoId)).andExpect(status().isOk());
    }

    @Test
    void grantingNeverRevealsWhetherAnAccountExists() throws Exception {
        for (String email : new String[]{RITA, "sofia@example.com", "nobody@example.com"}) {
            grant(ANA, email).andExpect(status().isCreated())
                    .andExpect(jsonPath("$.length()").value(3))
                    .andExpect(jsonPath("$.email").value(email));
        }
        // An account that is not a caregiver's gains nothing.
        call("sofia@example.com", GET, path(anaId)).andExpect(status().isForbidden());
    }

    @Test
    void rejectsOwnRepeatedAndInvalidEmails() throws Exception {
        grant(ANA, "ANA@example.com").andExpect(status().isBadRequest());
        grant(ANA, "not-an-email").andExpect(status().isBadRequest());
        grant(ANA, "").andExpect(status().isBadRequest());
        grant(ANA, RITA).andExpect(status().isCreated());
        grant(ANA, "RITA@example.com").andExpect(status().isConflict());
        assertThat(grantRepository.count()).isEqualTo(1);
    }

    @Test
    void requiresAuthenticationAndACaregiverAccount() throws Exception {
        String[][] endpoints = {
                {"GET", "/api/v1/caregivers/shared-with-me"},
                {"GET", path(anaId)},
                {"GET", path(anaId) + "/access-grants"},
                {"POST", path(anaId) + "/access-grants"},
                {"DELETE", path(anaId) + "/access-grants/" + UUID.randomUUID()}
        };
        for (String[] endpoint : endpoints) {
            HttpMethod method = HttpMethod.valueOf(endpoint[0]);
            mockMvc.perform(request(method, endpoint[1]).contentType(APPLICATION_JSON).content(emailBody(RITA)))
                    .andExpect(status().isUnauthorized());
            call("sofia@example.com", method, endpoint[1], emailBody(RITA)).andExpect(status().isForbidden());
        }
    }

    @Test
    void removingAContactUsedByASupportRequestFailsTheSameWayForBoth() throws Exception {
        grant(ANA, RITA).andExpect(status().isCreated());
        supportRequest(ANA, anaContactId).andExpect(status().isCreated());
        String contact = path(anaId) + "/emergency-contacts/" + anaContactId;

        Throwable forOwner = catchThrowable(() -> call(ANA, DELETE, contact));
        Throwable forFamily = catchThrowable(() -> call(RITA, DELETE, contact));

        assertThat(forOwner).isNotNull();
        assertThat(forFamily).isNotNull();
        assertThat(forFamily.getCause()).hasSameClassAs(forOwner.getCause());
        assertThat(contactRepository.existsById(anaContactId)).isTrue();
    }

    private void assertNoAccess(String email) throws Exception {
        String profile = path(anaId);
        call(email, GET, profile).andExpect(status().isForbidden());
        call(email, PATCH, profile, PROFILE).andExpect(status().isForbidden());
        call(email, POST, profile + "/recipients", RECIPIENT).andExpect(status().isForbidden());
        call(email, PATCH, profile + "/recipients/" + anaRecipientId, RECIPIENT).andExpect(status().isForbidden());
        call(email, DELETE, profile + "/recipients/" + anaRecipientId).andExpect(status().isForbidden());
        call(email, POST, profile + "/emergency-contacts", CONTACT).andExpect(status().isForbidden());
        call(email, PATCH, profile + "/emergency-contacts/" + anaContactId, CONTACT).andExpect(status().isForbidden());
        call(email, DELETE, profile + "/emergency-contacts/" + anaContactId).andExpect(status().isForbidden());
        call(email, GET, profile + "/access-grants").andExpect(status().isForbidden());
        call(email, POST, profile + "/access-grants", emailBody(email)).andExpect(status().isForbidden());
    }

    private Caregiver caregiver(String email, String name) {
        return caregiverRepository.save(
                new Caregiver(user(email, UserRole.CAREGIVER), name, "+351910000001", "Boavista"));
    }

    private User user(String email, UserRole role) {
        return userRepository.save(new User(email, passwordEncoder.encode("password"), role));
    }

    private static String path(UUID caregiverId) {
        return "/api/v1/caregivers/" + caregiverId;
    }

    private static String emailBody(String email) {
        return "{\"email\":\"" + email + "\"}";
    }

    private ResultActions grant(String owner, String email) throws Exception {
        return call(owner, POST, path(anaId) + "/access-grants", emailBody(email));
    }

    private ResultActions supportRequest(String email, UUID contactId) throws Exception {
        return call(email, POST, "/api/v1/support-requests", """
                {"recipientContactId":"%s","taskCategory":"TRANSPORT","coarseLocation":"Boavista",
                 "neededAt":"2999-01-01T10:00:00Z"}
                """.formatted(contactId));
    }

    private ResultActions call(String email, HttpMethod method, String path) throws Exception {
        return call(email, method, path, null);
    }

    private ResultActions call(String email, HttpMethod method, String path, String body) throws Exception {
        MockHttpServletRequestBuilder request = request(method, path)
                .header("Authorization", "Bearer " + tokenFor(email));
        return mockMvc.perform(body == null ? request : request.contentType(APPLICATION_JSON).content(body));
    }

    private String idOf(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asText();
    }

    private String tokenFor(String email) throws Exception {
        return objectMapper.readTree(mockMvc.perform(request(POST, "/api/v1/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"password\"}".formatted(email)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("token").asText();
    }
}
