import config from "../site.config.json" with { type: "json" };
import { esc } from "./html.js";

const contactFields = [
  { name: "organization", label: "Organization", required: true, max: 160, autocomplete: "organization" },
  { name: "contact_name", label: "Contact name", required: true, max: 120, autocomplete: "name" },
  { name: "email", label: "Email", type: "email", required: true, max: 254, autocomplete: "email" },
  { name: "phone", label: "Phone", type: "tel", max: 40, autocomplete: "tel" },
];

export const PROFILE_FORM = {
  title: "Company Details",
  lead: "We use these details on every quote you request.",
  submit: "Save company details",
  fields: [
    ...contactFields,
    { name: "buyer_type", label: "Type of organization", required: true, options: ["Business", "School", "Fleet", "Public agency", "Reseller"] },
  ],
};

export const FORMS = {
  "/quote": {
    kind: "quote",
    title: "Request a Quote",
    description: "Send your device list and get a priced quote.",
    lead: "Send your device list. We will review it and reply with a quote or questions.",
    submit: "Send quote request",
    fields: [
      { name: "devices", label: "Device models", hint: "One per line, with specs and accessories.", type: "textarea", required: true, max: 4000 },
      { name: "quantity", label: "Total quantity", type: "number", required: true, min: config.orders.minimumUnits, hint: `Minimum ${config.orders.minimumUnits}.` },
      { name: "condition", label: "Condition", required: true, options: ["New", "Pre-owned", "Open to either"] },
      { name: "needed_by", label: "Needed by", type: "date" },
    ],
  },
  "/buyback/request": {
    kind: "buyback",
    title: "Request a Buyback Offer",
    description: "Send the models, count and condition of devices your organization is retiring.",
    lead: "Tell us what you are retiring. We will review the list and reply.",
    submit: "Send buyback request",
    fields: [
      ...contactFields,
      { name: "devices", label: "Device models", hint: "One per line, with the count of each.", type: "textarea", required: true, max: 4000 },
      { name: "quantity", label: "Total devices", type: "number", required: true, min: config.orders.minimumUnits, hint: `Minimum ${config.orders.minimumUnits}.` },
      { name: "condition", label: "Overall condition", required: true, options: ["Working", "Mixed", "Damaged or not working"] },
      { name: "location", label: "City and state", required: true, max: 160 },
      { name: "notes", label: "Data-handling or pickup requirements", type: "textarea", max: 2000 },
    ],
  },
};

const isRealDate = (v) => {
  const d = new Date(v + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};

export function validate(form, input) {
  const values = {};
  const errors = {};
  for (const f of form.fields) {
    const raw = input.get(f.name);
    const v = typeof raw === "string" ? raw.trim() : "";
    values[f.name] = v;
    if (!v) {
      if (f.required) errors[f.name] = `Enter ${f.label.toLowerCase()}.`;
    } else if (f.max && v.length > f.max) errors[f.name] = `Use ${f.max} characters or fewer.`;
    else if (f.options && !f.options.includes(v)) errors[f.name] = "Choose one of the options.";
    else if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.name] = "Enter a valid email address.";
    else if (f.type === "number" && (!/^\d{1,6}$/.test(v) || Number(v) < f.min)) errors[f.name] = `Enter a whole number, ${f.min} or more.`;
    else if (f.type === "money" && (!/^\$?(\d{1,8}|\d{1,3}(,\d{3}){1,2})(\.\d{1,2})?$/.test(v) || !/[1-9]/.test(v))) errors[f.name] = "Enter an amount such as 1250.00.";
    else if (f.type === "date" && !isRealDate(v)) errors[f.name] = "Enter a valid date.";
    // IMEIs are 15 digits. Company policy: never store them in plain text.
    else if (f.type === "textarea" && /(?<!\d)\d(?:[ -]?\d){14}(?!\d)/.test(v)) errors[f.name] = "Remove IMEI numbers. We only need models and counts.";
  }
  return { values, errors, ok: Object.keys(errors).length === 0 };
}

function control(f, value, error) {
  const described = [f.hint && `${f.name}-hint`, error && `${f.name}-error`].filter(Boolean).join(" ");
  const attrs = `id="${f.name}" name="${f.name}"${f.required ? " required" : ""}${described ? ` aria-describedby="${described}"` : ""}${error ? ' aria-invalid="true"' : ""}`;
  if (f.options) {
    return `<select ${attrs}><option value="">Choose one</option>${f.options.map((o) => `<option${o === value ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  }
  if (f.type === "textarea") return `<textarea ${attrs} rows="5" maxlength="${f.max}">${esc(value)}</textarea>`;
  return `<input ${attrs} type="${f.type === "money" ? "text" : f.type || "text"}"${f.type === "money" ? ' inputmode="decimal"' : ""} value="${esc(value)}"${f.max ? ` maxlength="${f.max}"` : ""}${f.type === "number" ? ` min="${f.min}" max="999999"` : ""}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ""}>`;
}

export function renderForm(path, form, { values = {}, errors = {}, failure = "", before = "", bare = false, hidden = {} } = {}) {
  const alert = failure || (Object.keys(errors).length ? "Check the highlighted fields and send again." : "");
  const markup = `${alert ? `<p class="alert" role="alert">${esc(alert)}</p>` : ""}
<form method="post" action="${path}">
${Object.entries(hidden).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("")}
${form.fields.map((f) => `<div class="field"><label for="${f.name}">${esc(f.label)}${f.required ? "" : " (optional)"}</label>${f.hint ? `<p class="hint" id="${f.name}-hint">${esc(f.hint)}</p>` : ""}${control(f, values[f.name] ?? "", errors[f.name])}${errors[f.name] ? `<p class="error" id="${f.name}-error">${esc(errors[f.name])}</p>` : ""}</div>`).join("\n")}
<div class="trap" aria-hidden="true"><label for="company_url">Leave this empty</label><input id="company_url" name="company_url" tabindex="-1" autocomplete="off"></div>
${bare ? "" : `<p class="hint">Do not include serial numbers, IMEIs, tax certificates or bank details. See <a href="/privacy">Privacy</a>.</p>`}
${form.buttons ? `<p class="actions">${form.buttons.map(([value, label]) => `<button class="button${value === "draft" ? " plain" : ""}" type="submit" name="intent" value="${value}">${esc(label)}</button>`).join(" ")}</p>` : `<button class="button" type="submit">${esc(form.submit)}</button>`}
</form>`;
  if (bare) return markup;
  return `<section class="intro dark"><div class="wrap"><h1>${esc(form.title)}</h1><p class="lead">${esc(form.lead)}</p></div></section>
<section><div class="wrap narrow">${before}
${markup}</div></section>`;
}
