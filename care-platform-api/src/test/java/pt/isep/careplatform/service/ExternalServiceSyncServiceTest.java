package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import pt.isep.careplatform.config.ExternalDataProperties;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.integration.external.ExternalDataFetchException;
import pt.isep.careplatform.integration.external.ExternalServiceRecord;
import pt.isep.careplatform.integration.external.ExternalServiceRecordMapper;
import pt.isep.careplatform.integration.external.ExternalServiceRegistryClient;
import pt.isep.careplatform.repository.OrganisationRepository;
import pt.isep.careplatform.repository.SupportServiceRepository;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExternalServiceSyncServiceTest {

    private static final UUID ORGANISATION_ID = UUID.randomUUID();

    @Mock
    private ExternalServiceRegistryClient client;

    @Mock
    private ExternalServiceRecordMapper mapper;

    @Mock
    private SupportServiceRepository supportServiceRepository;

    @Mock
    private OrganisationRepository organisationRepository;

    private Organisation organisation;

    @BeforeEach
    void setUp() {
        organisation = new Organisation("Registo Nacional de Farmácias — dados.gov.pt", false);
    }

    @Test
    void doesNothingWhenNotConfigured() {
        ExternalServiceSyncService syncService = syncServiceWith(notConfiguredProperties());

        int applied = syncService.syncDue();

        assertThat(applied).isZero();
        verify(client, never()).fetchRecords();
    }

    @Test
    void doesNothingWhenOrganisationIsMissing() {
        ExternalDataProperties properties = configuredProperties();
        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.empty());

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isZero();
        verify(client, never()).fetchRecords();
    }

    @Test
    void skipsSyncWhenTheFetchFails() {
        ExternalDataProperties properties = configuredProperties();
        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.of(organisation));
        when(client.fetchRecords()).thenThrow(new ExternalDataFetchException("source down"));

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isZero();
        verify(supportServiceRepository, never()).save(any());
    }

    @Test
    void createsANewServiceForAnUnseenExternalId() {
        ExternalDataProperties properties = configuredProperties();
        Map<String, Object> raw = Map.of("nome", "Farmácia Lemos");
        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.of(organisation));
        when(client.fetchRecords()).thenReturn(List.of(raw));
        when(mapper.map(raw)).thenReturn(Optional.of(
                new ExternalServiceRecord("ext-1", "Farmácia Lemos", "Porto", "09:00 - 19:00", "+351225000001")));
        when(supportServiceRepository.findByOrganisationIdAndExternalId(any(), eq("ext-1")))
                .thenReturn(Optional.empty());

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isEqualTo(1);
        verify(supportServiceRepository).save(argThat(service ->
                service != null
                        && "ext-1".equals(service.getExternalId())
                        && "Farmácia Lemos".equals(service.getName())
                        && service.getCurrentStatus() == ServiceStatus.UNKNOWN));
    }

    @Test
    void updatesAnExistingServiceWithTheSameExternalIdInsteadOfDuplicating() {
        ExternalDataProperties properties = configuredProperties();
        Map<String, Object> raw = Map.of("nome", "Farmácia Lemos");
        SupportService existing = new SupportService(
                organisation, "Farmácia Lemos (antigo nome)", ServiceType.PHARMACY, "Porto",
                "Horário não disponível — confirme por telefone", ServiceStatus.UNKNOWN,
                "+351225000000", "ext-1");

        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.of(organisation));
        when(client.fetchRecords()).thenReturn(List.of(raw));
        when(mapper.map(raw)).thenReturn(Optional.of(
                new ExternalServiceRecord("ext-1", "Farmácia Lemos", "Porto", "09:00 - 19:00", "+351225000001")));
        when(supportServiceRepository.findByOrganisationIdAndExternalId(any(), eq("ext-1")))
                .thenReturn(Optional.of(existing));

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isEqualTo(1);
        assertThat(existing.getOperatingHours()).isEqualTo("09:00 - 19:00");
        assertThat(existing.getContactPhone()).isEqualTo("+351225000001");
        assertThat(existing.getCurrentStatus()).isEqualTo(ServiceStatus.UNKNOWN);
        verify(supportServiceRepository).save(existing);
    }

    @Test
    void skipsRecordsTheMapperRejectsWithoutFailingTheWholeBatch() {
        ExternalDataProperties properties = configuredProperties();
        Map<String, Object> good = Map.of("nome", "Farmácia Lemos");
        Map<String, Object> bad = Map.of("nome", "Sem telefone");

        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.of(organisation));
        when(client.fetchRecords()).thenReturn(List.of(bad, good));
        when(mapper.map(bad)).thenReturn(Optional.empty());
        when(mapper.map(good)).thenReturn(Optional.of(
                new ExternalServiceRecord("ext-2", "Farmácia Lemos", "Porto", "09:00 - 19:00", "+351225000001")));
        when(supportServiceRepository.findByOrganisationIdAndExternalId(any(), eq("ext-2")))
                .thenReturn(Optional.empty());

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isEqualTo(1);
        verify(supportServiceRepository, times(1)).save(any());
    }

    @Test
    void skipsARecordWhoseMapperCallThrowsWithoutFailingTheWholeBatch() {
        ExternalDataProperties properties = configuredProperties();
        Map<String, Object> broken = Map.of("nome", "broken");
        Map<String, Object> good = Map.of("nome", "Farmácia Lemos");

        when(organisationRepository.findById(ORGANISATION_ID)).thenReturn(Optional.of(organisation));
        when(client.fetchRecords()).thenReturn(List.of(broken, good));
        when(mapper.map(broken)).thenThrow(new IllegalArgumentException("malformed record"));
        when(mapper.map(good)).thenReturn(Optional.of(
                new ExternalServiceRecord("ext-3", "Farmácia Lemos", "Porto", "09:00 - 19:00", "+351225000001")));
        when(supportServiceRepository.findByOrganisationIdAndExternalId(any(), eq("ext-3")))
                .thenReturn(Optional.empty());

        int applied = syncServiceWith(properties).syncDue();

        assertThat(applied).isEqualTo(1);
        verify(supportServiceRepository, times(1)).save(any());
    }

    private ExternalServiceSyncService syncServiceWith(ExternalDataProperties properties) {
        return new ExternalServiceSyncService(
                client, mapper, supportServiceRepository, organisationRepository, properties);
    }

    private ExternalDataProperties configuredProperties() {
        return new ExternalDataProperties(
                true, "https://dados.gov.pt", "demo-resource", ORGANISATION_ID, ServiceType.PHARMACY, "Porto",
                3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");
    }

    private ExternalDataProperties notConfiguredProperties() {
        return new ExternalDataProperties(
                true, "https://dados.gov.pt", "", ORGANISATION_ID, ServiceType.PHARMACY, "Porto",
                3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");
    }
}
