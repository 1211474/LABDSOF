package pt.isep.careplatform.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pt.isep.careplatform.dto.ClosureNotificationResponse;
import pt.isep.careplatform.dto.ReliedServiceResponse;
import pt.isep.careplatform.service.ServiceClosureService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/caregivers/me")
@PreAuthorize("hasRole('CAREGIVER')")
public class ServiceClosureController {

    private final ServiceClosureService service;

    public ServiceClosureController(ServiceClosureService service) {
        this.service = service;
    }

    @GetMapping("/relied-services")
    public List<ReliedServiceResponse> listRelied(Authentication authentication) {
        return service.listRelied(authentication.getName());
    }

    @PutMapping("/relied-services/{serviceId}")
    public ReliedServiceResponse rely(Authentication authentication, @PathVariable UUID serviceId) {
        return service.rely(authentication.getName(), serviceId);
    }

    @DeleteMapping("/relied-services/{serviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unrely(Authentication authentication, @PathVariable UUID serviceId) {
        service.unrely(authentication.getName(), serviceId);
    }

    @GetMapping("/closure-notifications")
    public List<ClosureNotificationResponse> listClosureNotifications(Authentication authentication) {
        return service.listClosureNotifications(authentication.getName());
    }
}
