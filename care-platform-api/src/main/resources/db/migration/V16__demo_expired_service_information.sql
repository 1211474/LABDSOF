-- Backdates one seeded demo service so the expired-information warning (US20) is visible.
-- It is skipped when the row no longer has its seed timestamp, i.e. a provider updated it.
UPDATE support_services
SET last_updated = last_updated - INTERVAL '90 days'
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
  AND last_updated = (
      SELECT seeded.last_updated
      FROM support_services seeded
      WHERE seeded.id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
  );
