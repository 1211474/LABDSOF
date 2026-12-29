package pt.isep.careplatform.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import pt.isep.careplatform.entity.AccessibilityTag;
import pt.isep.careplatform.entity.Organisation;
import pt.isep.careplatform.entity.ServiceAuditAction;
import pt.isep.careplatform.entity.ServiceAuditEntry;
import pt.isep.careplatform.entity.ServiceAuditField;
import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.ServiceAuditEntryRepository;
import pt.isep.careplatform.service.ServiceAuditRecorder.Snapshot;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class ServiceAuditRecorderTest {

    private static final Instant NOW = Instant.parse("2026-12-23T10:00:00.123456789Z");
    private static final UUID SERVICE_ID = UUID.randomUUID();
    private static final UUID ACTOR_ID = UUID.randomUUID();

    private final ServiceAuditEntryRepository repository = mock(ServiceAuditEntryRepository.class);
    private final ServiceAuditRecorder recorder =
            new ServiceAuditRecorder(repository, Clock.fixed(NOW, ZoneOffset.UTC));
    private final Organisation organisation = new Organisation("Test Pharmacy", true);
    private final User actor = new User("provider@example.com", "hash", UserRole.PROVIDER, organisation);
    private final SupportService service = new SupportService(
            organisation, "Test Pharmacy", ServiceType.PHARMACY, "Boavista",
            "09:00 - 18:00", ServiceStatus.OPEN, "+351220000000");

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(actor, "id", ACTOR_ID);
    }

    @Test
    void recordsOneEntryPerChangedFieldWithTheSameActorAndTimestamp() {
        List<ServiceAuditEntry> entries = record(() -> {
            service.updateStatus(ServiceStatus.CLOSED, "10:00 - 16:00", null, null);
            service.updateAccessibilityTags(
                    Set.of(AccessibilityTag.WHEELCHAIR_ACCESSIBLE, AccessibilityTag.HEARING_ASSISTANCE));
        });

        assertEquals(
                List.of(ServiceAuditField.STATUS, ServiceAuditField.OPERATING_HOURS,
                        ServiceAuditField.ACCESSIBILITY_TAGS),
                entries.stream().map(ServiceAuditEntry::getField).toList());
        assertValues(entries.get(0), ServiceAuditAction.UPDATE, "OPEN", "CLOSED");
        assertValues(entries.get(1), ServiceAuditAction.UPDATE, "09:00 - 18:00", "10:00 - 16:00");
        assertValues(entries.get(2), ServiceAuditAction.UPDATE, null, "hearing_assistance,wheelchair_accessible");
        assertTrue(entries.stream().allMatch(entry -> entry.getServiceId().equals(SERVICE_ID)
                && entry.getActorId().equals(ACTOR_ID)
                && entry.getActorRole() == UserRole.PROVIDER
                && entry.getActorOrganisation().equals("Test Pharmacy")
                && entry.getCreatedAt().equals(Instant.parse("2026-12-23T10:00:00.123456Z"))));
    }

    @Test
    void recordsTheOfficialNoticeWithoutItsText() {
        assertValues(single(record(() -> notice("Fechado para obras"))), ServiceAuditAction.UPDATE, null, null);
    }

    @Test
    void recordsClearedValuesAsRemoved() {
        notice("Fechado para obras");
        service.updateAccessibilityTags(Set.of(AccessibilityTag.VISUAL_ASSISTANCE));

        List<ServiceAuditEntry> entries = record(() -> {
            notice("");
            service.updateAccessibilityTags(Set.of());
        });

        assertEquals(2, entries.size());
        assertEquals(ServiceAuditField.OFFICIAL_NOTICE, entries.get(0).getField());
        assertValues(entries.get(0), ServiceAuditAction.REMOVE, null, null);
        assertValues(entries.get(1), ServiceAuditAction.REMOVE, "visual_assistance", null);
    }

    @Test
    void recordsAConfirmationWhenNothingChanged() {
        // The form always submits the notice, so an absent one arrives as an empty string.
        ServiceAuditEntry entry = single(record(() -> notice("")));

        assertNull(entry.getField());
        assertValues(entry, ServiceAuditAction.CONFIRM, null, null);
    }

    @Test
    void recordsAStatusThatIsNoLongerKnownAsRemovedAndKeepsPhoneValues() {
        List<ServiceAuditEntry> entries = record(() -> {
            service.updateStatus(ServiceStatus.UNKNOWN, service.getOperatingHours(), null, null);
            service.updateContactPhone("+351220000009");
        });

        assertEquals(List.of(ServiceAuditField.STATUS, ServiceAuditField.CONTACT_PHONE),
                entries.stream().map(ServiceAuditEntry::getField).toList());
        assertValues(entries.get(0), ServiceAuditAction.REMOVE, "OPEN", null);
        assertValues(entries.get(1), ServiceAuditAction.UPDATE, "+351220000000", "+351220000009");
    }

    private void notice(String notice) {
        service.updateStatus(service.getCurrentStatus(), service.getOperatingHours(), notice, null);
    }

    private List<ServiceAuditEntry> record(Runnable change) {
        Snapshot before = Snapshot.of(service);
        change.run();
        recorder.record(actor, SERVICE_ID, before, Snapshot.of(service));
        ArgumentCaptor<ServiceAuditEntry> captor = ArgumentCaptor.forClass(ServiceAuditEntry.class);
        verify(repository, atLeastOnce()).save(captor.capture());
        return captor.getAllValues();
    }

    private static ServiceAuditEntry single(List<ServiceAuditEntry> entries) {
        assertEquals(1, entries.size());
        return entries.get(0);
    }

    private static void assertValues(ServiceAuditEntry entry, ServiceAuditAction action, String oldValue, String newValue) {
        assertEquals(action, entry.getAction());
        assertEquals(oldValue, entry.getOldValue());
        assertEquals(newValue, entry.getNewValue());
    }
}
