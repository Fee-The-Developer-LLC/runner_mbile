import config from "../site.config.json" with { type: "json" };
import { esc, layout } from "./html.js";
import { buildPages } from "./pages.js";
import { FORMS, PROFILE_FORM, renderForm, validate } from "./forms.js";
import { accountBody, authBody, joinBody } from "./account.js";
import { authenticate, clerkBrowser } from "./auth.js";
import { adminRoute, isStaff } from "./admin.js";
import { sentQuotes } from "./quotes.js";
import { alertNewRequest } from "./email.js";
import { getAccount, listRequests, saveAccount, saveRequest } from "./requests.js";

const PAGES = buildPages(config);
export const PUBLIC_PATHS = [...Object.keys(PAGES), ...Object.keys(FORMS), "/sign-in", "/sign-up"];
const MAX_BODY = 32 * 1024;

const SECURITY = {
  "content-security-policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

// Pages that run Clerk need the sources listed in Clerk's CSP guide.
const clerkCsp = (host) =>
  `default-src 'none'; script-src 'self' https://${host} https://challenges.cloudflare.com https://*.protect.clerk.com; connect-src 'self' https://${host} https://*.protect.clerk.com:*; img-src 'self' https://img.clerk.com; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-src https://challenges.cloudflare.com https://*.protect.clerk.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;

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
    ...(page.clerk ? { "content-security-policy": clerkCsp(page.clerk.host) } : {}),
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

const redirect = (location, status = 303) =>
  new Response(null, { status, headers: { ...SECURITY, location, "cache-control": "no-store" } });

const { contactEmail, contactPhoneDisplay } = config.public;
const NOT_SAVED = `Your request was not saved. Email ${contactEmail} or call ${contactPhoneDisplay}.`;

const logFailure = (event, error) => console.error(JSON.stringify({ event, error: String(error?.message || error) }));

// Shared checks for every form post. Returns { response } to stop, or { values, errors, ok }.
async function receive(request, url, form) {
  if (request.headers.get("origin") !== url.origin) {
    return { response: message(url.pathname, "Request blocked", "<p>Open the form on this site and send it again.</p>", 403) };
  }
  const { input, status } = await readForm(request);
  if (!input) return { response: message(url.pathname, "Request not accepted", "<p>Go back, shorten your request and send it again.</p>", status) };
  const result = validate(form, input);
  result.input = input;
  return input.get("company_url") ? { ...result, ok: false, failure: "Leave the hidden field empty and send again." } : result;
}

// Sends after the response when it can, so the buyer never waits on email.
const inBackground = async (ctx, promise) => (ctx?.waitUntil ? ctx.waitUntil(promise) : promise);

async function submitBuyback(request, env, url, ctx) {
  const { response, values, errors, failure, ok } = await receive(request, url, FORMS[url.pathname]);
  if (response) return response;
  if (!ok) return formPage(url.pathname, { values, errors, failure }, 422);
  try {
    const { organization, contact_name, email, phone, ...details } = values;
    const reference = await saveRequest(env?.DB, "buyback", { organization, contact_name, email, phone }, details);
    await inBackground(ctx, alertNewRequest(env, { kind: "buyback", reference, organization, quantity: details.quantity }));
    return redirect(`/received?ref=${reference}`);
  } catch (error) {
    logFailure("request_save_failed", error);
    return formPage(url.pathname, { values, failure: NOT_SAVED }, 503);
  }
}

const ACCOUNT_PATHS = ["/account", "/account/setup", "/quote", "/sign-in", "/sign-up"];

async function accountRoute(request, env, url, auth, ctx) {
  const path = url.pathname;
  const posting = request.method === "POST";
  const clerk = clerkBrowser(env);
  const page = (title, body, status = 200) => html({ path, title, description: `${title} for ${config.public.brand} business accounts.`, body, clerk, noindex: /^\/(account|admin)/.test(path) }, status);

  if (auth.state === "unavailable" || !clerk) {
    return message(path, "Accounts are unavailable", `<p>Email <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a> or call ${esc(contactPhoneDisplay)} for a quote.</p>`, 503);
  }
  const signedIn = auth.state === "signed-in";

  if (path === "/sign-in" || path === "/sign-up") {
    return signedIn ? redirect("/account") : page(path === "/sign-in" ? "Business Sign In" : "Open a Business Account", authBody(path, contactEmail));
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    if (!signedIn) return redirect(`/sign-in?redirect_url=${encodeURIComponent(`${url.origin}/admin`)}`);
    const notFound = () => message(path, "Page not found", '<p><a href="/">Go to the home page</a>.</p>', 404);
    if (!isStaff(env, auth.userId)) return notFound();
    try {
      if (!env.DB) throw new Error("DB binding is not configured");
      return await adminRoute({ request, env, url, userId: auth.userId, page, receive, redirect, notFound });
    } catch (error) {
      logFailure("admin_failed", error);
      return message(path, "That did not work", "<p>Nothing was confirmed as saved. Go back and check the request before you try again.</p>", 503);
    }
  }

  if (!signedIn) {
    if (!posting) return path === "/quote" ? page("Request a Quote", joinBody()) : redirect("/sign-in");
    // Keep what the buyer typed when a session ends mid-form.
    const form = path === "/quote" ? FORMS[path] : PROFILE_FORM;
    const { response, values } = await receive(request, url, form);
    return response || page(form.title, renderForm(path, form, { values, failure: "You are signed out. Sign in from another tab, then send this again." }), 401);
  }

  try {
    if (!env.DB) throw new Error("DB binding is not configured");
    const account = await getAccount(env.DB, auth.userId);

    if (path === "/account/setup") {
      const show = (state, status) => page(PROFILE_FORM.title, renderForm(path, PROFILE_FORM, state), status);
      if (!posting) return show({ values: account || {} });
      const { response, values, errors, failure, ok } = await receive(request, url, PROFILE_FORM);
      if (response) return response;
      if (!ok) return show({ values, errors, failure }, 422);
      try {
        await saveAccount(env.DB, auth.userId, values);
      } catch (error) {
        logFailure("account_save_failed", error);
        return show({ values, failure: "Your details were not saved. Try again." }, 503);
      }
      return redirect("/account");
    }

    if (!account) return redirect(path === "/account" && isStaff(env, auth.userId) ? "/admin" : "/account/setup");

    if (path === "/quote") {
      const form = FORMS[path];
      const before = `<div class="account-bar"><p>Quoting for <strong>${esc(account.organization)}</strong>. <a href="/account/setup">Edit company details</a></p><div id="user-button"></div></div>`;
      const show = (state, status) => page(form.title, renderForm(path, form, { ...state, before }), status);
      if (!posting) return show();
      const { response, values, errors, failure, ok } = await receive(request, url, form);
      if (response) return response;
      if (!ok) return show({ values, errors, failure }, 422);
      try {
        const reference = await saveRequest(env.DB, "quote", account, { buyer_type: account.buyer_type, ...values }, auth.userId);
        await inBackground(ctx, alertNewRequest(env, { kind: "quote", reference, organization: account.organization, quantity: values.quantity }));
        return redirect(`/account?sent=${reference}`);
      } catch (error) {
        logFailure("request_save_failed", error);
        return show({ values, failure: NOT_SAVED }, 503);
      }
    }

    return page("Business Account", accountBody(account, await listRequests(env.DB, auth.userId), await sentQuotes(env.DB, auth.userId), url.searchParams.get("sent"), config.public));
  } catch (error) {
    logFailure("account_failed", error);
    return page("Account Unavailable", `<section class="intro dark"><div class="wrap"><h1>We could not open your account</h1><p>Try again shortly, or email <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.</p></div></section>`, 503);
  }
}

async function route(request, env, ctx, authenticateRequest) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/api/health") return json({ ok: true, template: config.template, version: config.version });
  if (path === "/api/config") return json(config.public);
  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);

  if (path !== "/" && path.endsWith("/") && PUBLIC_PATHS.includes(path.slice(0, -1))) {
    return new Response(null, { status: 308, headers: { ...SECURITY, location: path.slice(0, -1) + url.search } });
  }
  if (ACCOUNT_PATHS.includes(path) || path === "/admin" || path.startsWith("/admin/")) {
    const methods = path.startsWith("/sign-") || path === "/account" ? ["GET", "HEAD"] : ["GET", "HEAD", "POST"];
    if (!methods.includes(request.method)) return text("Method not allowed", "text/plain", 405, { allow: methods.join(", ") });
    const auth = await authenticateRequest(request, env, config.public.domain);
    const response = auth.state === "redirect" ? new Response(null, { status: 307, headers: { "cache-control": "no-store" } }) : await accountRoute(request, env, url, auth, ctx);
    auth.headers?.forEach((value, name) => response.headers.append(name, value));
    return response;
  }
  if (FORMS[path] && request.method === "POST") return submitBuyback(request, env, url, ctx);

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

export const createWorker = (authenticateRequest) => ({
  async fetch(request, env, ctx) {
    const response = await route(request, env, ctx, authenticateRequest);
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
});

export default createWorker(authenticate);
