package pt.isep.careplatform.controller;

import com.fasterxml.jackson.databind.JsonMappingException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import pt.isep.careplatform.service.InvalidValidityPeriodException;

/** Explains a rejected validity period in the {@code detail} field the frontend shows (US23). */
@RestControllerAdvice(assignableTypes = ServiceController.class)
public class ValidityPeriodExceptionHandler {

    @ExceptionHandler
    ProblemDetail invalidValidityPeriod(InvalidValidityPeriodException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler
    ProblemDetail unreadableValidityPeriod(HttpMessageNotReadableException exception) {
        if (exception.getCause() instanceof JsonMappingException mapping
                && mapping.getPath().stream().anyMatch(field -> "validUntil".equals(field.getFieldName()))) {
            return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "A data de validade não é válida.");
        }
        // Rethrowing the same exception leaves every other unreadable body to the default handling.
        throw exception;
    }
}
