-- Extra demo values so every accessibility filter (US18) has matches, also when combined with
-- the pharmacy type. The externally sourced demo pharmacies stay untagged on purpose: they show
-- how services without declared accessibility information behave.
INSERT INTO support_service_accessibility_tags (service_id, tag)
SELECT service.id, demo.tag
FROM support_services service
JOIN (VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HEARING_ASSISTANCE'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'MOBILITY_ASSISTANCE'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'VISUAL_ASSISTANCE'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'COGNITIVE_ASSISTANCE'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'HEARING_ASSISTANCE'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'VISUAL_ASSISTANCE'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'MOBILITY_ASSISTANCE'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'COGNITIVE_ASSISTANCE')
) AS demo (service_id, tag) ON service.id = CAST(demo.service_id AS UUID)
ON CONFLICT DO NOTHING;
