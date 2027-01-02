package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pt.isep.careplatform.entity.CaregiverReliedService;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CaregiverReliedServiceRepository extends JpaRepository<CaregiverReliedService, UUID> {

    Optional<CaregiverReliedService> findByCaregiver_IdAndService_Id(UUID caregiverId, UUID serviceId);

    List<CaregiverReliedService> findByCaregiver_IdOrderByCreatedAtDesc(UUID caregiverId);

    List<CaregiverReliedService> findByService_Id(UUID serviceId);
}
