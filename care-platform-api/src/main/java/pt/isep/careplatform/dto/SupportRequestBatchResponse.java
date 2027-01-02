package pt.isep.careplatform.dto;

import java.util.List;

public record SupportRequestBatchResponse(List<SupportRequestResponse> requests) {
}
