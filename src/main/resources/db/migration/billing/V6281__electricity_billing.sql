-- Electricity billing (user, 2026-11-22; spec docs/superpowers/specs/2026-11-22-electricity-billing-design.md).
-- A property bills electricity by per-room units or by a fixed charge, never both;
-- every share is its own one-off bill, flagged as a utility bill: due in 5 days,
-- overdue after, never a late fee.

ALTER TABLE billing.billing_cycles ADD COLUMN utility boolean NOT NULL DEFAULT false;

CREATE TABLE billing.property_electricity_settings (
    property_id        uuid         PRIMARY KEY,
    mode               varchar(10)  NOT NULL,
    enabled_on         date,
    fixed_amount_paise bigint,
    fixed_bill_day     integer,
    last_fixed_run_on  date,
    created_at         timestamptz  NOT NULL,
    updated_at         timestamptz  NOT NULL,
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT chk_electricity_mode CHECK (mode IN ('OFF', 'UNITS', 'FIXED')),
    CONSTRAINT chk_electricity_fixed_day CHECK (fixed_bill_day IS NULL OR fixed_bill_day BETWEEN 1 AND 28),
    CONSTRAINT chk_electricity_fixed_amount CHECK (fixed_amount_paise IS NULL OR fixed_amount_paise > 0)
);

-- One room's units for one period: a 24-hour draft, then issued as one bill per share.
CREATE TABLE billing.room_electricity_bills (
    id             uuid           PRIMARY KEY,
    property_id    uuid           NOT NULL,
    room_id        uuid           NOT NULL,
    period_start   date           NOT NULL,
    period_end     date           NOT NULL,
    units          numeric(10, 2) NOT NULL,
    rate_paise     bigint         NOT NULL,
    total_paise    bigint         NOT NULL,
    photo_urls     jsonb          NOT NULL,
    status         varchar(10)    NOT NULL,
    goes_live_at   timestamptz    NOT NULL,
    issued_at      timestamptz,
    early_for_exit boolean        NOT NULL DEFAULT false,
    created_by     uuid           NOT NULL,
    created_at     timestamptz    NOT NULL,
    updated_at     timestamptz    NOT NULL,
    version        bigint         NOT NULL DEFAULT 0,
    CONSTRAINT chk_room_electricity_status CHECK (status IN ('DRAFT', 'ISSUED', 'DISCARDED')),
    CONSTRAINT chk_room_electricity_units CHECK (units > 0),
    CONSTRAINT chk_room_electricity_rate CHECK (rate_paise > 0),
    CONSTRAINT chk_room_electricity_period CHECK (period_end >= period_start)
);
CREATE INDEX idx_room_electricity_room ON billing.room_electricity_bills (room_id, period_end DESC);
CREATE INDEX idx_room_electricity_due ON billing.room_electricity_bills (status, goes_live_at);
-- At most one draft per room.
CREATE UNIQUE INDEX uq_room_electricity_draft ON billing.room_electricity_bills (room_id) WHERE status = 'DRAFT';

CREATE TABLE billing.room_electricity_shares (
    bill_id          uuid         NOT NULL REFERENCES billing.room_electricity_bills (id),
    share_order      integer      NOT NULL,
    tenancy_id       uuid         NOT NULL,
    tenant_name      varchar(120) NOT NULL,
    nights           integer      NOT NULL,
    amount_paise     bigint       NOT NULL,
    billing_cycle_id uuid,
    PRIMARY KEY (bill_id, share_order)
);
CREATE INDEX idx_room_electricity_share_tenancy ON billing.room_electricity_shares (tenancy_id);

-- A fixed charge billed to one stay on a bill day.
CREATE TABLE billing.fixed_electricity_charges (
    id               uuid        PRIMARY KEY,
    property_id      uuid        NOT NULL,
    tenancy_id       uuid        NOT NULL,
    period_start     date        NOT NULL,
    period_end       date        NOT NULL,
    nights           integer     NOT NULL,
    amount_paise     bigint      NOT NULL,
    billing_cycle_id uuid        NOT NULL,
    created_at       timestamptz NOT NULL,
    updated_at       timestamptz NOT NULL,
    version          bigint      NOT NULL DEFAULT 0,
    CONSTRAINT uq_fixed_electricity_period UNIQUE (tenancy_id, period_end)
);
CREATE INDEX idx_fixed_electricity_property ON billing.fixed_electricity_charges (property_id, period_end DESC);
