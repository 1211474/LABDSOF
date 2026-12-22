package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pt.isep.careplatform.entity.SupportRequest;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SupportRequestRepository extends JpaRepository<SupportRequest, UUID> {

    Optional<SupportRequest> findByIdAndCaregiver_User_EmailIgnoreCase(UUID id, String email);

    List<SupportRequest> findByCaregiver_IdOrderByCreatedAtDesc(UUID caregiverId);
}
