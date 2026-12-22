/* Erzeugt aus /src die fertigen HTML-Seiten.
   Quelle ist deutsch, Englisch steht in data-en bzw. data-en-<attribut>.
   Deutsch  -> /…        Englisch -> /en/…
   Aufruf: cd scripts && npm install && npm run generate */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const SITE = "https://www.luminary-studio.at";
const read = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const partial = (n) => read(join(SRC, "partials", n + ".html"));
const hash = (p) => createHash("sha1").update(read(join(ROOT, p))).digest("hex").slice(0, 8);
const V = { css: hash("css/style.css"), js: hash("js/main.js"), light: hash("js/light.js") };

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const include = (html) => html.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, n) => include(partial(n)));
const esc = (s) => s.replace(/&(?!\w+;|#)/g, "&amp;").replace(/"/g, "&quot;");
const urlFor = (path, lang) => (lang === "en" ? "/en/" : "/") + (path === "index.html" ? "" : path);

function translate(html, lang, hasEn) {
  const doc = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: true } });
  // Von außen nach innen: ersetzte Elemente enthalten keine alten Kinder mehr
  for (const el of doc.querySelectorAll("*")) {
    for (const [k, v] of Object.entries(el.attributes)) {
      if (!k.startsWith("data-en")) continue;
      if (lang === "en") {
        if (k === "data-en") el.set_content(v);
        else el.setAttribute(k.slice(8), v);
      }
      el.removeAttribute(k);
    }
  }
  if (lang === "en") {
    for (const a of doc.querySelectorAll("a[href]")) {
      const h = a.getAttribute("href");
      if (a.hasAttribute("hreflang") || !h.startsWith("/") || /^\/(impressum|datenschutz|assets)/.test(h)) continue;
      a.setAttribute("href", "/en" + h);
    }
  }
  return doc.toString();
}

const sitemap = [];
let count = 0;
for (const file of walk(join(SRC, "pages"))) {
  const path = relative(join(SRC, "pages"), file).replace(/\\/g, "/");
  const raw = read(file);
  const m = raw.match(/^<!--meta\n([\s\S]*?)\n-->\n/);
  if (!m) throw new Error("Meta-Block fehlt: " + path);
  const meta = JSON.parse(m[1]);
  const langs = meta.en ? ["de", "en"] : ["de"];

  for (const lang of langs) {
    const t = lang === "en" ? { ...meta, ...meta.en } : meta;
    const url = SITE + urlFor(path, lang);
    const alt = meta.en ? ["de", "en"].map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE + urlFor(path, l)}">`).join("\n  ")
      + `\n  <link rel="alternate" hreflang="x-default" href="${SITE + urlFor(path, "de")}">` : "";
    const other = meta.en ? urlFor(path, lang === "de" ? "en" : "de") : "/en/";
    const crumbs = t.crumbs ? { "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: t.crumbs.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + urlFor(p, lang) })) } : null;
    const ld = [t.ld && read(join(SRC, "partials", t.ld)), crumbs && JSON.stringify(crumbs, null, 2)]
      .filter(Boolean).map((s) => `<script type="application/ld+json">\n${s.trim()}\n</script>`).join("\n  ");

    const vars = {
      lang, title: esc(t.title), description: esc(t.description || ""), url, alternates: alt,
      robots: meta.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`,
      ogtitle: esc(t.ogtitle || t.title), ogdesc: esc(t.ogdesc || t.description || ""),
      ogtype: meta.ogtype || "website", oglocale: lang === "en" ? "en_GB" : "de_AT",
      ld, other, otherlang: lang === "de" ? "en" : "de",
      bodyclass: meta.bodyclass || "page", light: meta.hero ? `<script defer src="/js/light.js?v=${V.light}"></script>` : "",
      css: V.css, js: V.js, year: "2026",
    };
    let html = include(partial("layout").replace("{{content}}", () => raw.slice(m[0].length)));
    html = translate(html, lang, !!meta.en);
    html = html.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vars)) throw new Error(`Unbekannt: ${k} in ${path}`); return vars[k]; });
    html = html.replace(/\n\s*\n+/g, "\n");
    const out = join(ROOT, lang === "en" ? "en" : "", path);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html);
    count++;
    if (!meta.noindex) sitemap.push({ url, path, lastmod: meta.lastmod, en: !!meta.en });
  }
}

sitemap.sort((a, b) => a.url.length - b.url.length);
writeFileSync(join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemap.map((s) => `  <url>
    <loc>${s.url}</loc>
    <lastmod>${s.lastmod}</lastmod>${s.en ? ["de", "en"].map((l) => `
    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE + urlFor(s.path, l)}"/>`).join("") : ""}
  </url>`).join("\n")}
</urlset>
`);
console.log(count + " Seiten erzeugt");
