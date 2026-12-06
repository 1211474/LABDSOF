package pt.isep.careplatform.integration.external;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import pt.isep.careplatform.config.ExternalDataProperties;
import pt.isep.careplatform.integration.external.CkanModels.CkanResponse;

import java.util.List;
import java.util.Map;

/**
 * Calls a CKAN {@code datastore_search} endpoint (dados.gov.pt or any other CKAN-based open
 * data portal — US39/ADR-013). One client, many datasets: which resource is queried is entirely
 * driven by {@link ExternalDataProperties#resourceId()}, not hardcoded here.
 */
@Component
public class CkanServiceRegistryClient implements ExternalServiceRegistryClient {

    private static final Logger LOGGER = LoggerFactory.getLogger(CkanServiceRegistryClient.class);

    private final RestClient externalDataRestClient;
    private final ExternalDataProperties properties;

    public CkanServiceRegistryClient(RestClient externalDataRestClient, ExternalDataProperties properties) {
        this.externalDataRestClient = externalDataRestClient;
        this.properties = properties;
    }

    @Override
    public List<Map<String, Object>> fetchRecords() {
        CkanResponse response;
        try {
            response = externalDataRestClient.get()
                    .uri("/api/3/action/datastore_search?resource_id={resourceId}&limit={limit}",
                            properties.resourceId(), properties.rows())
                    .retrieve()
                    .body(CkanResponse.class);
        } catch (RestClientException exception) {
            LOGGER.warn("External data fetch failed ({})", exception.getClass().getSimpleName());
            throw new ExternalDataFetchException("CKAN request failed", exception);
        }

        if (response == null || !response.success() || response.result() == null) {
            throw new ExternalDataFetchException("CKAN response was not successful");
        }

        List<Map<String, Object>> records = response.result().records();
        return records == null ? List.of() : records;
    }
}
