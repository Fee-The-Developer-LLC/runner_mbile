import { localTime } from "./email.js";
import { esc } from "./html.js";
import { isExpired } from "./quotes.js";

export const STATUS = { new: "Received", reviewing: "In review", quoted: "Quoted", closed: "Closed" };
export const money = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

const LABELS = { devices: "Devices", quantity: "Quantity", condition: "Condition", needed_by: "Needed by" };

export function authBody(path, email) {
  const signUp = path === "/sign-up";
  return `<section class="intro dark"><div class="wrap"><h1>${signUp ? "Open a business account" : "Business sign in"}</h1>
<p class="lead">${signUp ? "Request device quotes and keep track of them in one place. For organizations only." : "Sign in to request quotes and see your past requests."}</p></div></section>
<section><div class="wrap narrow"><p id="auth-status" role="status" data-error="Sign-in did not load. Refresh the page or email ${esc(email)}.">Loading secure sign-in</p>
<div id="${signUp ? "sign-up" : "sign-in"}"></div>
<noscript><p>Accounts need JavaScript. Email <a href="mailto:${esc(email)}">${esc(email)}</a> for a quote instead.</p></noscript></div></section>`;
}

export const joinBody = () => `<section class="intro dark"><div class="wrap"><h1>Request a Quote</h1>
<p class="lead">Quotes are handled in your business account, so your device lists and requests stay together.</p>
<p class="actions"><a class="button" href="/sign-up">Open a business account</a> <a class="button secondary" href="/sign-in">Sign in</a></p></div></section>`;

export function accountBody(account, requests, quotes, sent, site) {
  const confirmed = requests.some((r) => r.reference === sent);
  const rows = requests.map((r) => {
    const details = JSON.parse(r.details);
    const q = quotes[r.reference];
    const expired = q && isExpired(q);
    const contact = `email <a href="mailto:${esc(site.contactEmail)}?subject=${encodeURIComponent(r.reference)}">${esc(site.contactEmail)}</a> or call ${esc(site.contactPhoneDisplay)}`;
    return `<li><h3>${esc(r.reference)}</h3><p>${esc(expired && r.status === "quoted" ? "Quote expired" : STATUS[r.status] || r.status)}, sent <time datetime="${esc(r.created_at)}">${esc(r.created_at.slice(0, 10))}</time></p>
${expired ? `<div class="quote"><h4>This quote has expired</h4><p>It was good until ${esc(localTime(q.expires_at))}. For a new one, ${contact}.</p></div>` : q ? `<div class="quote"><h4>Your quote: ${money(q.amount_cents)}</h4><p>Version ${q.version}, good until ${esc(localTime(q.expires_at))}</p><pre>${esc(q.included)}</pre><p>To accept or ask for changes, ${contact}.</p></div>` : ""}
<dl class="facts">${Object.entries(LABELS).filter(([k]) => details[k]).map(([k, label]) => `<div><dt>${label}</dt><dd><pre>${esc(details[k])}</pre></dd></div>`).join("")}</dl></li>`;
  });
  return `<section class="intro dark"><div class="wrap"><div class="account-bar"><h1>${esc(account.organization)}</h1><div id="user-button"></div></div>
<p class="actions"><a class="button" href="/quote">Request a Quote</a> <a class="button secondary" href="/account/setup">Edit company details</a></p></div></section>
<section><div class="wrap">${confirmed ? `<p role="status"><strong>Request ${esc(sent)} was received.</strong></p>` : ""}<h2>Quote requests</h2>
${rows.length ? `<ul class="requests">${rows.join("")}</ul>` : "<p>No requests yet. Send your first device list to get started.</p>"}</div></section>`;
}
