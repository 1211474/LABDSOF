-- Validity period set by the provider for the current update (US23). NULL keeps the default period,
-- counted from last_updated, for seeded, externally sourced and previously published information.
ALTER TABLE support_services
    ADD COLUMN valid_until TIMESTAMP WITH TIME ZONE;
