import config from "../site.config.json" with { type: "json" };

const site = config.public;
export const localTime = (iso) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" }) + " Central time";

const oneLine = (value) => String(value).replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, 160);

// Returns true only if the mail service accepted the message. Never throws: a mail problem must not lose a request.
async function send(env, event, message) {
  try {
    if (!env?.EMAIL) throw new Error("EMAIL binding is not configured");
    await env.EMAIL.send({ from: { email: config.email.from, name: site.brand }, replyTo: site.contactEmail, ...message, subject: oneLine(message.subject) });
    return true;
  } catch (error) {
    // No addresses or message content in logs.
    console.error(JSON.stringify({ event: "email_failed", email: event, code: error?.code || "UNKNOWN" }));
    return false;
  }
}

export const alertNewRequest = (env, { kind, reference, organization, quantity }) =>
  send(env, "new_request", {
    to: config.email.alertsTo,
    subject: `New ${kind} request: ${organization}`,
    text: `${oneLine(organization)} sent a ${kind} request for ${oneLine(quantity)} devices.

Reference: ${reference}
Open it: https://${site.domain}/admin/requests/${reference}
`,
  });

// No price or device details: the buyer typed this address, so the quote itself stays behind sign-in.
export const tellBuyerQuoteReady = (env, { email, reference, expiresAt }) =>
  send(env, "quote_ready", {
    to: email,
    subject: `Your quote is ready: ${reference}`,
    text: `Your quote for request ${reference} is ready. It is good until ${localTime(expiresAt)}.

Sign in to see it: https://${site.domain}/account

Questions? Reply to this email or call ${site.contactPhoneDisplay}.

${site.legalName}
`,
  });
