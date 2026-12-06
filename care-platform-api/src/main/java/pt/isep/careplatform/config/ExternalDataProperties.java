package pt.isep.careplatform.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import pt.isep.careplatform.entity.ServiceType;

import java.util.UUID;

/**
 * Configuration for the US40 external data source sync (ADR-013). The CKAN resource id and the
 * field-name mapping are deliberately configuration, not code: the live dados.gov.pt catalogue's
 * schema is outside this project's control and may need adjusting without a redeploy of logic.
 * An empty {@code resourceId} (the default) leaves the sync a documented no-op, the same way an
 * empty {@code LLM_API_KEY} leaves the Gemini integration disabled without breaking anything.
 */
@ConfigurationProperties(prefix = "care-platform.external-data")
public record ExternalDataProperties(
        boolean enabled,
        String baseUrl,
        String resourceId,
        UUID organisationId,
        ServiceType serviceType,
        String defaultCoarseLocation,
        long pollMs,
        int timeoutMs,
        int rows,
        String idField,
        String nameField,
        String locationField,
        String hoursField,
        String phoneField
) {

    public ExternalDataProperties {
        baseUrl = baseUrl == null ? "" : baseUrl;
        resourceId = resourceId == null ? "" : resourceId;
        defaultCoarseLocation = blankToDefault(defaultCoarseLocation, "Porto");
        serviceType = serviceType == null ? ServiceType.PHARMACY : serviceType;
        idField = blankToDefault(idField, "_id");
        nameField = blankToDefault(nameField, "nome");
        locationField = blankToDefault(locationField, "concelho");
        hoursField = blankToDefault(hoursField, "horario");
        phoneField = blankToDefault(phoneField, "telefone");
        if (pollMs < 1) {
            pollMs = 3_600_000L;
        }
        if (timeoutMs < 1) {
            timeoutMs = 5_000;
        }
        if (rows < 1) {
            rows = 200;
        }
    }

    public boolean isConfigured() {
        return enabled && !baseUrl.isBlank() && !resourceId.isBlank();
    }

    private static String blankToDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value;
    }
}
