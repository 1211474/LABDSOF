package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.CaregiverReliedService;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;

import java.time.Instant;
import java.util.UUID;

/** A service in a caregiver's relied-on list (US32), with only the fields needed to plan an alternative. */
public record ReliedServiceResponse(
        UUID serviceId,
        String name,
        ServiceType type,
        String coarseLocation,
        ServiceStatus currentStatus,
        String contactPhone,
        boolean verified,
        String officialNotice,
        Instant lastUpdated,
        Instant validUntil,
        boolean expired,
        Instant reliedSince
) {

    public static ReliedServiceResponse from(CaregiverReliedService link, ServiceResponse service) {
        return new ReliedServiceResponse(
                service.id(),
                service.name(),
                service.type(),
                service.coarseLocation(),
                service.currentStatus(),
                service.contactPhone(),
                service.verified(),
                service.officialNotice(),
                service.lastUpdated(),
                service.validUntil(),
                service.expired(),
                link.getCreatedAt()
        );
    }
}
