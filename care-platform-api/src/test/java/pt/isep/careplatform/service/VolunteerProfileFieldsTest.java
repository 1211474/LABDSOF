package pt.isep.careplatform.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.VolunteerSupportType;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class VolunteerProfileFieldsTest {

    @Test
    void districtEnumContainsExactly18DistrictsAnd2AutonomousRegions() {
        assertThat(District.values()).hasSize(20);
        assertThat(District.values()).containsExactly(
                District.AVEIRO, District.BEJA, District.BRAGA, District.BRAGANCA,
                District.CASTELO_BRANCO, District.COIMBRA, District.EVORA, District.FARO,
                District.GUARDA, District.LEIRIA, District.LISBOA, District.PORTALEGRE,
                District.PORTO, District.SANTAREM, District.SETUBAL, District.VIANA_DO_CASTELO,
                District.VILA_REAL, District.VISEU, District.ACORES, District.MADEIRA
        );
    }

    @Test
    void parsesNormalizedDistrictValues() {
        assertThat(VolunteerProfileFields.parseDistrict("porto")).isEqualTo(District.PORTO);
        assertThat(VolunteerProfileFields.parseDistrict("castelo branco")).isEqualTo(District.CASTELO_BRANCO);
        assertThat(VolunteerProfileFields.parseDistrict("viana-do-castelo")).isEqualTo(District.VIANA_DO_CASTELO);
        assertThat(VolunteerProfileFields.parseDistrict(" ACORES ")).isEqualTo(District.ACORES);
    }

    @Test
    void rejectsBlankOrUnknownDistrict() {
        assertThatThrownBy(() -> VolunteerProfileFields.parseDistrict(" "))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThatThrownBy(() -> VolunteerProfileFields.parseDistrict("Atlantis"))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void parsesValidSupportTypesAndRejectsInvalidOnes() {
        Set<VolunteerSupportType> parsed = VolunteerProfileFields.parseSupportTypes(
                List.of("companionship", "transport", "pharmacy-pickup", "SHOPPING")
        );
        assertThat(parsed).containsExactlyInAnyOrder(
                VolunteerSupportType.COMPANIONSHIP,
                VolunteerSupportType.TRANSPORT,
                VolunteerSupportType.PHARMACY_PICKUP,
                VolunteerSupportType.SHOPPING
        );

        assertThatThrownBy(() -> VolunteerProfileFields.parseSupportTypes(List.of()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThatThrownBy(() -> VolunteerProfileFields.parseSupportTypes(List.of(" ")))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThatThrownBy(() -> VolunteerProfileFields.parseSupportTypes(List.of("nursing_care")))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
