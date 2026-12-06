package pt.isep.careplatform.integration.external;

public class ExternalDataFetchException extends RuntimeException {

    public ExternalDataFetchException(String message) {
        super(message);
    }

    public ExternalDataFetchException(String message, Throwable cause) {
        super(message, cause);
    }
}
