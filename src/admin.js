import config from "../site.config.json" with { type: "json" };
import { esc } from "./html.js";
import { renderForm } from "./forms.js";
import { getRequest, isExpired, listAllRequests, listVersions, nextVersion, saveQuote, setStatus } from "./quotes.js";
import { localTime, tellBuyerQuoteReady } from "./email.js";
import { STATUS, money } from "./account.js";

const QUOTE_FORM = {
  fields: [
    { name: "amount", label: "Total in US dollars", type: "money", required: true, max: 14 },
    { name: "included", label: "What is included", hint: "Models, quantities, unit prices, condition, shipping, payment and warranty.", type: "textarea", required: true, max: 4000 },
  ],
  buttons: [["draft", "Save draft"], ["send", "Approve and send"]],
};
const MANUAL_STATUS = ["new", "reviewing", "closed"];
const KIND = { quote: "Quote", buyback: "Buyback" };

const title = (key) => esc(key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()));
const row = (label, value) => `<div><dt>${label}</dt><dd><pre>${esc(value)}</pre></dd></div>`;
const head = (heading, lead = "") =>
  `<section class="intro dark"><div class="wrap"><div class="account-bar"><h1>${esc(heading)}</h1><div id="user-button"></div></div>${lead}</div></section>`;

export const isStaff = (env, userId) => Boolean(env?.STAFF_USER_ID) && env.STAFF_USER_ID === userId;

function listBody(requests, all) {
  return `${head("Requests", `<p><a href="${all ? "/admin" : "/admin?show=all"}">${all ? "Show open only" : "Show closed too"}</a></p>`)}
<section><div class="wrap">${
    requests.length
      ? `<div class="table"><table><thead><tr><th>Reference</th><th>Type</th><th>Organization</th><th>Status</th><th>Sent</th></tr></thead><tbody>${requests
          .map((r) => `<tr><td><a href="/admin/requests/${esc(r.reference)}">${esc(r.reference)}</a></td><td>${esc(KIND[r.kind])}</td><td>${esc(r.organization)}</td><td>${esc(STATUS[r.status] || r.status)}</td><td>${esc(r.created_at.slice(0, 10))}</td></tr>`)
          .join("")}</tbody></table></div>`
      : "<p>No requests to show.</p>"
  }</div></section>`;
}

function detailBody(r, versions, { form = {}, notice = "" } = {}) {
  const path = `/admin/requests/${r.reference}`;
  const draft = versions[0] && !versions[0].sent_at ? versions[0] : null;
  const sent = versions.filter((v) => v.sent_at);
  // An expired quote is prefilled so it can be checked and sent again.
  const start = draft || (sent[0] && isExpired(sent[0]) ? sent[0] : null);
  const values = form.values || (start ? { amount: (start.amount_cents / 100).toFixed(2), included: start.included } : {});
  const contact = [["Organization", r.organization], ["Contact", r.contact_name], ["Email", r.email], ["Phone", r.phone]];
  const details = Object.entries(JSON.parse(r.details)).filter(([, v]) => v);
  return `${head(r.reference, `<p>${esc(KIND[r.kind])} request. Status: ${esc(STATUS[r.status] || r.status)}. <a href="/admin">All requests</a></p>`)}
<section><div class="wrap">${notice ? `<p role="status"><strong>${esc(notice)}</strong></p>` : ""}
<h2>Request</h2><dl class="facts">${contact.filter(([, v]) => v).map(([k, v]) => row(k, v)).join("")}${details.map(([k, v]) => row(title(k), v)).join("")}</dl>
<form class="inline" method="post" action="${path}/status"><label for="status">Change status</label><select id="status" name="status" required>${MANUAL_STATUS.includes(r.status) ? "" : '<option value="">Choose one</option>'}${MANUAL_STATUS.map((s) => `<option value="${s}"${s === r.status ? " selected" : ""}>${STATUS[s]}</option>`).join("")}</select><button class="button" type="submit">Update status</button></form></div></section>
${
  r.kind === "quote"
    ? `${sent.length ? `<section class="tint"><div class="wrap"><h2>Sent quotes</h2><ul class="requests">${sent.map((q) => `<li><h3>Version ${q.version}: ${money(q.amount_cents)}</h3><p>Sent ${esc(q.sent_at.slice(0, 10))}, ${isExpired(q) ? "expired" : "good until"} ${esc(localTime(q.expires_at))}</p><pre>${esc(q.included)}</pre></li>`).join("")}</ul></div></section>` : ""}
<section><div class="wrap narrow"><h2>${draft ? "Draft quote" : sent.length ? "Revise quote" : "Price this request"}</h2><p>The buyer sees a quote only after you approve and send it, and only for ${config.quotes.validHours} hours. A sent quote cannot be edited, only replaced by a new version.</p>
${renderForm(`${path}/quote`, QUOTE_FORM, { ...form, values, bare: true, hidden: { version: nextVersion(versions) } })}</div></section>`
    : ""
}`;
}

// ctx: { request, env, url, userId, page, receive, redirect, notFound }
export async function adminRoute({ request, env, url, userId, page, receive, redirect, notFound }) {
  const db = env.DB;
  const posting = request.method === "POST";
  if (url.pathname === "/admin") {
    if (posting) return notFound();
    const all = url.searchParams.get("show") === "all";
    return page("Requests", listBody(await listAllRequests(db, all), all));
  }

  const [, reference, action] = url.pathname.match(/^\/admin\/requests\/([QB]-[0-9A-F]{12})(?:\/(status|quote))?$/) || [];
  const found = reference && (await getRequest(db, reference));
  if (!found || posting !== Boolean(action)) return notFound();
  const path = `/admin/requests/${reference}`;
  const versions = await listVersions(db, reference);
  const show = (state, status) => page(reference, detailBody(found, versions, state), status);

  if (!posting) {
    const notice = { draft: "Draft saved. The buyer cannot see it.", sent: "Quote sent to the buyer's account, and an email is on its way to them.", "sent-no-email": "Quote sent to the buyer's account, but the email did not go out. Contact them yourself.", status: "Status updated." }[url.searchParams.get("done")];
    return show({ notice });
  }

  if (action === "status") {
    const { response, input } = await receive(request, url, { fields: [] });
    if (response) return response;
    const status = input.get("status");
    if (!MANUAL_STATUS.includes(status)) return show({ notice: "Choose a status from the list." }, 422);
    await setStatus(db, reference, status);
    return redirect(`${path}?done=status`);
  }

  if (found.kind !== "quote") return notFound();
  const { response, input, values, errors, ok, failure } = await receive(request, url, QUOTE_FORM);
  if (response) return response;
  const intent = input.get("intent");
  if (!["draft", "send"].includes(intent)) return show({ form: { values, failure: "Choose Save draft or Approve and send." } }, 422);
  if (!ok) return show({ form: { values, errors, failure } }, 422);

  const version = nextVersion(versions);
  const stale = { form: { values, failure: "This quote was already sent. Check the sent version before you send another." } };
  if (input.get("version") !== String(version)) return show(stale, 409);
  const [dollars, cents = ""] = values.amount.replace(/[$,]/g, "").split(".");
  const quote = { amount_cents: Number(dollars) * 100 + Number(cents.padEnd(2, "0")), included: values.included };
  const saved = await saveQuote(db, reference, version, quote, intent === "send" ? userId : null);
  if (!saved) return show(stale, 409);
  if (intent === "draft") return redirect(`${path}?done=draft`);
  const emailed = await tellBuyerQuoteReady(env, { email: found.email, reference, expiresAt: saved.expiresAt });
  return redirect(`${path}?done=${emailed ? "sent" : "sent-no-email"}`);
}
