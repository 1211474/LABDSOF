CREATE TABLE support_service_accessibility_tags (
    service_id UUID NOT NULL REFERENCES support_services (id),
    tag VARCHAR(50) NOT NULL,
    PRIMARY KEY (service_id, tag)
);

-- Demo values for the seeded services (US18). Services without tags have not declared any
-- accessibility information, so they never match an accessibility filter.
INSERT INTO support_service_accessibility_tags (service_id, tag)
SELECT service.id, demo.tag
FROM support_services service
JOIN (VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'WHEELCHAIR_ACCESSIBLE'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'WHEELCHAIR_ACCESSIBLE'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'COGNITIVE_ASSISTANCE'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'WHEELCHAIR_ACCESSIBLE'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'MOBILITY_ASSISTANCE')
) AS demo (service_id, tag) ON service.id = CAST(demo.service_id AS UUID);
