package pt.isep.careplatform.service;

/** The validity period of a service update is missing, not in the future or out of range (US23). */
public class InvalidValidityPeriodException extends RuntimeException {

    public InvalidValidityPeriodException(String message) {
        super(message);
    }
}
