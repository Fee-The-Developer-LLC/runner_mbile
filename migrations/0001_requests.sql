CREATE TABLE requests (
  reference TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('quote', 'buyback')),
  status TEXT NOT NULL DEFAULT 'new',
  organization TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX requests_status_created ON requests (status, created_at);
