package pt.isep.careplatform.config;

import org.junit.jupiter.api.Test;
import pt.isep.careplatform.entity.ServiceType;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ExternalDataPropertiesTest {

    @Test
    void fillsInDefaultsForBlankOrInvalidValues() {
        ExternalDataProperties properties = new ExternalDataProperties(
                true, null, null, UUID.randomUUID(), null, "  ", -1, -1, -1,
                "  ", "  ", "  ", "  ", "  ");

        assertThat(properties.baseUrl()).isEmpty();
        assertThat(properties.resourceId()).isEmpty();
        assertThat(properties.defaultCoarseLocation()).isEqualTo("Porto");
        assertThat(properties.serviceType()).isEqualTo(ServiceType.PHARMACY);
        assertThat(properties.idField()).isEqualTo("_id");
        assertThat(properties.nameField()).isEqualTo("nome");
        assertThat(properties.locationField()).isEqualTo("concelho");
        assertThat(properties.hoursField()).isEqualTo("horario");
        assertThat(properties.phoneField()).isEqualTo("telefone");
        assertThat(properties.pollMs()).isEqualTo(3_600_000L);
        assertThat(properties.timeoutMs()).isEqualTo(5_000);
        assertThat(properties.rows()).isEqualTo(200);
    }

    @Test
    void isNotConfiguredWithoutAResourceId() {
        ExternalDataProperties properties = new ExternalDataProperties(
                true, "https://dados.gov.pt", "", UUID.randomUUID(), ServiceType.PHARMACY, "Porto",
                3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");

        assertThat(properties.isConfigured()).isFalse();
    }

    @Test
    void isNotConfiguredWhenDisabled() {
        ExternalDataProperties properties = new ExternalDataProperties(
                false, "https://dados.gov.pt", "resource-123", UUID.randomUUID(), ServiceType.PHARMACY, "Porto",
                3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");

        assertThat(properties.isConfigured()).isFalse();
    }

    @Test
    void isConfiguredWithBaseUrlResourceIdAndEnabled() {
        ExternalDataProperties properties = new ExternalDataProperties(
                true, "https://dados.gov.pt", "resource-123", UUID.randomUUID(), ServiceType.PHARMACY, "Porto",
                3_600_000L, 5_000, 200, "_id", "nome", "concelho", "horario", "telefone");

        assertThat(properties.isConfigured()).isTrue();
    }
}
