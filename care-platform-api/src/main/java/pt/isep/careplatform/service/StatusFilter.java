package pt.isep.careplatform.service;

import pt.isep.careplatform.entity.ServiceStatus;

/**
 * Open/closed search filter. Services with an {@code UNKNOWN} status match neither value, so a
 * missing status is never presented as open or closed.
 */
public enum StatusFilter {
    OPEN,
    CLOSED;

    boolean matches(ServiceStatus status) {
        return switch (status) {
            case OPEN -> this == OPEN;
            case CLOSED, TEMPORARILY_CLOSED -> this == CLOSED;
            case UNKNOWN -> false;
        };
    }
}
