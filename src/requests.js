// Stores a validated request. Returns its reference, or throws if it was not saved.
export async function saveRequest(db, kind, values) {
  if (!db) throw new Error("DB binding is not configured");
  const reference = `${kind === "quote" ? "Q" : "B"}-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  const { organization, contact_name, email, phone, ...details } = values;
  await db
    .prepare("INSERT INTO requests (reference, kind, organization, contact_name, email, phone, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(reference, kind, organization, contact_name, email, phone || null, JSON.stringify(details), new Date().toISOString())
    .run();
  return reference;
}
