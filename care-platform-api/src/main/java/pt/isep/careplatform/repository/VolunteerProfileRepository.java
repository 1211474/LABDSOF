package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.entity.VolunteerVettingStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VolunteerProfileRepository extends JpaRepository<VolunteerProfile, UUID> {

    Optional<VolunteerProfile> findByUser_EmailIgnoreCase(String email);

    Optional<VolunteerProfile> findByUser_Id(UUID userId);

    @Query("""
            SELECT v FROM VolunteerProfile v
            JOIN v.supportTypes s
            WHERE v.district = :district
              AND s = :supportType
              AND v.notificationsEnabled = true
              AND v.vettingStatus = :vettingStatus
            ORDER BY v.id
            """)
    List<VolunteerProfile> findEligible(
            @Param("district") District district,
            @Param("supportType") VolunteerSupportType supportType,
            @Param("vettingStatus") VolunteerVettingStatus vettingStatus
    );

    default List<VolunteerProfile> findEligibleForRequests(District district, VolunteerSupportType supportType) {
        return findEligible(district, supportType, VolunteerVettingStatus.APPROVED);
    }
}
