package pt.isep.careplatform.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pt.isep.careplatform.dto.ServiceAuditEntryResponse;
import pt.isep.careplatform.service.ServiceAuditService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/services")
@PreAuthorize("hasRole('PLATFORM_ADMIN')")
public class ServiceAuditController {

    private final ServiceAuditService service;

    public ServiceAuditController(ServiceAuditService service) {
        this.service = service;
    }

    @GetMapping("/{serviceId}/audit")
    public List<ServiceAuditEntryResponse> getHistory(@PathVariable UUID serviceId) {
        return service.getHistory(serviceId);
    }
}
