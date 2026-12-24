const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

const LOGO_HEIGHT = 182;

const NAV = [
  ["/", "Home"],
  ["/devices", "Device Catalog"],
  ["/services", "Services"],
  ["/industries", "Industries"],
  ["/buyback", "Buyback"],
  ["/government", "Government"],
];

const FOOTER = {
  "Hardware and exchange": [
    ["/devices/phones", "Phones"],
    ["/devices/tablets", "Tablets"],
    ["/devices/computers", "Computers"],
    ["/devices/accessories", "Accessories"],
    ["/buyback", "Device buyback"],
  ],
  Procurement: [
    ["/quote", "Request a quote"],
    ["/government", "Government"],
    ["/industries", "Industries"],
    ["/terms", "Quote and order terms"],
  ],
  Company: [
    ["/services", "Services"],
    ["/sign-up", "Open a business account"],
    ["/contact", "Contact"],
    ["/privacy", "Privacy"],
  ],
};

const link = (current) => ([href, label]) => {
  const active = current === href || (href !== "/" && current.startsWith(href + "/"));
  return `<li><a href="${href}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a></li>`;
};

export function layout(config, { path, title, description, body, noindex = false, clerk = null }) {
  const site = config.public;
  const hide = noindex || !config.launch.indexable;
  const fullTitle = path === "/" ? `${site.brand} | ${title}` : `${title} | ${site.brand}`;
  const canonical = `https://${site.domain}${path}`;
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.brand,
    legalName: site.legalName,
    url: `https://${site.domain}/`,
    email: site.contactEmail,
    telephone: site.contactPhone,
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
${hide ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<link rel="preload" href="/fonts/mulish.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">${JSON.stringify(organization).replace(/</g, "\\u003c")}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="utility"><div class="wrap"><span class="mono">Texas corporation, SOS file ${esc(config.procurement.sosFile)}</span><span>B2B only: businesses, schools, fleets, public agencies and resellers</span></div></div>
<header class="site-header"><div class="wrap bar">
<a class="logo" href="/"><img src="/img/logo.webp" alt="${esc(site.brand)}" width="360" height="${LOGO_HEIGHT}"></a>
<nav aria-label="Main"><ul>${NAV.map(link(path)).join("")}</ul></nav>
<div class="header-actions"><a href="/account">Business account</a><a class="button" href="/quote">Request a Quote</a></div>
</div></header>
<main id="main" tabindex="-1">${body}</main>
<footer class="site-footer"><div class="wrap footer-grid">
<div><img src="/img/logo.webp" alt="" width="360" height="${LOGO_HEIGHT}">
<p>${esc(site.legalName)}</p>
<p><a href="tel:${esc(site.contactPhone)}">${esc(site.contactPhoneDisplay)}</a><br><a href="mailto:${esc(site.contactEmail)}">${esc(site.contactEmail)}</a></p></div>
${Object.entries(FOOTER).map(([heading, links]) => `<nav aria-label="${esc(heading)}"><h2>${esc(heading)}</h2><ul>${links.map(link(path)).join("")}</ul></nav>`).join("")}
</div></footer>
${clerk ? `<script defer crossorigin="anonymous" src="https://${clerk.host}/npm/@clerk/ui@1/dist/ui.browser.js"></script>
<script defer crossorigin="anonymous" data-clerk-publishable-key="${esc(clerk.publishableKey)}" src="https://${clerk.host}/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>
<script defer src="/account.js"></script>` : ""}
</body>
</html>`;
}
