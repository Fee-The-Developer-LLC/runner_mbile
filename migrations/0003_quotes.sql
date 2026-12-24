-- One unsent draft at most per request; sent versions are never changed.
CREATE TABLE quotes (
  reference TEXT NOT NULL REFERENCES requests (reference),
  version INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  valid_until TEXT NOT NULL,
  included TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  approved_by TEXT,
  sent_at TEXT,
  PRIMARY KEY (reference, version)
);
