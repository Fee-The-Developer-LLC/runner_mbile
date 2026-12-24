-- Quotes now expire a fixed time after sending instead of on a typed date.
ALTER TABLE quotes DROP COLUMN valid_until;
ALTER TABLE quotes ADD COLUMN expires_at TEXT;
UPDATE quotes SET expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', sent_at, '+48 hours') WHERE sent_at IS NOT NULL;
