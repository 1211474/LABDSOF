package pt.isep.careplatform.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pt.isep.careplatform.dto.AccessGrantRequest;
import pt.isep.careplatform.dto.AccessGrantResponse;
import pt.isep.careplatform.dto.SharedCareProfileResponse;
import pt.isep.careplatform.service.CareProfileAccessService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/caregivers")
@PreAuthorize("hasRole('CAREGIVER')")
public class CareProfileAccessController {

    private final CareProfileAccessService service;

    public CareProfileAccessController(CareProfileAccessService service) {
        this.service = service;
    }

    @GetMapping("/shared-with-me")
    public List<SharedCareProfileResponse> getSharedWithMe(Authentication authentication) {
        return service.getSharedWith(authentication.getName());
    }

    @GetMapping("/{caregiverId}/access-grants")
    public List<AccessGrantResponse> getGrants(Authentication authentication, @PathVariable UUID caregiverId) {
        return service.getGrants(authentication.getName(), caregiverId);
    }

    @PostMapping("/{caregiverId}/access-grants")
    @ResponseStatus(HttpStatus.CREATED)
    public AccessGrantResponse grant(
            Authentication authentication,
            @PathVariable UUID caregiverId,
            @Valid @RequestBody AccessGrantRequest request
    ) {
        return service.grant(authentication.getName(), caregiverId, request.email());
    }

    @DeleteMapping("/{caregiverId}/access-grants/{grantId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(
            Authentication authentication,
            @PathVariable UUID caregiverId,
            @PathVariable UUID grantId
    ) {
        service.revoke(authentication.getName(), caregiverId, grantId);
    }
}
