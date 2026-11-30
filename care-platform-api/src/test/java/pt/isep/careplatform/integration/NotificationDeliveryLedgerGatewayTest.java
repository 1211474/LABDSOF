package pt.isep.careplatform.integration;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class NotificationDeliveryLedgerGatewayTest {

    @Autowired
    private NotificationDeliveryRepository repository;

    @Test
    void redeliveryWithSameKeyIsRecordedOnlyOnce() {
        Clock clock = Clock.fixed(Instant.parse("2026-11-30T10:00:00Z"), ZoneOffset.UTC);
        NotificationDeliveryLedgerGateway gateway = new NotificationDeliveryLedgerGateway(repository, clock);
        UUID key = UUID.fromString("11111111-1111-1111-1111-111111111111");

        gateway.deliver(key, "+351910000002", "Pedido de apoio em Boavista");
        gateway.deliver(key, "+351910000002", "Pedido de apoio em Boavista");

        assertThat(repository.count()).isEqualTo(1);
        assertThat(repository.findById(key)).isPresent();
    }

    @Test
    void differentKeysAreRecordedSeparately() {
        Clock clock = Clock.fixed(Instant.parse("2026-11-30T10:00:00Z"), ZoneOffset.UTC);
        NotificationDeliveryLedgerGateway gateway = new NotificationDeliveryLedgerGateway(repository, clock);

        gateway.deliver(UUID.randomUUID(), "+351910000002", "Primeiro pedido");
        gateway.deliver(UUID.randomUUID(), "+351910000003", "Segundo pedido");

        assertThat(repository.count()).isEqualTo(2);
    }
}
