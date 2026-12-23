package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.dto.ServiceStatusUpdateRequest;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.SupportServiceRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ProviderServiceStatusServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-23T10:00:00Z");
    private static final String EMAIL = "provider@example.com";

    private final UUID serviceId = UUID.randomUUID();
    private SupportService supportService;
    private ProviderServiceStatusService service;

    @BeforeEach
    void setUp() {
        Organisation organisation = new Organisation("Test Pharmacy", true);
        ReflectionTestUtils.setField(organisation, "id", UUID.randomUUID());
        supportService = new SupportService(organisation, "Test Pharmacy", ServiceType.PHARMACY, "Boavista",
                "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000");

        UserRepository users = mock(UserRepository.class);
        SupportServiceRepository services = mock(SupportServiceRepository.class);
        when(users.findByEmailIgnoreCase(EMAIL))
                .thenReturn(Optional.of(new User(EMAIL, "hash", UserRole.PROVIDER, organisation)));
        when(services.findByIdForUpdate(serviceId)).thenReturn(Optional.of(supportService));

        Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
        service = new ProviderServiceStatusService(
                users, services, new ServiceResponseMapper(clock, Duration.ofDays(30)),
                mock(ServiceAuditRecorder.class), clock);
    }

    @Test
    void acceptsAPeriodThatEndsAfterNow() {
        Instant validUntil = NOW.plusSeconds(1);

        assertEquals(validUntil, update(validUntil).validUntil());
        assertEquals(validUntil, supportService.getValidUntil());
        assertEquals(ServiceStatus.CLOSED, supportService.getCurrentStatus());
    }

    @Test
    void storesTheMicrosecondPrecisionOfTheDatabase() {
        update(NOW.plusNanos(5_000_001_999L));

        assertEquals(NOW.plusNanos(5_000_001_000L), supportService.getValidUntil());
    }

    @Test
    void acceptsTheLastSupportedInstantAndRejectsLaterOnes() {
        Instant last = Instant.parse("9999-12-31T23:59:59.999999Z");

        assertEquals(last, update(last).validUntil());
        assertRejected(last.plusSeconds(1), "A data de validade é demasiado distante.");
        assertRejected(Instant.MAX, "A data de validade é demasiado distante.");
    }

    @Test
    void rejectsAPeriodThatIsMissingOrHasAlreadyEnded() {
        assertRejected(null, "Indique até quando esta informação é válida.");
        assertRejected(NOW.minusSeconds(1), "A data de validade tem de ser no futuro.");
        assertRejected(NOW, "A data de validade tem de ser no futuro.");
        assertRejected(NOW.plusNanos(1), "A data de validade tem de ser no futuro.");

        assertEquals(ServiceStatus.OPEN, supportService.getCurrentStatus());
        assertNull(supportService.getValidUntil());
    }

    private void assertRejected(Instant validUntil, String message) {
        assertEquals(message,
                assertThrows(InvalidValidityPeriodException.class, () -> update(validUntil)).getMessage());
    }

    private ServiceResponse update(Instant validUntil) {
        return service.updateStatus(serviceId, EMAIL,
                new ServiceStatusUpdateRequest(ServiceStatus.CLOSED, null, null, null, validUntil));
    }
}
