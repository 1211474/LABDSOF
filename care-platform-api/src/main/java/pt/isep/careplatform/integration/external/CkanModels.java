package pt.isep.careplatform.integration.external;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;
import java.util.Map;

/**
 * Shape of a CKAN {@code datastore_search} response — the REST contract shared by dados.gov.pt
 * and other CKAN-based open data portals (ADR-013), regardless of which agency published the
 * underlying resource. Real CKAN responses carry many more fields than we read (e.g. {@code
 * help}, {@code result.fields}, {@code result.total}, {@code result._links}); both records
 * ignore unknown properties rather than failing on them, since this app otherwise runs with
 * strict Jackson deserialization ({@code fail-on-unknown-properties: true}).
 */
final class CkanModels {

    private CkanModels() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record CkanResponse(boolean success, CkanResult result) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record CkanResult(List<Map<String, Object>> records) {
    }
}
