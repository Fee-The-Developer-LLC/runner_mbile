import config from "../site.config.json" with { type: "json" };
import { esc, layout } from "./html.js";
import { buildPages } from "./pages.js";
import { FORMS, renderForm, validate } from "./forms.js";
import { saveRequest } from "./requests.js";

const PAGES = buildPages(config);
export const PUBLIC_PATHS = [...Object.keys(PAGES), ...Object.keys(FORMS)];
const MAX_BODY = 32 * 1024;

const SECURITY = {
  "content-security-policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...SECURITY, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const text = (body, type = "text/plain", status = 200, headers = {}) =>
  new Response(body, { status, headers: { ...SECURITY, "content-type": `${type}; charset=utf-8`, ...headers } });

const html = (page, status = 200) =>
  text(layout(config, page), "text/html", status, {
    "cache-control": "no-store",
    ...(config.launch.indexable && !page.noindex ? {} : { "x-robots-tag": "noindex" }),
  });

const formPage = (path, state, status) => {
  const form = FORMS[path];
  return html({ path, title: form.title, description: form.description, body: renderForm(path, form, state) }, status);
};

const message = (path, title, copy, status = 200) =>
  html({ path, title, description: title, noindex: true, body: `<section class="intro dark"><div class="wrap"><h1>${esc(title)}</h1>${copy}</div></section>` }, status);

async function readForm(request) {
  if (!(request.headers.get("content-type") || "").startsWith("application/x-www-form-urlencoded")) return { status: 415 };
  if (Number(request.headers.get("content-length")) > MAX_BODY) return { status: 413 };
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return { status: 413 };
    }
    body += decoder.decode(value, { stream: true });
  }
  return { input: new URLSearchParams(body + decoder.decode()) };
}

async function submit(request, env, url) {
  if (request.headers.get("origin") !== url.origin) return message(url.pathname, "Request blocked", "<p>Open the form on this site and send it again.</p>", 403);
  const { input, status } = await readForm(request);
  if (!input) return message(url.pathname, "Request not accepted", '<p>Shorten your request and <a href="/quote">try again</a>.</p>', status);

  const form = FORMS[url.pathname];
  const { values, errors, ok } = validate(form, input);
  if (input.get("company_url")) return formPage(url.pathname, { values, failure: "Leave the hidden field empty and send again." }, 422);
  if (!ok) return formPage(url.pathname, { values, errors }, 422);
  try {
    const reference = await saveRequest(env?.DB, form.kind, values);
    return new Response(null, { status: 303, headers: { ...SECURITY, location: `/received?ref=${reference}`, "cache-control": "no-store" } });
  } catch (error) {
    console.error(JSON.stringify({ event: "request_save_failed", kind: form.kind, error: String(error?.message || error) }));
    const { contactEmail, contactPhoneDisplay } = config.public;
    return formPage(url.pathname, { values, failure: `Your request was not saved. Email ${contactEmail} or call ${contactPhoneDisplay}.` }, 503);
  }
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/api/health") return json({ ok: true, template: config.template, version: config.version });
  if (path === "/api/config") return json(config.public);
  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);

  if (path !== "/" && path.endsWith("/") && PUBLIC_PATHS.includes(path.slice(0, -1))) {
    return new Response(null, { status: 308, headers: { ...SECURITY, location: path.slice(0, -1) + url.search } });
  }
  if (FORMS[path] && request.method === "POST") return submit(request, env, url);

  const known = PAGES[path] || FORMS[path] || ["/received", "/robots.txt", "/sitemap.xml"].includes(path);
  if (known && request.method !== "GET" && request.method !== "HEAD") {
    return text("Method not allowed", "text/plain", 405, { allow: FORMS[path] ? "GET, HEAD, POST" : "GET, HEAD" });
  }
  if (PAGES[path]) return html(PAGES[path]);
  if (FORMS[path]) return formPage(path);
  if (path === "/received") {
    const ref = url.searchParams.get("ref") || "";
    if (/^[QB]-[0-9A-F]{12}$/.test(ref)) {
      return message(path, "Thank you", `<p>If you just sent a request, its reference is <strong>${ref}</strong>. Keep it for any follow-up.</p>`);
    }
  }
  if (path === "/robots.txt") {
    return text(config.launch.indexable ? `User-agent: *\nAllow: /\nSitemap: https://${config.public.domain}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n");
  }
  if (path === "/sitemap.xml") {
    const urls = config.launch.indexable ? PUBLIC_PATHS.map((p) => `<url><loc>https://${config.public.domain}${p}</loc></url>`).join("") : "";
    return text(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, "application/xml");
  }
  if (env?.ASSETS) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
  }
  return message(path, "Page not found", '<p><a href="/">Go to the home page</a> or <a href="/quote">request a quote</a>.</p>', 404);
}

export default {
  async fetch(request, env) {
    const response = await route(request, env);
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
};
