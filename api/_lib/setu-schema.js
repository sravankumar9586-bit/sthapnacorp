// Sthapna Setu tables. Created only on the production deployment (see api/setu.js), because
// preview deployments share the production database and run Setu on sample data instead.
module.exports = `
CREATE TABLE IF NOT EXISTS setu_providers (
  id                SERIAL PRIMARY KEY,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  slug              TEXT UNIQUE,
  business_name     TEXT NOT NULL,
  contact_name      TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,
  mobile            TEXT NOT NULL,
  customer_care     TEXT,
  address           TEXT,
  city              TEXT NOT NULL,
  state             TEXT NOT NULL,
  gstin             TEXT,
  about             TEXT,
  requested         JSONB NOT NULL DEFAULT '[]',
  is_member         BOOLEAN NOT NULL DEFAULT FALSE,
  status            TEXT NOT NULL DEFAULT 'pending',
  checks            JSONB NOT NULL DEFAULT '{}',
  checked_on        DATE,
  fee_per_job       NUMERIC(10,2) DEFAULT 199,
  portal_key        TEXT UNIQUE,
  admin_notes       TEXT,
  terms_accepted_at TIMESTAMPTZ,
  utm               JSONB
);
CREATE TABLE IF NOT EXISTS setu_coverage (
  id          SERIAL PRIMARY KEY,
  provider_id INT NOT NULL REFERENCES setu_providers(id) ON DELETE CASCADE,
  service     TEXT NOT NULL,
  state       TEXT NOT NULL,
  city        TEXT NOT NULL DEFAULT '',
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (provider_id, service, state, city)
);
CREATE INDEX IF NOT EXISTS setu_coverage_find ON setu_coverage (service, state);
CREATE TABLE IF NOT EXISTS setu_requests (
  id             SERIAL PRIMARY KEY,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ref            TEXT NOT NULL UNIQUE,
  token          TEXT NOT NULL UNIQUE,
  service        TEXT NOT NULL,
  state          TEXT NOT NULL,
  city           TEXT,
  provider_id    INT NOT NULL REFERENCES setu_providers(id),
  name           TEXT NOT NULL,
  mobile         TEXT NOT NULL,
  email          TEXT,
  details        TEXT,
  status         TEXT NOT NULL DEFAULT 'new',
  quote          JSONB,
  quoted_at      TIMESTAMPTZ,
  accepted_at    TIMESTAMPTZ,
  declined_at    TIMESTAMPTZ,
  delivered_at   TIMESTAMPTZ,
  done_at        TIMESTAMPTZ,
  cancelled_at   TIMESTAMPTZ,
  fee_due        NUMERIC(10,2),
  fee_paid_at    TIMESTAMPTZ,
  rating         SMALLINT CHECK (rating BETWEEN 1 AND 5),
  review         TEXT,
  rated_at       TIMESTAMPTZ,
  rating_status  TEXT,
  provider_reply TEXT,
  replied_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS setu_requests_provider ON setu_requests (provider_id, status);
CREATE TABLE IF NOT EXISTS setu_events (
  id         SERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_id INT NOT NULL REFERENCES setu_requests(id) ON DELETE CASCADE,
  actor      TEXT NOT NULL,
  kind       TEXT NOT NULL,
  note       TEXT
);
CREATE TABLE IF NOT EXISTS setu_complaints (
  id          SERIAL PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ticket      TEXT NOT NULL UNIQUE,
  request_ref TEXT,
  name        TEXT NOT NULL,
  email       TEXT,
  mobile      TEXT,
  text        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open',
  ack_at      TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  resolution  TEXT
);
-- Early providers: no fee on accepted quotes until this date (3 months from listing for those who apply by 31 March 2027).
ALTER TABLE setu_providers ADD COLUMN IF NOT EXISTS fee_free_until DATE;
ALTER TABLE setu_providers ADD COLUMN IF NOT EXISTS free_reminded_at TIMESTAMPTZ;
ALTER TABLE setu_providers ADD COLUMN IF NOT EXISTS link_sent_at TIMESTAMPTZ;
`;
