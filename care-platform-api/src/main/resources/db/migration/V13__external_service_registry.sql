ALTER TABLE support_services
    ADD COLUMN external_id VARCHAR(120);

ALTER TABLE support_services
    ADD CONSTRAINT uq_support_services_org_external UNIQUE (organisation_id, external_id);

-- Dedicated, deliberately unverified organisation that anchors externally sourced rows
-- (US39/US40, ADR-013). Organisation-level "verified" only gates the organisation's own
-- contact fields (email/phone/website); service-level fields such as name, location, hours
-- and contactPhone are always shown, so this still satisfies the Call/Contact rule.
INSERT INTO organisations (id, name, verified) VALUES
    ('99999999-9999-9999-9999-999999999999', 'Registo Nacional de Farmácias — dados.gov.pt', FALSE);

-- Demo rows showing what the external-data sync produces, so the enrichment is visible without
-- requiring EXTERNAL_DATA_RESOURCE_ID to be configured against the live catalogue. A real sync
-- run upserts rows with the same shape (see ExternalServiceSyncService).
INSERT INTO support_services (
    id,
    organisation_id,
    external_id,
    name,
    type,
    coarse_location,
    operating_hours,
    current_status,
    contact_phone,
    last_updated
) VALUES
    (
        'ffffffff-ffff-ffff-ffff-ffffffffffff',
        '99999999-9999-9999-9999-999999999999',
        'infarmed-demo-1',
        'Farmácia Lemos',
        'PHARMACY',
        'Porto',
        'Horário não disponível — confirme por telefone',
        'UNKNOWN',
        '+351225000001',
        NOW()
    ),
    (
        '00000000-0000-0000-0000-00000000000f',
        '99999999-9999-9999-9999-999999999999',
        'infarmed-demo-2',
        'Farmácia Nova de Matosinhos',
        'PHARMACY',
        'Matosinhos',
        'Horário não disponível — confirme por telefone',
        'UNKNOWN',
        '+351225000002',
        NOW()
    );
