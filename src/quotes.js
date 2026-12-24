export const listAllRequests = async (db, all) =>
  (await db
    .prepare(`SELECT reference, kind, status, organization, created_at FROM requests ${all ? "" : "WHERE status <> 'closed'"} ORDER BY created_at DESC LIMIT 200`)
    .bind()
    .all()).results;

export const getRequest = (db, reference) => db.prepare("SELECT * FROM requests WHERE reference = ?").bind(reference).first();

export const listVersions = async (db, reference) =>
  (await db.prepare("SELECT * FROM quotes WHERE reference = ? ORDER BY version DESC").bind(reference).all()).results;

export const setStatus = (db, reference, status) => db.prepare("UPDATE requests SET status = ? WHERE reference = ?").bind(status, reference).run();

export const nextVersion = (versions) => (versions[0] ? versions[0].version + (versions[0].sent_at ? 1 : 0) : 1);

// Saves the draft, or sends it when approvedBy is given. Returns false if that version was already sent.
export async function saveQuote(db, reference, version, quote, approvedBy = null) {
  const now = new Date().toISOString();
  const sentAt = approvedBy ? now : null;
  const save = db
    .prepare(
      `INSERT INTO quotes (reference, version, amount_cents, valid_until, included, updated_at, approved_by, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (reference, version) DO UPDATE SET amount_cents = excluded.amount_cents, valid_until = excluded.valid_until, included = excluded.included,
       updated_at = excluded.updated_at, approved_by = excluded.approved_by, sent_at = excluded.sent_at WHERE quotes.sent_at IS NULL`
    )
    .bind(reference, version, quote.amount_cents, quote.valid_until, quote.included, now, approvedBy, sentAt);
  const statements = [save];
  if (approvedBy) {
    // Runs in the same transaction, and only if this call is the one that sent the quote.
    statements.push(
      db
        .prepare("UPDATE requests SET status = 'quoted' WHERE reference = ? AND EXISTS (SELECT 1 FROM quotes WHERE reference = ? AND version = ? AND sent_at = ?)")
        .bind(reference, reference, version, now)
    );
  }
  const [result] = await db.batch(statements);
  return result.meta.changes === 1;
}

// Buyers only ever get sent quotes on their own requests.
export async function sentQuotes(db, userId) {
  const { results } = await db
    .prepare(
      `SELECT q.reference, q.version, q.amount_cents, q.valid_until, q.included, q.sent_at FROM quotes q
       JOIN requests r ON r.reference = q.reference WHERE r.user_id = ? AND q.sent_at IS NOT NULL ORDER BY q.version`
    )
    .bind(userId)
    .all();
  return Object.fromEntries(results.map((q) => [q.reference, q]));
}
