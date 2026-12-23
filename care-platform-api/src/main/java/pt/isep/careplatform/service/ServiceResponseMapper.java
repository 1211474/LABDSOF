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
 * until the date the provider set for the update (US23) or, when there is none, for a configured
 * period after its last update.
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
        Instant validUntil = validUntil(service);
        return ServiceResponse.from(service, validUntil, clock.instant().isAfter(validUntil));
    }

    /** The end of the period that applies now, whether the provider set it or it is the default. */
    public Instant validUntil(SupportService service) {
        return service.getValidUntil() != null
                ? service.getValidUntil()
                : service.getLastUpdated().plus(validity);
    }
}
