package pt.isep.careplatform.integration.external;

import org.junit.jupiter.api.Test;
import pt.isep.careplatform.config.ExternalDataProperties;
import pt.isep.careplatform.entity.ServiceType;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ExternalServiceRecordMapperTest {

    private final ExternalDataProperties properties = new ExternalDataProperties(
            true, "https://dados.gov.pt", "demo-resource", UUID.randomUUID(), ServiceType.PHARMACY, "Porto",
            3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");

    private final ExternalServiceRecordMapper mapper = new ExternalServiceRecordMapper(properties);

    @Test
    void mapsACompleteRecord() {
        Map<String, Object> raw = Map.of(
                "_id", 42,
                "nome", "Farmácia Lemos",
                "concelho", "Porto",
                "horario", "09:00 - 19:00",
                "telefone", "+351225000001");

        var mapped = mapper.map(raw);

        assertThat(mapped).isPresent();
        assertThat(mapped.get()).isEqualTo(
                new ExternalServiceRecord("42", "Farmácia Lemos", "Porto", "09:00 - 19:00", "+351225000001"));
    }

    @Test
    void fallsBackToDefaultLocationAndHoursWhenMissing() {
        Map<String, Object> raw = Map.of(
                "_id", "x1",
                "nome", "Farmácia Sem Horário",
                "telefone", "+351225000002");

        var mapped = mapper.map(raw);

        assertThat(mapped).isPresent();
        assertThat(mapped.get().coarseLocation()).isEqualTo("Porto");
        assertThat(mapped.get().operatingHours()).contains("confirme por telefone");
    }

    @Test
    void skipsRecordMissingAnExternalId() {
        Map<String, Object> raw = Map.of("nome", "Farmácia Sem Id", "telefone", "+351225000003");

        assertThat(mapper.map(raw)).isEmpty();
    }

    @Test
    void skipsRecordMissingAName() {
        Map<String, Object> raw = Map.of("_id", "x2", "telefone", "+351225000004");

        assertThat(mapper.map(raw)).isEmpty();
    }

    @Test
    void skipsRecordMissingAPhone() {
        Map<String, Object> raw = Map.of("_id", "x3", "nome", "Farmácia Sem Telefone");

        assertThat(mapper.map(raw)).isEmpty();
    }

    @Test
    void skipsRecordWithBlankRequiredFields() {
        Map<String, Object> raw = Map.of("_id", "   ", "nome", "Farmácia", "telefone", "+351225000005");

        assertThat(mapper.map(raw)).isEmpty();
    }
}
