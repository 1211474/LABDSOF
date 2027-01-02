package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.SupportRequest;

import java.util.List;

/** US48: the counter of new requests together with the coarse list of available requests. */
public record VolunteerInboxResponse(
        int newRequests,
        List<VolunteerInboxItemResponse> requests
) {

    public static VolunteerInboxResponse empty() {
        return new VolunteerInboxResponse(0, List.of());
    }

    public static VolunteerInboxResponse of(List<SupportRequest> matching) {
        List<VolunteerInboxItemResponse> items = matching.stream()
                .map(VolunteerInboxItemResponse::from)
                .toList();
        return new VolunteerInboxResponse(items.size(), items);
    }
}
