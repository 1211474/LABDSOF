package pt.isep.careplatform.integration.external;

import java.util.List;
import java.util.Map;

/**
 * Fetches raw records from the configured external data source (US40). Records are returned as
 * a generic property bag rather than a fixed-shape DTO: the live catalogue's column names are
 * configuration (see {@link pt.isep.careplatform.config.ExternalDataProperties}), not a contract
 * this client hardcodes.
 */
public interface ExternalServiceRegistryClient {

    List<Map<String, Object>> fetchRecords();
}
