-- Providers can remove published information (US24). NULL means "not indicated".
ALTER TABLE support_services
    ALTER COLUMN operating_hours DROP NOT NULL;

UPDATE support_services SET operating_hours = NULL WHERE TRIM(operating_hours) = '';
UPDATE support_services SET official_notice = NULL WHERE TRIM(official_notice) = '';
