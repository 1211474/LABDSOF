package pt.isep.careplatform.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.config.ExternalDataProperties;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.integration.external.ExternalServiceRecord;
import pt.isep.careplatform.integration.external.ExternalServiceRecordMapper;
import pt.isep.careplatform.integration.external.ExternalServiceRegistryClient;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Upserts {@link SupportService} rows from the configured external registry (US40). Scoped to
 * one dedicated, unverified {@link Organisation} so a sync run can never create, update or
 * overwrite a real provider's data — only rows under that organisation are ever touched.
 * <p>
 * Failures degrade gracefully (ADR-011): an unreachable or misconfigured source, or a single
 * malformed record, is logged and skipped. It never throws out of {@link #syncDue()}, so a
 * scheduled run can never affect request-handling threads or existing search results.
 */
@Service
public class ExternalServiceSyncService {

    private static final Logger LOGGER = LoggerFactory.getLogger(ExternalServiceSyncService.class);

    private final ExternalServiceRegistryClient client;
    private final ExternalServiceRecordMapper mapper;
    private final SupportServiceRepository supportServiceRepository;
    private final OrganisationRepository organisationRepository;
    private final ExternalDataProperties properties;

    public ExternalServiceSyncService(
            ExternalServiceRegistryClient client,
            ExternalServiceRecordMapper mapper,
            SupportServiceRepository supportServiceRepository,
            OrganisationRepository organisationRepository,
            ExternalDataProperties properties
    ) {
        this.client = client;
        this.mapper = mapper;
        this.supportServiceRepository = supportServiceRepository;
        this.organisationRepository = organisationRepository;
        this.properties = properties;
    }

    @Transactional
    public int syncDue() {
        if (!properties.isConfigured()) {
            LOGGER.debug("External data sync skipped: not configured");
            return 0;
        }

        Optional<Organisation> organisation = organisationRepository.findById(properties.organisationId());
        if (organisation.isEmpty()) {
            LOGGER.warn("External data sync skipped: organisation {} not found", properties.organisationId());
            return 0;
        }

        List<Map<String, Object>> records;
        try {
            records = client.fetchRecords();
        } catch (RuntimeException exception) {
            LOGGER.warn("External data sync skipped: fetch failed ({})", exception.getMessage());
            return 0;
        }

        int applied = 0;
        for (Map<String, Object> raw : records) {
            if (applyRecord(organisation.get(), raw)) {
                applied++;
            }
        }
        return applied;
    }

    private boolean applyRecord(Organisation organisation, Map<String, Object> raw) {
        try {
            Optional<ExternalServiceRecord> mapped = mapper.map(raw);
            if (mapped.isEmpty()) {
                return false;
            }
            upsert(organisation, mapped.get());
            return true;
        } catch (RuntimeException exception) {
            LOGGER.warn("Skipping external record due to error: {}", exception.getMessage());
            return false;
        }
    }

    private void upsert(Organisation organisation, ExternalServiceRecord record) {
        SupportService service = supportServiceRepository
                .findByOrganisationIdAndExternalId(organisation.getId(), record.externalId())
                .orElse(null);

        if (service == null) {
            service = new SupportService(
                    organisation,
                    record.name(),
                    properties.serviceType(),
                    record.coarseLocation(),
                    record.operatingHours(),
                    ServiceStatus.UNKNOWN,
                    record.contactPhone(),
                    record.externalId()
            );
        } else {
            service.applyExternalUpdate(
                    record.name(), record.coarseLocation(), record.operatingHours(), record.contactPhone());
        }

        supportServiceRepository.save(service);
    }
}
