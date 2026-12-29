package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.AccessGrantResponse;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CareProfileAccessGrantRepository;
import pt.isep.careplatform.repository.CaregiverRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CareProfileAccessServiceTest {

    private static final UUID ID = UUID.randomUUID();
    private static final String OWNER = "ana@example.com";

    private final CaregiverRepository caregivers = mock(CaregiverRepository.class);
    private final CareProfileAccessGrantRepository grants = mock(CareProfileAccessGrantRepository.class);
    private final CareProfileAccessService service = new CareProfileAccessService(caregivers, grants,
            Clock.fixed(Instant.parse("2026-12-23T10:00:00.123456789Z"), ZoneOffset.UTC));
    private final Caregiver caregiver =
            new Caregiver(new User(OWNER, "hash", UserRole.CAREGIVER), "Ana", "+351910000001", "Boavista");

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(caregiver, "id", ID);
        when(caregivers.findById(ID)).thenReturn(Optional.of(caregiver));
        when(caregivers.findWithLockById(ID)).thenReturn(Optional.of(caregiver));
        when(grants.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void storesTheEmailTrimmedAndInLowercase() {
        AccessGrantResponse grant = service.grant(OWNER, ID, "  Rita@Example.COM ");

        assertEquals("rita@example.com", grant.email());
        assertEquals(Instant.parse("2026-12-23T10:00:00.123456Z"), grant.createdAt());
    }

    @Test
    void rejectsTheCaregiversOwnEmailWhateverItsCase() {
        assertStatus(HttpStatus.BAD_REQUEST, () -> service.grant(OWNER, ID, " ANA@example.com"));
        verify(grants, never()).save(any());
    }

    @Test
    void reportsARepeatedGrantWhateverItsCase() {
        when(grants.existsByCaregiver_IdAndEmail(ID, "rita@example.com")).thenReturn(true);

        assertStatus(HttpStatus.CONFLICT, () -> service.grant(OWNER, ID, "RITA@example.com"));
        verify(grants, never()).save(any());
    }

    @Test
    void onlyTheOwnerOrAFamilyMemberWithAGrantReachesTheProfile() {
        when(grants.existsByCaregiver_IdAndEmail(ID, "rita@example.com")).thenReturn(true);

        assertSame(caregiver, service.accessibleCaregiver("Ana@Example.com", ID));
        assertSame(caregiver, service.accessibleCaregiver("Rita@Example.com", ID));
        assertStatus(HttpStatus.FORBIDDEN, () -> service.accessibleCaregiver("bruno@example.com", ID));
        assertStatus(HttpStatus.FORBIDDEN, () -> service.getGrants("rita@example.com", ID));
        assertStatus(HttpStatus.NOT_FOUND, () -> service.accessibleCaregiver(OWNER, UUID.randomUUID()));
    }

    private static void assertStatus(HttpStatus expected, Runnable action) {
        assertEquals(expected, assertThrows(ResponseStatusException.class, action::run).getStatusCode());
    }
}
