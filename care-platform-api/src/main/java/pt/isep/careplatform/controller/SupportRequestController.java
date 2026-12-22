package pt.isep.careplatform.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pt.isep.careplatform.dto.SupportRequestRequest;
import pt.isep.careplatform.dto.SupportRequestResponse;
import pt.isep.careplatform.service.SupportRequestService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/support-requests")
public class SupportRequestController {

    private final SupportRequestService supportRequestService;

    public SupportRequestController(SupportRequestService supportRequestService) {
        this.supportRequestService = supportRequestService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SupportRequestResponse create(
            Authentication authentication,
            @Valid @RequestBody SupportRequestRequest request
    ) {
        return supportRequestService.create(authentication.getName(), request);
    }

    @GetMapping
    public List<SupportRequestResponse> list(Authentication authentication) {
        return supportRequestService.listForCaregiver(authentication.getName());
    }

    @GetMapping("/{id}")
    public SupportRequestResponse get(Authentication authentication, @PathVariable UUID id) {
        return supportRequestService.get(authentication.getName(), id);
    }
}
