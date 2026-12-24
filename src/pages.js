import { esc } from "./html.js";

// Wording that depends on an unconfirmed process stays behind config.claims.
const preOwned = (c) => (c.claims.certifiedPreOwned ? "certified pre-owned" : "pre-owned");

const DEVICES = {
  phones: ["Phones", "Smartphones for field teams, offices, schools and resale.", ["Brand and model", "Storage size", "Unlocked or carrier-specific"]],
  tablets: ["Tablets", "Tablets for classrooms, kiosks, vehicles and mobile crews.", ["Brand and model", "Storage size", "Wi-Fi only or cellular"]],
  computers: ["Computers", "Laptops and desktops for offices, labs and remote staff.", ["Brand and model, or minimum specs", "Memory and storage", "Operating system"]],
  accessories: ["Accessories", "Chargers, cases, cables and peripherals to go with an order.", ["Device the accessory must fit", "Connector or size", "Quantity per device"]],
};

const BUYERS = {
  businesses: ["Businesses", "Equip a new team, replace aging devices or standardize on one model.", "Tell us who the devices are for, the models you already support and when they need to arrive."],
  schools: ["Schools", "Source classroom and staff devices in matching sets.", "Include the grade level or use, the number of classrooms and any purchasing deadline."],
  fleets: ["Fleets", "Phones and tablets for drivers, dispatch and field crews.", "Include carrier requirements, mounts or chargers, and how many vehicles or crews you run."],
  "public-agencies": ["Public agencies", "Device supply quotes for purchasing and program staff.", "Include the solicitation or requirement number, the specification and the response date."],
  resellers: ["Resellers", "Wholesale and bulk lots for businesses that resell devices.", "Include target models, the condition you can sell and the volume you buy."],
};

const cards = (base, items) =>
  `<ul class="cards">${Object.entries(items)
    .map(([slug, [name, summary]]) => `<li><h3><a href="${base}/${slug}">${esc(name)}</a></h3><p>${esc(summary)}</p></li>`)
    .join("")}</ul>`;

const intro = (heading, text, cta = "") =>
  `<section class="intro dark"><div class="wrap"><h1>${esc(heading)}</h1><p class="lead">${esc(text)}</p>${cta}</div></section>`;

const section = (heading, content, tone = "") => `<section${tone ? ` class="${tone}"` : ""}><div class="wrap"><h2>${esc(heading)}</h2>${content}</div></section>`;

const button = (href, label) => `<p><a class="button" href="${href}">${esc(label)}</a></p>`;

const steps = (c) => `<ol class="steps">
<li><h3>Send your device list</h3><p>Sign in to your business account and add models, quantity, condition and date.</p></li>
<li><h3>We source it</h3><p>${c.claims.provenanceChecked ? "We source the devices and check their provenance." : "We look for devices that match your list."}</p></li>
<li><h3>You get a priced quote</h3><p>Review it, ask questions, then approve it or send changes.</p></li>
</ol>`;

const PICTURED = ["phones", "tablets", "computers"];

const productCards = () =>
  `<ul class="cards products">${PICTURED
    .map((slug) => `<li><img src="/img/${slug}.webp" alt="" width="800" height="447" loading="lazy"><h3><a href="/devices/${slug}">${esc(DEVICES[slug][0])}</a></h3><p>${esc(DEVICES[slug][1])}</p></li>`)
    .join("")}</ul>`;

// AI-generated picture from the brand folder: always label it, never present it as RME premises.
const bench = `<figure><img src="/img/bench.webp" alt="Phones and tablets in trays on a workbench" width="900" height="502" loading="lazy"><figcaption>Illustration</figcaption></figure>`;

const services = (c) => `<ul class="cards pairs">
<li><h3>Wholesale supply</h3><p>Bulk phones, tablets, computers and accessories quoted to your models and specs.</p></li>
<li><h3>Contract and fleet orders</h3><p>Tell us about rollout dates and multiple delivery sites when you request a quote.</p></li>
<li><h3><a href="/buyback">Device buyback</a></h3><p>Ask for an offer on phones, tablets and computers you are retiring.</p></li>
${c.claims.dataWiping ? "<li><h3>Data wiping</h3><p>Buyback devices are wiped before resale.</p></li>" : `<li><h3><a href="/government">Government supply</a></h3><p>Company and NAICS details for purchasing staff.</p></li>`}
</ul>`;

const hero = (c) => `<section class="hero dark"><div class="wrap hero-grid"><div>
<h1>The B2B hardware and mobile exchange you can count on</h1>
<p class="lead">New and ${preOwned(c)} phones, tablets, computers and accessories for businesses, schools, fleets and public agencies.</p>
<p class="actions"><a class="button" href="/quote">Request a Quote</a> <a class="button secondary" href="/devices">Browse Device Catalog</a></p>
</div><img src="/img/computers.webp" alt="Two laptops, a desktop monitor and a workstation" width="1100" height="1100" fetchpriority="high"></div></section>`;

// Each fact appears only when its claim or term is approved in site.config.json.
const proof = (c) => {
  const items = [
    ...c.terms.highlights,
    c.claims.certifiedPreOwned && ["Certified pre-owned", "Available alongside new devices"],
    c.claims.provenanceChecked && ["Provenance", "Checked before we quote"],
    c.claims.grades && [c.claims.grades, "Condition grades"],
    c.claims.dataWiping && ["Data wiping", "On buyback devices"],
  ].filter(Boolean);
  return items.length ? `<section class="proof"><div class="wrap"><ul class="cards">${items.map(([v, l]) => `<li><strong>${esc(v)}</strong><p>${esc(l)}</p></li>`).join("")}</ul></div></section>` : "";
};

const faq = (c) => `<div class="faq">
<details open><summary>Who does ${esc(c.public.brand)} supply?</summary><p>Businesses, schools, fleets, public agencies and resellers. We do not sell to individual retail buyers.</p></details>
<details><summary>Do I need an account to get a quote?</summary><p>Yes. <a href="/sign-up">Open a business account</a>, add your company details, then send your device list. Your requests stay in your account.</p></details>
<details><summary>How long is a quote good for?</summary><p>${c.quotes.validHours} hours from the time we send it. After that, ask us for a new one.</p></details>
<details><summary>What are your order terms?</summary><p>${c.orders.minimumUnits}-unit minimum, wire transfer before shipping, and a 45-day warranty from the ship date. <a href="/terms">Read all terms</a>.</p></details>
<details><summary>What should I include in a quote request?</summary><p>Device models, quantity, new or pre-owned, and the date you need them.</p></details>
<details><summary>How does buyback start?</summary><p>Send the models, count, condition and location of the devices. <a href="/buyback">See what to prepare</a>.</p></details>
</div>`;

const facts = (rows) =>
  `<dl class="facts">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;

export function buildPages(c) {
  const site = c.public;
  const pages = {};
  const add = (path, title, description, body) => {
    pages[path] = { path, title, description, body };
  };

  add(
    "/",
    "B2B Phones, Tablets and Computers",
    `New and ${preOwned(c)} phones, tablets, computers and accessories for businesses, schools, fleets and public agencies.`,
    hero(c) +
      proof(c) +
      section("How quoting works", steps(c)) +
      section("Explore wholesale hardware", `${productCards()}<p>Need chargers, cases or peripherals? <a href="/devices/accessories">See accessories</a>.</p>`, "tint") +
      section("One partner for buying and retiring devices", `<div class="split">${bench}${services(c)}</div>`, "tint-2") +
      section("Organizations we supply", cards("/industries", BUYERS)) +
      section("Common questions", faq(c), "tint-2") +
      `<section class="dark"><div class="wrap cta"><div><h2>Ready for a quote?</h2><p>Send your device models, quantities and condition.</p></div>${button("/quote", "Request a Quote")}</div></section>`
  );

  add("/devices", "Devices", `New and ${preOwned(c)} phones, tablets, computers and accessories, quoted to your list.`,
    intro("Devices", "Quoted to your list. Pick a category to see what to include in your request.") +
      `<section><div class="wrap"><h2 class="visually-hidden">Categories</h2>${productCards()}${cards("/devices", { accessories: DEVICES.accessories })}</div></section>`);
  for (const [slug, [name, summary, include]] of Object.entries(DEVICES)) {
    add(`/devices/${slug}`, name, summary,
      intro(name, summary) +
        section("What to include", `<ul>${[...include, "Quantity", "New or pre-owned", "Date needed"].map((i) => `<li>${esc(i)}</li>`).join("")}</ul>${button("/quote", "Request a Quote")}`));
  }

  add("/industries", "Industries", "Device supply for businesses, schools, fleets, public agencies and resellers.",
    intro("Industries we supply", "We quote organizations, not individual retail buyers.") +
      `<section><div class="wrap"><h2 class="visually-hidden">Buyers</h2>${cards("/industries", BUYERS)}</div></section>`);
  for (const [slug, [name, summary, include]] of Object.entries(BUYERS)) {
    add(`/industries/${slug}`, name, summary,
      intro(name, summary) +
        section("Help us quote it right", `<p>${esc(include)}</p>${button("/quote", "Request a Quote")}`) +
        (slug === "public-agencies" ? section("Procurement details", `<p><a href="/government">See our company and NAICS details</a>.</p>`) : ""));
  }

  add("/services", "Services", "Wholesale device supply, contract and fleet orders, and bulk buyback.",
    intro("Services", "Device supply and buyback for organizations.") + section("What we do", services(c)) + section("How quoting works", steps(c), "tint-2"));

  add("/buyback", "Device Buyback", "Bulk buyback for organizations retiring phones, tablets and computers.",
    intro("Retiring devices?", "Ask about bulk buyback for phones, tablets and computers your organization no longer needs.", button("/buyback/request", "Request a buyback offer")) +
      section("What to send", "<ul><li>Brand and model of each device type</li><li>How many of each</li><li>Condition, including damaged or non-working units</li><li>City and state where they are located</li></ul>") +
      section("How buyback offers work", facts(Object.entries(c.terms.groups.Buyback)), "tint-2") +
      section("Before devices leave your hands", `<ul><li>Back up anything you need to keep.</li><li>Sign out of accounts and turn off activation locks.</li><li>Release devices from your management system.</li><li>Tell us about any data-handling requirements in your request.</li></ul>${c.claims.dataWiping ? "<p>Buyback devices are wiped before resale.</p>" : ""}`));

  const p = c.procurement;
  const identity = [["Legal name", site.legalName], ["Entity type", p.entityType], ["Texas SOS file number", p.sosFile]];
  if (p.uei) identity.push(["UEI", p.uei]);
  if (p.cage) identity.push(["CAGE", p.cage]);
  for (const r of p.registrations) identity.push([r.name, r.value]);
  add("/government", "Government Procurement", `Company and NAICS details for purchasing staff considering ${site.brand}.`,
    intro("Government procurement", "Company details for contracting and purchasing staff.", button("/quote", "Send a requirement")) +
      section("Company", facts(identity) + (p.uei && p.cage ? "" : "<p>Registration identifiers will be listed here once they are issued and confirmed.</p>")) +
      section("NAICS codes", facts(p.naics.map((n) => [n.code + (n.primary ? " (primary)" : ""), n.title]))) +
      section("What to send", "<ul><li>Requirement or solicitation number</li><li>Specification and quantity</li><li>Delivery location and date</li><li>Response deadline</li></ul>"));

  add("/terms", "Quote and Order Terms", "Minimum order, payment, shipping, warranty, returns and buyback terms.",
    intro("Quote and order terms", "What to expect before you commit to an order.") +
      section("Quotes", `<p>Each quote and its price are good for ${c.quotes.validHours} hours from the time we send it. Sending a request does not place an order. Nothing is ordered until you approve a written quote.</p>`) +
      Object.entries(c.terms.groups).map(([heading, rows], i) => section(heading, facts(Object.entries(rows)), i % 2 ? "" : "tint-2")).join("") +
      section("Questions", `<p>Ask us before you approve a quote.</p>${button("/contact", "Contact us")}`));

  add("/contact", "Contact", `Call or email ${site.brand}.`,
    intro("Contact", "For pricing, the quote form gets us the details we need.") +
      section("Reach us", facts([]).replace("</dl>", `<div><dt>Phone</dt><dd><a href="tel:${esc(site.contactPhone)}">${esc(site.contactPhoneDisplay)}</a></dd></div><div><dt>Email</dt><dd><a href="mailto:${esc(site.contactEmail)}">${esc(site.contactEmail)}</a></dd></div></dl>`) + button("/quote", "Request a Quote")));

  add("/privacy", "Privacy", "What our request forms collect and how to ask about it.",
    intro("Privacy", "What we collect when you send a request.") +
      section("What the forms collect", "<p>Your organization, contact details and the device information you enter. We use it to review and answer your request.</p>") +
      section("Business accounts", "<p>Sign-up and sign-in are handled by Clerk, our account provider. We store your company details and quote requests against your account.</p>") +
      section("What not to send", "<p>Do not enter serial numbers, IMEIs, tax certificates, bank details or passwords in the forms.</p>") +
      section("Questions or removal", `<p>Email <a href="mailto:${esc(site.contactEmail)}">${esc(site.contactEmail)}</a> to ask about or remove information you sent.</p>`));

  return pages;
}
