CREATE TABLE accounts (
  user_id TEXT PRIMARY KEY,
  organization TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  buyer_type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
ALTER TABLE requests ADD COLUMN user_id TEXT;
CREATE INDEX requests_user_created ON requests (user_id, created_at);
