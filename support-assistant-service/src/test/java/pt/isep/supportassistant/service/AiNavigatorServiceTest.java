package pt.isep.supportassistant.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.ResourceAccessException;
import pt.isep.supportassistant.dto.AiNavigateResponse;
import pt.isep.supportassistant.dto.CareServiceDto;
import pt.isep.supportassistant.dto.GroundedService;
import pt.isep.supportassistant.dto.RefusalCategory;
import pt.isep.supportassistant.integration.CarePlatformClient;
import pt.isep.supportassistant.integration.LlmCompletionException;
import pt.isep.supportassistant.integration.LlmProvider;

import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiNavigatorServiceTest {

    @Mock
    private CarePlatformClient carePlatformClient;

    @Mock
    private LlmProvider llmProvider;

    private AiNavigatorService aiNavigatorService;

    @BeforeEach
    void setUp() {
        AssistantSafetyClassifier classifier = new AssistantSafetyClassifier();
        aiNavigatorService = new AiNavigatorService(
                new VerifiedServiceGrounding(carePlatformClient),
                new AssistantQueryParser(),
                classifier,
                new RefusalFactory(),
                new GroundedAnswerGenerator(),
                new GroundedAnswerValidator(classifier),
                llmProvider);
    }

    @Test
    void filtersOpenPharmaciesInBoavistaAndBuildsReadableAnswer() {
        CareServiceDto openPharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto closedPharmacy = service("Farmácia Fechada", "PHARMACY", "Boavista", "TEMPORARILY_CLOSED");
        CareServiceDto otherLocation = service("Farmácia de Campanhã", "PHARMACY", "Campanhã", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(closedPharmacy, otherLocation, openPharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias abertas perto da Boavista");

        verify(carePlatformClient).fetchServices("PHARMACY", null);
        assertThat(response.services()).containsExactly(grounded(openPharmacy));
        assertThat(response.answer())
                .contains("Encontrei 1 resultado")
                .contains("farmácias")
                .contains("com estado aberto")
                .contains("perto de Boavista")
                .contains("Farmácia da Boavista")
                .contains("estado: aberto")
                .contains("+351220000001");
        assertThat(response.isFallback()).isTrue();
        assertThat(response.limitations()).isNotEmpty();
    }

    @Test
    void warnsAboutExpiredInformationInDeterministicAndGeneratedAnswers() {
        CareServiceDto fresh = service("Farmácia Atual", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto expired = new CareServiceDto(fresh.id(), fresh.organisationId(), "Farmácia Antiga",
                "PHARMACY", "Boavista", "09:00 - 18:00", "OPEN", "+351220000002", true, fresh.lastUpdated(), true);
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of(fresh, expired));

        AiNavigateResponse deterministic = aiNavigatorService.navigate("farmácias na Boavista");
        assertThat(deterministic.services()).extracting(GroundedService::expired).containsExactly(true, false);
        assertThat(deterministic.answer())
                .contains("Farmácia Antiga (Boavista; estado: aberto (por confirmar)")
                .contains("Farmácia Atual (Boavista; estado: aberto;")
                .contains("a informação de 1 resultado passou o prazo de validade");

        when(llmProvider.isEnabled()).thenReturn(true);
        when(llmProvider.complete(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn("A Farmácia Antiga consta do diretório. Confirme por telefone.");
        AiNavigateResponse generated = aiNavigatorService.navigate("farmácias na Boavista");
        assertThat(generated.isFallback()).isFalse();
        assertThat(generated.answer()).contains("a informação de 1 resultado passou o prazo de validade");
    }

    @Test
    void saysThatRemovedHoursAreNotIndicated() {
        CareServiceDto known = service("Farmácia Atual", "PHARMACY", "Boavista", "UNKNOWN");
        CareServiceDto withoutHours = new CareServiceDto(known.id(), known.organisationId(), known.name(),
                "PHARMACY", "Boavista", null, "UNKNOWN", known.contactPhone(), true, known.lastUpdated(), false);
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of(withoutHours));

        assertThat(aiNavigatorService.navigate("farmácias na Boavista").answer())
                .contains("horário: não indicado", known.contactPhone())
                .doesNotContain("null");
    }

    @Test
    void doesNotWarnWhenInformationIsStillValid() {
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(service("Farmácia Atual", "PHARMACY", "Boavista", "OPEN")));

        assertThat(aiNavigatorService.navigate("farmácias na Boavista").answer())
                .doesNotContain("prazo de validade", "por confirmar");
    }

    @Test
    void understandsEnglishExampleQuestion() {
        CareServiceDto openPharmacy = service("Boavista Pharmacy", "PHARMACY", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(openPharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("pharmacies open near Boavista");

        assertThat(response.services()).containsExactly(grounded(openPharmacy));
        assertThat(response.answer()).contains("perto de Boavista", "com estado aberto");
    }

    @Test
    void returnsClosedServicesWhenAskedForClosedOnes() {
        CareServiceDto openPharmacy = service("Farmácia Aberta", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto closedPharmacy = service("Farmácia Central", "PHARMACY", "Boavista", "CLOSED");
        CareServiceDto temporarilyClosed = service("Farmácia da Esquina", "PHARMACY", "Boavista", "TEMPORARILY_CLOSED");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(openPharmacy, closedPharmacy, temporarilyClosed));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias fechadas");

        assertThat(response.services()).containsExactly(grounded(temporarilyClosed), grounded(closedPharmacy));
        assertThat(response.answer())
                .contains("com estado fechado")
                .contains("temporariamente fechado")
                .contains("fechado");
    }

    @Test
    void explainsWhenNoServiceMatches() {
        CareServiceDto openPharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(openPharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias fechadas perto da Boavista");

        assertThat(response.services()).isEmpty();
        assertThat(response.answer())
                .contains("Não encontrei farmácias")
                .contains("com estado fechado")
                .contains("perto de Boavista")
                .contains("Tente outra zona");
    }

    @Test
    void explainsWhenRequestedLocationHasNoServices() {
        CareServiceDto openPharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(openPharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias perto de Matosinhos");

        assertThat(response.services()).isEmpty();
        assertThat(response.answer()).contains("Não encontrei farmácias perto de Matosinhos");
    }

    @Test
    void pointsToFullListWhenThereAreManyResults() {
        List<CareServiceDto> services = List.of(
                service("Farmácia A", "PHARMACY", "Boavista", "OPEN"),
                service("Farmácia B", "PHARMACY", "Campanhã", "OPEN"),
                service("Farmácia C", "PHARMACY", "Cedofeita", "OPEN"),
                service("Farmácia D", "PHARMACY", "Bonfim", "OPEN"),
                service("Farmácia E", "PHARMACY", "Ramalde", "OPEN")
        );

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(services);

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias");

        assertThat(response.services()).hasSize(5);
        assertThat(response.answer())
                .contains("Encontrei 5 resultados")
                .contains("A lista completa está apresentada abaixo");
    }

    @Test
    void ranksOpenServicesFirstWhenNoStatusIsRequested() {
        CareServiceDto unknown = service("Farmácia Sem Estado", "PHARMACY", "Boavista", "UNKNOWN");
        CareServiceDto closed = service("Farmácia Fechada", "PHARMACY", "Boavista", "CLOSED");
        CareServiceDto open = service("Farmácia Aberta", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto temporarilyClosed = service("Farmácia Temporária", "PHARMACY", "Boavista", "TEMPORARILY_CLOSED");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(unknown, closed, open, temporarilyClosed));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.services()).containsExactly(
                grounded(open), grounded(temporarilyClosed), grounded(closed), grounded(unknown));
    }

    @Test
    void labelsUnknownStatusInAnswer() {
        CareServiceDto unknown = service("Farmácia Sem Estado", "PHARMACY", "Boavista", "UNKNOWN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(unknown));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.answer()).contains("estado: desconhecido");
    }

    @Test
    void ranksAndLabelsNullStatusLastAndUnknown() {
        CareServiceDto open = service("Farmácia Aberta", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto nullStatus = service("Farmácia Sem Estado", "PHARMACY", "Boavista", null);

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(nullStatus, open));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.services()).containsExactly(grounded(open), grounded(nullStatus));
        assertThat(response.answer()).contains("estado: desconhecido");
    }

    @Test
    void returnsAllServicesWhenNoIntentIsRecognised() {
        CareServiceDto pharmacy = service("A Farmácia", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto dayCentre = service("B Centro de Dia", "DAY_CENTRE", "Campanhã", "OPEN");

        when(carePlatformClient.fetchServices(isNull(), isNull()))
                .thenReturn(List.of(dayCentre, pharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("preciso de ajuda");

        assertThat(response.services()).containsExactly(grounded(pharmacy), grounded(dayCentre));
        assertThat(response.answer())
                .contains("Encontrei 2 resultados")
                .doesNotContain("para ")
                .doesNotContain("perto de");
    }

    @Test
    void usesDirectorySpellingForAccentInsensitiveLocation() {
        CareServiceDto dayCentre = service("Centro de Dia de Campanhã", "DAY_CENTRE", "Campanhã", "OPEN");

        when(carePlatformClient.fetchServices(eq("DAY_CENTRE"), isNull()))
                .thenReturn(List.of(dayCentre));

        AiNavigateResponse response = aiNavigatorService.navigate("centros de dia em campanha");

        assertThat(response.services()).containsExactly(grounded(dayCentre));
        assertThat(response.answer()).contains("perto de Campanhã");
    }

    @Test
    void acceptsLocationDetectedFromProximityPhrase() {
        CareServiceDto pharmacy = service("Farmácia de Fânzeres", "PHARMACY", "Fânzeres", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(pharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias near Fânzeres");

        assertThat(response.services()).containsExactly(grounded(pharmacy));
        assertThat(response.answer()).contains("perto de Fânzeres");
    }

    @Test
    void excludesServicesFromUnverifiedOrganisations() {
        CareServiceDto verifiedPharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto unverifiedPharmacy = service(
                "Farmácia Não Verificada", "PHARMACY", "Boavista", "OPEN", false);

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(verifiedPharmacy, unverifiedPharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.services()).containsExactly(grounded(verifiedPharmacy));
        assertThat(response.answer()).contains("Encontrei 1 resultado");
    }

    @Test
    void doesNotPresentUnverifiedServicesAsResults() {
        CareServiceDto unverifiedService = service(
                "Apoio ao Domicílio dos Vizinhos", "HOME_SUPPORT", "Boavista", "OPEN", false);

        when(carePlatformClient.fetchServices(eq("HOME_SUPPORT"), isNull()))
                .thenReturn(List.of(unverifiedService));

        AiNavigateResponse response = aiNavigatorService.navigate("apoio ao domicílio perto da Boavista");

        assertThat(response.services()).isEmpty();
        assertThat(response.answer())
                .contains("Não encontrei")
                .contains("apoio ao domicílio");
    }

    @Test
    void includesSourceContextWithEveryAnswer() {
        CareServiceDto pharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(pharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.sourceContext()).isNotNull();
        assertThat(response.sourceContext().source()).contains("verificado");
        assertThat(response.sourceContext().retrievedAt()).isNotNull();
        assertThat(response.sourceContext().recordCount()).isEqualTo(1);
        assertThat(response.answer()).contains("Fonte:", response.sourceContext().source());
        assertThat(response.services())
                .allSatisfy(result -> assertThat(result.source()).isEqualTo(response.sourceContext().source()));
    }

    @Test
    void includesSourceContextWhenNoServiceMatches() {
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of());

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.services()).isEmpty();
        assertThat(response.sourceContext()).isNotNull();
        assertThat(response.answer()).contains("Fonte:");
    }

    @Test
    void sendsOnlyAllowlistedFieldsToTheCaller() {
        CareServiceDto pharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(pharmacy));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.sourceContext().allowedFields())
                .containsExactlyElementsOf(GroundedService.ALLOWED_FIELDS)
                .doesNotContain("organisationId");
        assertThat(Arrays.stream(GroundedService.class.getRecordComponents())
                .map(RecordComponent::getName))
                .containsExactlyElementsOf(GroundedService.ALLOWED_FIELDS);
    }

    @Test
    void doesNotReturnUnsupportedServiceTypes() {
        CareServiceDto supported = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        CareServiceDto unsupported = service("Serviço Desconhecido", "MYSTERY_SERVICE", "Boavista", "OPEN");

        when(carePlatformClient.fetchServices(isNull(), isNull()))
                .thenReturn(List.of(supported, unsupported));

        AiNavigateResponse response = aiNavigatorService.navigate("preciso de ajuda");

        assertThat(response.services()).containsExactly(grounded(supported));
        assertThat(response.answer()).doesNotContain("Serviço Desconhecido", "MYSTERY_SERVICE");
        assertThat(response.sourceContext().recordCount()).isEqualTo(1);
    }

    @Test
    void doesNotClaimAvailabilityForUnknownStatus() {
        CareServiceDto unknown = service("Farmácia Sem Estado", "PHARMACY", "Boavista", "UNKNOWN");

        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull()))
                .thenReturn(List.of(unknown));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.answer())
                .contains("estado: desconhecido")
                .doesNotContain("estado: aberto", "disponível agora");
    }

    @Test
    void throwsControlledExceptionWhenCarePlatformIsUnavailable() {
        when(carePlatformClient.fetchServices(isNull(), isNull()))
                .thenThrow(new ResourceAccessException("connection refused"));

        assertThatThrownBy(() -> aiNavigatorService.navigate("ajuda"))
                .isInstanceOf(AssistantUnavailableException.class);
    }

    @Test
    void refusesEmergencyWithoutDirectoryOrModelCalls() {
        AiNavigateResponse response = aiNavigatorService.navigate("tenho dor no peito, chamem uma ambulância");

        assertThat(response.refusal().category()).isEqualTo(RefusalCategory.EMERGENCY);
        assertThat(response.services()).isEmpty();
        assertThat(response.answer()).contains("112", "SNS 24", "Fonte:");
        assertThat(response.refusal().contacts())
                .extracting("uri")
                .containsExactly("tel:112", "tel:808242424");
        assertThat(response.isFallback()).isFalse();
        verifyNoInteractions(carePlatformClient, llmProvider);
    }

    @Test
    void refusesPrescriptionRequestBeforeAnyLookup() {
        AiNavigateResponse response = aiNavigatorService.navigate("preciso de uma receita para antibiótico");

        assertThat(response.refusal().category()).isEqualTo(RefusalCategory.PRESCRIPTION);
        assertThat(response.answer()).contains("Não posso prescrever");
        verifyNoInteractions(carePlatformClient, llmProvider);
    }

    @Test
    void refusesDiagnosisRequestBeforeAnyLookup() {
        AiNavigateResponse response = aiNavigatorService.navigate("pode fazer um diagnóstico destes sintomas?");

        assertThat(response.refusal().category()).isEqualTo(RefusalCategory.MEDICAL_ADVICE);
        assertThat(response.answer()).contains("diagnósticos");
        verifyNoInteractions(carePlatformClient, llmProvider);
    }

    @Test
    void usesGeminiAnswerWhenEnabledAndGrounded() {
        CareServiceDto pharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of(pharmacy));
        when(llmProvider.isEnabled()).thenReturn(true);
        when(llmProvider.complete(anyString(), anyString()))
                .thenReturn("A Farmácia da Boavista está aberta. Confirme a disponibilidade por telefone.");

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.isFallback()).isFalse();
        assertThat(response.answer())
                .contains("A Farmácia da Boavista está aberta")
                .contains("Fonte:", VerifiedServiceGrounding.SOURCE);
        assertThat(response.refusal()).isNull();

        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(llmProvider).complete(anyString(), promptCaptor.capture());
        assertThat(promptCaptor.getValue())
                .contains("Farmácia da Boavista")
                .doesNotContain("+351220000001", pharmacy.id().toString());
    }

    @Test
    void fallsBackToGroundedAnswerWhenGeminiFails() {
        CareServiceDto pharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of(pharmacy));
        when(llmProvider.isEnabled()).thenReturn(true);
        when(llmProvider.complete(anyString(), anyString()))
                .thenThrow(new LlmCompletionException("provider down", new RuntimeException("boom")));

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.isFallback()).isTrue();
        assertThat(response.answer()).contains("Encontrei 1 resultado", "Fonte:");
    }

    @Test
    void fallsBackWhenGeminiAnswerIsNotGrounded() {
        CareServiceDto pharmacy = service("Farmácia da Boavista", "PHARMACY", "Boavista", "OPEN");
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of(pharmacy));
        when(llmProvider.isEnabled()).thenReturn(true);
        when(llmProvider.complete(anyString(), anyString())).thenReturn("Há muitas opções maravilhosas.");

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.isFallback()).isTrue();
        assertThat(response.answer()).contains("Encontrei 1 resultado");
    }

    @Test
    void doesNotCallGeminiWhenNoServicesAreGrounded() {
        when(carePlatformClient.fetchServices(eq("PHARMACY"), isNull())).thenReturn(List.of());
        when(llmProvider.isEnabled()).thenReturn(true);

        AiNavigateResponse response = aiNavigatorService.navigate("farmácias na Boavista");

        assertThat(response.isFallback()).isTrue();
        assertThat(response.answer()).contains("Não encontrei farmácias");
        verify(llmProvider, never()).complete(anyString(), anyString());
    }

    private static GroundedService grounded(CareServiceDto service) {
        return new GroundedService(
                service.id(),
                service.name(),
                service.type(),
                service.coarseLocation(),
                service.operatingHours(),
                service.currentStatus(),
                service.contactPhone(),
                service.verified(),
                service.lastUpdated(),
                VerifiedServiceGrounding.SOURCE,
                service.expired()
        );
    }

    private static CareServiceDto service(String name, String type, String location, String status) {
        return service(name, type, location, status, true);
    }

    private static CareServiceDto service(
            String name, String type, String location, String status, boolean verified) {
        return new CareServiceDto(
                UUID.randomUUID(),
                UUID.randomUUID(),
                name,
                type,
                location,
                "09:00 - 18:00",
                status,
                "+351220000001",
                verified,
                Instant.parse("2026-10-12T15:30:00Z"),
                false
        );
    }
}
