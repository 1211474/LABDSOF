package pt.isep.careplatform;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import pt.isep.careplatform.dto.RemovableServiceField;
import pt.isep.careplatform.dto.ServiceStatusUpdateRequest;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.ServiceAuditEntryRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.service.ProviderServiceStatusService;

import java.time.Instant;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:audit-atomicity;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class ServiceAuditAtomicityIntegrationTest {

    @MockBean
    private ServiceAuditEntryRepository auditRepository;
    @Autowired
    private ProviderServiceStatusService providerServiceStatusService;
    @Autowired
    private SupportServiceRepository supportServiceRepository;
    @Autowired
    private OrganisationRepository organisationRepository;
    @Autowired
    private UserRepository userRepository;

    @Test
    void serviceChangeIsRolledBackWhenItCannotBeAudited() {
        Organisation organisation = organisationRepository.save(new Organisation("Test Pharmacy", true));
        userRepository.save(new User("provider@example.com", "hash", UserRole.PROVIDER, organisation));
        SupportService service = supportServiceRepository.save(new SupportService(organisation, "Test Pharmacy",
                ServiceType.PHARMACY, "Boavista", "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000"));
        when(auditRepository.save(any())).thenThrow(new IllegalStateException("audit unavailable"));

        assertThrows(IllegalStateException.class, () -> providerServiceStatusService.updateStatus(
                service.getId(), "provider@example.com",
                new ServiceStatusUpdateRequest(ServiceStatus.CLOSED, "10:00 - 16:00", "Closed", null,
                        Instant.now().plusSeconds(3600), null)));

        SupportService stored = supportServiceRepository.findById(service.getId()).orElseThrow();
        assertEquals(ServiceStatus.OPEN, stored.getCurrentStatus());
        assertEquals("09:00 - 18:00", stored.getOperatingHours());

        assertThrows(IllegalStateException.class, () -> providerServiceStatusService.removeInformation(
                service.getId(), "provider@example.com",
                Set.of(RemovableServiceField.STATUS, RemovableServiceField.OPERATING_HOURS)));

        stored = supportServiceRepository.findById(service.getId()).orElseThrow();
        assertEquals(ServiceStatus.OPEN, stored.getCurrentStatus());
        assertEquals("09:00 - 18:00", stored.getOperatingHours());
        assertNull(stored.getValidUntil());
    }
}
