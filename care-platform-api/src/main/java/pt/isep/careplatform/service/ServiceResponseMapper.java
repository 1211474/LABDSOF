package pt.isep.careplatform.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.entity.SupportService;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Builds service responses and decides whether the information has expired (US20): it is valid
 * for a configured period after its last update.
 */
@Component
public class ServiceResponseMapper {

    private final Clock clock;
    private final Duration validity;

    public ServiceResponseMapper(
            Clock clock,
            @Value("${care-platform.service-information.validity:30d}") Duration validity
    ) {
        if (validity.isNegative() || validity.isZero()) {
            throw new IllegalArgumentException("care-platform.service-information.validity must be positive");
        }
        this.clock = clock;
        this.validity = validity;
    }

    public ServiceResponse toResponse(SupportService service) {
        Instant validUntil = service.getLastUpdated().plus(validity);
        return ServiceResponse.from(service, validUntil, clock.instant().isAfter(validUntil));
    }
}
