package pt.isep.careplatform.service;

import org.junit.jupiter.api.Test;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class ServiceResponseMapperTest {

    private static final Duration VALIDITY = Duration.ofDays(30);

    private final CommunityReportSummaries communityReports = mock(CommunityReportSummaries.class);

    private final SupportService service = new SupportService(
            new Organisation("Test Pharmacy", true), "Test Pharmacy", ServiceType.PHARMACY, "Boavista",
            "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000");

    @Test
    void informationExpiresOnlyAfterTheValidityPeriodHasPassed() {
        Instant validUntil = service.getLastUpdated().plus(VALIDITY);

        assertEquals(validUntil, mapperAt(validUntil).toResponse(service).validUntil());
        assertFalse(mapperAt(validUntil).toResponse(service).expired());
        assertTrue(mapperAt(validUntil.plusMillis(1)).toResponse(service).expired());
    }

    @Test
    void theProviderValidityPeriodReplacesTheDefaultUntilAnExternalUpdate() {
        Instant validUntil = service.getLastUpdated().plus(Duration.ofHours(2));
        service.updateStatus(ServiceStatus.CLOSED, "09:00 - 18:00", null, validUntil);

        assertEquals(validUntil, mapperAt(validUntil).toResponse(service).validUntil());
        assertFalse(mapperAt(validUntil).toResponse(service).expired());
        assertTrue(mapperAt(validUntil.plusMillis(1)).toResponse(service).expired());

        service.applyExternalUpdate("Test Pharmacy", "Boavista", "09:00 - 18:00", "+351220000000");
        assertEquals(service.getLastUpdated().plus(VALIDITY),
                mapperAt(validUntil).toResponse(service).validUntil());
    }

    @Test
    void rejectsAValidityPeriodThatIsNotPositive() {
        assertThrows(IllegalArgumentException.class,
                () -> new ServiceResponseMapper(Clock.systemUTC(), Duration.ZERO, communityReports));
        assertThrows(IllegalArgumentException.class,
                () -> new ServiceResponseMapper(Clock.systemUTC(), Duration.ofDays(-1), communityReports));
    }

    private ServiceResponseMapper mapperAt(Instant now) {
        return new ServiceResponseMapper(Clock.fixed(now, ZoneOffset.UTC), VALIDITY, communityReports);
    }
}
