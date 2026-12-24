// Stores a validated request. Returns its reference, or throws if it was not saved.
export async function saveRequest(db, kind, contact, details, userId = null) {
  if (!db) throw new Error("DB binding is not configured");
  const reference = `${kind === "quote" ? "Q" : "B"}-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  await db
    .prepare("INSERT INTO requests (reference, kind, organization, contact_name, email, phone, details, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(reference, kind, contact.organization, contact.contact_name, contact.email, contact.phone || null, JSON.stringify(details), new Date().toISOString(), userId)
    .run();
  return reference;
}

export const listRequests = async (db, userId) =>
  (await db.prepare("SELECT reference, status, details, created_at FROM requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100").bind(userId).all()).results;

export const getAccount = (db, userId) => db.prepare("SELECT * FROM accounts WHERE user_id = ?").bind(userId).first();

export async function saveAccount(db, userId, v) {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO accounts (user_id, organization, contact_name, email, phone, buyer_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET organization = excluded.organization, contact_name = excluded.contact_name, email = excluded.email,
       phone = excluded.phone, buyer_type = excluded.buyer_type, updated_at = excluded.updated_at`
    )
    .bind(userId, v.organization, v.contact_name, v.email, v.phone || null, v.buyer_type, now, now)
    .run();
}
