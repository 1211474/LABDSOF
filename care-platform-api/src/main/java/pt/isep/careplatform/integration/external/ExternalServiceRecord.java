package pt.isep.careplatform.integration.external;

/**
 * A validated, field-mapped external registry record, ready to upsert into
 * {@link pt.isep.careplatform.entity.SupportService} (US40).
 */
public record ExternalServiceRecord(
        String externalId,
        String name,
        String coarseLocation,
        String operatingHours,
        String contactPhone
) {
}
