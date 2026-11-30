package pt.isep.careplatform.integration;

import java.util.UUID;

/**
 * Boundary for handing a notification to a delivery channel. Implementations
 * must be idempotent for a given delivery key.
 */
public interface NotificationDeliveryGateway {

    void deliver(UUID deliveryKey, String destination, String message);
}
