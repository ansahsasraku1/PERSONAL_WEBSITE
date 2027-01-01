/* =====================================================================
   main.js — loads the content files in /content and builds every page.
   Content is edited in the admin panel (Pages CMS) or directly in the
   JSON files in /content. You rarely need to touch this file.
   ===================================================================== */

(function () {
  "use strict";

  const page = document.body.dataset.page || "home";
  const FILES = ["settings", "profile", "home", "about", "projects", "research", "volunteer", "gallery", "posts", "services", "banners", "availability"];

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s = "") => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const has = v => v !== undefined && v !== null && String(v).trim() !== "";
  const arr = v => (Array.isArray(v) ? v : []);
  const isExternal = url => /^(https?:)?\/\//.test(url || "");
  const slugify = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
  const postSlug = p => has(p.slug) ? slugify(p.slug) : slugify(p.title);
  const postUrl = p => `post.html?p=${encodeURIComponent(postSlug(p))}`;
  // Paths saved by the admin panel start with "/" — make them work everywhere
  const src = p => (has(p) && p.startsWith("/") && !p.startsWith("//") ? p.slice(1) : p);

  function niceDate(d) {
    if (!has(d)) return "";
    const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return d;
    const dt = new Date(+m[1], +m[2] - 1, +m[3]); // local date, no timezone shift
    return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  /* ---------- tiny Markdown renderer (for blog posts & about) ---------- */
  function inline(t) {
    return t
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => `<img src="${src(u)}" alt="${a}" loading="lazy">`)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, a, u) => `<a href="${src(u)}"${isExternal(u) ? ' target="_blank" rel="noopener"' : ""}>${a}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^_]+)__/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function md(text) {
    if (!has(text)) return "";
    const s = String(text).trim();
    if (/^<(p|h\d|ul|ol|div|figure|img|blockquote)[\s>]/i.test(s)) return s; // already HTML
    return esc(s).replace(/\r/g, "").split(/\n{2,}/).map(block => {
      const lines = block.split("\n");
      const h = block.match(/^(#{1,4})\s+(.*)$/);
      if (h && lines.length === 1) { const n = Math.min(h[1].length + 1, 4); return `<h${n}>${inline(h[2])}</h${n}>`; }
      if (lines.every(l => /^\s*[-*+]\s+/.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*+]\s+/, ""))}</li>`).join("")}</ul>`;
      if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
      if (lines.every(l => /^&gt;\s?/.test(l))) return `<blockquote>${inline(lines.map(l => l.replace(/^&gt;\s?/, "")).join("<br>"))}</blockquote>`;
      if (/^!\[[^\]]*\]\([^)]+\)$/.test(block)) return `<figure>${inline(block)}</figure>`;
      return `<p>${inline(lines.join("<br>"))}</p>`;
    }).join("\n");
  }

  /* ---------- icons ---------- */
  const I = {
    mail: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
    whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2 1-.5 1.7c-3.5.3-7.5-3.7-7.2-7.2L10.7 8l1 2z"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
    github: '<path d="M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    research: '<path d="M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4A1.5 1.5 0 0 0 20 19l-6-10V3"/><path d="M8 3h8M7 15h10"/>',
    scholar: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
    orcid: '<circle cx="12" cy="12" r="9"/><path d="M9 10v6M9 7.5v.01M12 16v-6h2a3 3 0 0 1 0 6z"/>',
    x: '<path d="M4 4l16 16M20 4 4 20"/>',
    youtube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
    facebook: '<path d="M14 21v-8h3l.5-3.5H14V7.5c0-1 .4-1.6 1.7-1.6H18V2.8A20 20 0 0 0 15.3 2.6C12.7 2.6 11 4.2 11 7v2.5H8V13h3v8"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5v.01"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || I.link}</svg>`;
  const categoryIcon = { Geospatial: "map", Software: "code", Research: "research", Education: "people" };

  /* ---------- links & buttons (style chosen in the admin panel) ---------- */
  function linkHtml(l) {
    if (!l || !has(l.url) || !has(l.label)) return "";
    const url = src(l.url);
    const ext = isExternal(url) ? ' target="_blank" rel="noopener"' : "";
    const isFile = /\.(pdf|docx?|pptx?|xlsx?|zip)$/i.test(url);
    const ic = isExternal(url) ? icon("ext") : isFile ? icon("download") : icon("arrow");
    if (l.style === "link") return `<a class="text-link" href="${esc(url)}"${ext}>${esc(l.label)} ${ic}</a>`;
    const cls = l.style === "outline" ? "btn btn--ghost" : "btn btn--primary";
    return `<a class="${cls}" href="${esc(url)}"${ext}>${esc(l.label)} ${ic}</a>`;
  }
  const linksRow = (list, extra = "") => {
    const h = arr(list).map(linkHtml).join("");
    return h ? `<div class="btn-row ${extra}">${h}</div>` : "";
  };

  function imgOr(path, alt, fallbackHtml) {
    if (!has(path)) return fallbackHtml;
    const fb = encodeURIComponent(fallbackHtml).replace(/'/g, "%27");
    return `<img src="${esc(src(path))}" alt="${esc(alt)}" loading="lazy" onerror="this.outerHTML=decodeURIComponent('${fb}')">`;
  }
  function photoPlaceholder(path, label = "Add photo") {
    const file = (path || "").split("/").pop();
    return `<div class="photo-ph"><div>${icon("camera")}${esc(label)}${file ? `<br>${esc(file)}` : ""}</div></div>`;
  }

  /* ---------- load content ---------- */
  async function loadAll() {
    const results = await Promise.all(FILES.map(f =>
      fetch(`content/${f}.json`, { cache: "no-cache" })
        .then(r => { if (!r.ok) throw new Error(f); return r.json(); })
        .catch(() => null)
    ));
    const S = {};
    FILES.forEach((f, i) => (S[f] = results[i]));
    return S;
  }

  function showLoadError() {
    document.body.insertAdjacentHTML("afterbegin", `
      <div style="padding:20px;background:#d1495b;color:#fff;font:600 16px/1.5 system-ui;text-align:center">
        The website content couldn't load. If you opened this file by double-clicking, open it with
        <b>Live Server</b> in VS Code instead (right-click index.html → Open with Live Server).
      </div>`);
  }

  /* ===================================================================== */
  function start(S) {
    const P = S.profile || {};
    const CFG = S.settings || {};
    const posts = arr(S.posts).filter(p => p.published !== false)
      .sort((a, b) => (b.featured === true) - (a.featured === true) || String(b.date).localeCompare(String(a.date)));
    const postsByDate = [...posts].sort((a, b) => String(b.date).localeCompare(String(a.date)));

    document.documentElement.setAttribute("data-theme", CFG.theme || "gold");
    {
      const pc = (v) => { const n = parseFloat(v); return (isFinite(n) && n > 20 && n < 300 ? n : 100) / 100; };
      document.documentElement.style.setProperty("--ts", pc(CFG.text_size));
      document.documentElement.style.setProperty("--hs", pc(CFG.heading_size));
    }
    // Text alignment and banner shape (Site settings)
    {
      const rootEl = document.documentElement;
      rootEl.dataset.titleAlign = ["left", "center"].includes(CFG.title_align) ? CFG.title_align : "left";
      rootEl.dataset.textAlign = ["left", "center", "justify"].includes(CFG.text_align) ? CFG.text_align : "left";
      rootEl.dataset.banner = ["slim", "standard", "tall"].includes(CFG.banner_shape) ? CFG.banner_shape : "standard";
      const ov = parseFloat(CFG.banner_overlay);
      rootEl.style.setProperty("--shade", Math.min(0.9, Math.max(0, (isFinite(ov) ? ov : 50) / 100)));
    }
    // Full-width photo banner with a fixed shape; moves the page title onto the photo
    function addBanner(section, image, focusText, titleEl) {
      const focus = /^\s*\d{1,3}(\.\d+)?%\s+\d{1,3}(\.\d+)?%\s*$/.test(focusText || "") ? focusText.trim() : "50% 50%";
      const banner = document.createElement("div");
      banner.className = "banner";
      banner.innerHTML = `<img src="${esc(src(image))}" alt="" fetchpriority="high" style="object-position:${esc(focus)}"><div class="banner-shade"></div><div class="container banner-title"></div>`;
      const img = banner.querySelector("img");
      img.onerror = () => { // photo missing: put the title back and remove the banner
        if (titleEl) section.querySelector(".container")?.prepend(titleEl);
        banner.remove(); section.classList.remove("has-banner");
      };
      if (titleEl) banner.querySelector(".banner-title").append(titleEl);
      section.classList.add("has-banner");
      section.prepend(banner);
    }

    // Logo (uploaded in the admin) or initials
    const brandMark = () => has(P.logo)
      ? `<span class="brand-mark brand-mark--img"><img src="${esc(src(P.logo))}" alt="" onerror="this.parentNode.textContent='${esc(P.initials || "")}'"></span>`
      : `<span class="brand-mark">${esc(P.initials || "")}</span>`;
    if (has(P.logo)) { const fav = document.querySelector('link[rel="icon"]'); if (fav) { fav.href = src(P.logo); fav.removeAttribute("type"); } }

    const NAV = [
      { id: "home", label: "Home", href: "index.html" },
      { id: "about", label: "About", href: "about.html" },
      { id: "projects", label: "Projects", href: "projects.html" },
      { id: "research", label: "Research", href: "research.html" },
      { id: "volunteer", label: "Volunteering", href: "volunteer.html" },
      { id: "blog", label: "Blog", href: "blog.html" },
      { id: "gallery", label: "Gallery", href: "gallery.html" }
    ];
    const activeId = page === "post" ? "blog" : page;

    /* header */
    const hdr = $("#site-header");
    if (hdr) {
      hdr.outerHTML = `
      <header class="site-header">
        <nav class="container nav" aria-label="Main">
          <a href="index.html" class="brand" aria-label="${esc(P.name)} — home">
            ${brandMark()}
            <span class="brand-name">${esc(P.name)}</span>
          </a>
          <button class="menu-toggle" aria-label="Open menu" aria-expanded="false"><span></span><span></span><span></span></button>
          <ul class="nav-links">
            ${NAV.map(n => `<li><a href="${n.href}" class="${n.id === activeId ? "active" : ""}" ${n.id === activeId ? 'aria-current="page"' : ""}>${n.label}</a></li>`).join("")}
            <li class="nav-cta"><a href="contact.html" class="btn btn--primary btn--small">Contact &amp; Book</a></li>
          </ul>
        </nav>
      </header>`;
      const toggle = $(".menu-toggle");
      toggle.addEventListener("click", () => {
        const open = document.body.classList.toggle("menu-open");
        toggle.setAttribute("aria-expanded", open);
      });
    }

    const socialLinks = () => arr(P.socials).filter(l => has(l.url)).map(l =>
      `<a class="social" href="${esc(l.url)}" ${isExternal(l.url) ? 'target="_blank" rel="noopener"' : ""} aria-label="${esc(l.label)}" title="${esc(l.label)}">${icon(l.icon)}</a>`).join("");

    const newsletterForm = id => `
      <form class="newsletter js-form" data-form="newsletter" novalidate>
        <label class="sr-only" for="nl-email-${id}">Email address</label>
        <input id="nl-email-${id}" type="email" name="email" placeholder="you@example.com" required>
        <input type="text" name="_gotcha" class="hp" tabindex="-1" autocomplete="off">
        <button class="btn btn--primary" type="submit">Subscribe</button>
        <p class="form-status" role="status" style="flex-basis:100%"></p>
      </form>`;

    /* contour lines */
    $$(".js-contours").forEach(el => {
      let paths = "";
      for (let i = 0; i < 14; i++) {
        const y = 40 + i * 48, a = 30 + (i % 4) * 12;
        paths += `<path d="M-50 ${y} C 200 ${y - a}, 380 ${y + a}, 620 ${y - a / 2} S 1000 ${y + a}, 1250 ${y - a / 3} S 1500 ${y + a / 2}, 1700 ${y}"/>`;
      }
      el.insertAdjacentHTML("afterbegin", `<svg class="contours" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${paths}</svg>`);
    });

    /* ---------- reusable cards ---------- */
    function projectCard(p) {
      const ph = `<div class="ph">${icon(categoryIcon[p.category] || "code")}</div>`;
      const links = arr(p.links).map(l => linkHtml({ ...l, style: l.style === "button" || l.style === "outline" ? l.style : "link" })).join("");
      return `
        <article class="project-card reveal" data-category="${esc(p.category)}">
          <div class="project-media">${imgOr(p.image, p.title, ph)}</div>
          <div class="project-body">
            <div class="project-meta">
              ${has(p.category) ? `<span class="badge">${esc(p.category)}</span>` : ""}
              ${has(p.status) ? `<span class="badge badge--status muted">${esc(p.status)}</span>` : ""}
              ${has(p.year) ? `<span class="muted">${esc(p.year)}</span>` : ""}
            </div>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.summary)}</p>
            ${arr(p.highlights).length ? `<details class="project-details"><summary>Key details</summary><ul>${arr(p.highlights).map(h => `<li>${esc(h)}</li>`).join("")}</ul></details>` : ""}
            <div class="tags">${arr(p.tech).map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>
            ${links ? `<div class="project-links">${links}</div>` : ""}
          </div>
        </article>`;
    }

    function postCard(p, extraClass = "") {
      const ph = `<div class="ph">${icon("book")}</div>`;
      return `
        <a class="post-card reveal ${extraClass}" href="${postUrl(p)}" data-category="${esc(p.category || "")}">
          <div class="post-card-media">${imgOr(p.cover, p.title, ph)}
            ${has(p.category) ? `<span class="post-card-cat">${esc(p.category)}</span>` : ""}
          </div>
          <div class="post-card-body">
            <time>${esc(niceDate(p.date))}</time>
            <h3>${esc(p.title)}</h3>
            ${has(p.summary) ? `<p>${esc(p.summary)}</p>` : ""}
            <span class="text-link">Read more ${icon("arrow")}</span>
          </div>
        </a>`;
    }

    function galleryItem(g, i) {
      const meta = [g.date, g.location].filter(has).join(" · ");
      return `
        <button class="gallery-item reveal" data-index="${i}" data-category="${esc(g.category || "")}" aria-label="Open photo: ${esc(g.caption)}">
          ${imgOr(g.image, g.caption, photoPlaceholder(g.image))}
          ${has(g.caption) || meta ? `<figcaption>${esc(g.caption)}${meta ? `<small>${esc(meta)}</small>` : ""}</figcaption>` : ""}
        </button>`;
    }

    function filterChips(items, target) {
      const cats = [...new Set(items.map(x => x.category).filter(has))];
      if (cats.length < 2) return "";
      return `<div class="filters" role="group" aria-label="Filter" data-target="${target}">
        <button class="chip active" data-filter="*">All</button>
        ${cats.map(c => `<button class="chip" data-filter="${esc(c)}">${esc(c)}</button>`).join("")}
      </div>`;
    }

    function carousel(id, itemsHtml) {
      return `
        <div class="carousel" id="${id}">
          <div class="carousel-track" tabindex="0" aria-label="Latest posts">${itemsHtml}</div>
          <div class="carousel-nav">
            <button class="lb-btn carousel-prev" aria-label="Previous">${icon("left")}</button>
            <button class="lb-btn carousel-next" aria-label="Next">${icon("arrow")}</button>
          </div>
        </div>`;
    }
    function bindCarousels() {
      $$(".carousel").forEach(c => {
        const track = $(".carousel-track", c);
        const step = dir => track.scrollBy({ left: dir * (track.clientWidth * 0.85), behavior: "smooth" });
        $(".carousel-prev", c).onclick = () => step(-1);
        $(".carousel-next", c).onclick = () => step(1);
        track.addEventListener("keydown", e => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); });
      });
    }

    const emptyBox = (title, text) => `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
    const fill = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
    const lines = t => esc(t || "").replace(/\n/g, "<br>");

    /* ---------- PAGES ---------- */
    const R = {};

    R.home = () => {
      const H = S.home || {};
      fill("#hero-coord", `<span class="dot"></span>${esc(P.coordinates)} — ${esc((P.location || "").split(",")[0].toUpperCase())}, GHANA`);
      fill("#hero-title", esc(P.title));
      // Big name + tagline lines underneath
      const tagline = `${lines(H.headline)}${has(H.headline_highlight) ? `<br><em>${esc(H.headline_highlight)}</em>` : ""}`;
      if (has(H.hero_name)) {
        fill("#hero-h1", esc(H.hero_name));
        if (has(H.headline) || has(H.headline_highlight)) fill("#hero-tagline", tagline); else $("#hero-tagline")?.remove();
      } else {
        fill("#hero-h1", tagline);
        $("#hero-tagline")?.remove();
      }
      // Size controls (Home page → sizes)
      const pct = (v, d = 100) => { const n = parseFloat(v); return (isFinite(n) && n > 20 && n < 300 ? n : d) / 100; };
      const root = document.documentElement.style;
      root.setProperty("--name-scale", pct(H.name_size));
      root.setProperty("--tag-scale", pct(H.headline_size));
      // Top banner photo: only your name sits on the photo; the rest sits below it
      const hero = $("#hero");
      if (hero && has(H.hero_image)) addBanner(hero, H.hero_image, H.hero_focus, $("#hero-h1"));
      fill("#hero-lead", inline(esc(H.intro || "")));
      fill("#hero-buttons", arr(H.buttons).map(linkHtml).join(""));
      const mono = `<div class="monogram"><div>${esc(P.initials)}<small>ADD YOUR PHOTO</small></div></div>`;
      fill("#portrait", imgOr(P.photo, P.name, mono));
      fill("#portrait-tag", has(P.availability) ? `<i></i>${esc(P.availability)}` : "");
      if (!has(P.availability)) $("#portrait-tag")?.remove();

      fill("#stats", arr(H.stats).map(s => {
        const m = String(s.value).match(/^(\d+)(.*)$/);
        const val = m ? `${m[1]}<span>${esc(m[2])}</span>` : esc(s.value);
        return `<div class="stat reveal"><div class="stat-value">${val}</div><div class="stat-label">${esc(s.label)}</div></div>`;
      }).join(""));

      fill("#pillars-title", esc(H.pillars_title));
      fill("#pillars-text", esc(H.pillars_text));
      fill("#pillars", arr(H.pillars).map(p => `
        <div class="pillar reveal">
          <div class="pillar-icon">${icon(p.icon)}</div>
          <h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>
        </div>`).join(""));

      // Blog carousel
      const latest = posts.slice(0, 10);
      if (latest.length) fill("#home-posts", carousel("posts-carousel", latest.map(p => postCard(p, "carousel-item")).join("")));
      else $("#home-posts-section")?.remove();

      fill("#featured", arr(S.projects).filter(p => p.featured).slice(0, 3).map(projectCard).join(""));

      fill("#home-research", arr(S.research).slice(0, 3).map(x => `
        <li><div class="tl-date">${esc(x.year)}</div><div class="tl-body"><h3>${esc(x.title)}</h3><p>${esc(x.venue)}</p></div></li>`).join(""));
      fill("#home-volunteer", arr(S.volunteer).slice(0, 3).map(x => `
        <li><div class="tl-date">${esc(x.period)}</div><div class="tl-body"><h3>${esc(x.role)} — ${esc(x.org)}</h3><p>${esc(x.summary)}</p></div></li>`).join(""));

      const g = arr(S.gallery);
      if (g.length) {
        fill("#home-gallery", g.slice(0, 3).map(galleryItem).join(""));
        $$("#home-gallery .gallery-item").forEach(b => (b.onclick = () => (location.href = "gallery.html")));
      } else $("#home-gallery-section")?.remove();

      fill("#cta-title", esc(H.cta_title));
      fill("#cta-buttons", arr(H.cta_buttons).map(linkHtml).join(""));
    };

    R.about = () => {
      const A = S.about || {};
      fill("#page-h1", lines(A.headline));
      fill("#page-sub", esc(A.subtitle));
      fill("#about-intro", esc(A.intro));
      fill("#about-prose", md(A.body) + linksRow(A.buttons, "about-buttons"));
      fill("#facts", `
        <h3>At a glance</h3>
        <dl style="margin:0">${arr(A.facts).map(f => `<div class="fact"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>
        ${has(P.cv) ? `<a class="btn btn--primary" href="${esc(src(P.cv))}" download>${icon("download")} Download CV</a>` : ""}
        <a class="btn btn--ghost" href="contact.html" style="margin-top:12px">Get in touch</a>`);
      fill("#values", arr(A.values).map(v => `<div class="value reveal"><h3>${esc(v.title)}</h3><p>${esc(v.text)}</p></div>`).join(""));
      fill("#skills", arr(A.skills).map(g => `
        <div class="skill-group reveal"><h3>${esc(g.group)}</h3><div class="tags">${arr(g.items).map(i => `<span class="tag">${esc(i)}</span>`).join("")}</div></div>`).join(""));
      fill("#timeline", arr(A.timeline).map(t => `
        <li class="reveal"><div class="tl-date">${esc(t.date)}</div><div class="tl-body"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></li>`).join(""));
    };

    R.projects = () => {
      const list = arr(S.projects);
      fill("#project-filters", filterChips(list, "#project-grid"));
      fill("#project-grid", list.length ? list.map(projectCard).join("") : emptyBox("Projects coming soon", ""));
    };

    R.research = () => {
      fill("#research-list", arr(S.research).map(r => `
        <article class="research-item reveal">
          <div class="research-type muted">${esc(r.type)}<strong>${esc(r.year)}</strong></div>
          <div>
            <h3>${esc(r.title)}</h3>
            ${has(r.venue) ? `<div class="research-venue">${esc(r.venue)}</div>` : ""}
            <p>${esc(r.summary)}</p>
            <div class="tags">${arr(r.tags).map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>
            ${linksRow(r.links, "item-links")}
          </div>
        </article>`).join(""));
    };

    R.volunteer = () => {
      fill("#volunteer-list", arr(S.volunteer).map(v => `
        <article class="vol-card reveal">
          <div><div class="vol-period">${esc(v.period)}</div><div class="vol-role">${esc(v.role)}</div></div>
          <div>
            <h3>${esc(v.org)}</h3>
            <p>${esc(v.summary)}</p>
            ${arr(v.highlights).length ? `<ul>${arr(v.highlights).map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
            ${has(v.image) ? imgOr(v.image, v.org, "") : ""}
            ${linksRow(v.links, "item-links")}
          </div>
        </article>`).join(""));
    };

    R.gallery = () => {
      const g = arr(S.gallery);
      fill("#gallery-filters", filterChips(g, "#gallery-grid"));
      fill("#gallery-grid", g.map(galleryItem).join(""));
      bindLightbox($$("#gallery-grid .gallery-item"), g.map(x => ({ src: x.image, caption: x.caption, meta: [x.date, x.location, x.category].filter(has).join(" · "), link: x.link })));
    };

    R.blog = () => {
      fill("#post-filters", filterChips(postsByDate, "#post-grid"));
      fill("#post-grid", postsByDate.length ? postsByDate.map(p => postCard(p)).join("")
        : emptyBox("First posts coming soon", "I'll be sharing notes from fieldwork, research and STEM outreach. Subscribe below to get them first."));
    };

    R.post = () => {
      const slug = new URLSearchParams(location.search).get("p");
      const i = postsByDate.findIndex(p => postSlug(p) === slug);
      const p = postsByDate[i];
      if (!p) {
        fill("#post-h1", "Post not found");
        fill("#post-meta", "");
        fill("#post-article", `<p>This post may have been moved or unpublished.</p><a class="btn btn--primary" href="blog.html">See all posts</a>`);
        return;
      }
      document.title = `${p.title} — ${P.name}`;
      $('meta[name="description"]')?.setAttribute("content", p.summary || p.title);
      fill("#post-h1", esc(p.title));
      fill("#post-meta", [niceDate(p.date), p.category].filter(has).map(esc).join(" · "));
      const photos = arr(p.photos).filter(x => has(x.image));
      fill("#post-article", `
        ${has(p.cover) ? `<figure class="post-cover">${imgOr(p.cover, p.title, "")}</figure>` : ""}
        ${has(p.summary) ? `<p class="post-lede">${esc(p.summary)}</p>` : ""}
        <div class="prose post-body">${md(p.body)}</div>
        ${photos.length ? `<h2 class="post-sub">Photos</h2><div class="gallery post-photos">${photos.map((x, k) => galleryItem({ image: x.image, caption: x.caption }, k)).join("")}</div>` : ""}
        ${linksRow(p.links, "post-links")}
        <div class="post-share">
          <button class="btn btn--ghost btn--small" id="share-btn">${icon("share")} Share this post</button>
          <span class="form-status" id="share-status"></span>
        </div>`);
      if (photos.length) bindLightbox($$(".post-photos .gallery-item"), photos.map(x => ({ src: x.image, caption: x.caption })));

      const newer = postsByDate[i - 1], older = postsByDate[i + 1];
      fill("#post-pager", `
        ${older ? `<a class="pager-link" href="${postUrl(older)}"><small>← Older</small>${esc(older.title)}</a>` : "<span></span>"}
        ${newer ? `<a class="pager-link pager-next" href="${postUrl(newer)}"><small>Newer →</small>${esc(newer.title)}</a>` : "<span></span>"}`);

      $("#share-btn").onclick = async () => {
        const st = $("#share-status");
        try {
          if (navigator.share) { await navigator.share({ title: p.title, url: location.href }); return; }
          await navigator.clipboard.writeText(location.href);
          st.className = "form-status ok"; st.textContent = "Link copied!";
        } catch { st.className = "form-status"; st.textContent = location.href; }
      };
    };

    R.contact = () => {
      const phoneDigits = String(P.phone || "").replace(/\D/g, "");
      fill("#contact-list", `
        ${has(P.email) ? `<li><small>Email</small><a href="mailto:${esc(P.email)}">${esc(P.email)}</a></li>` : ""}
        ${has(P.phone) ? `<li><small>Phone / WhatsApp</small><a href="https://wa.me/${esc(phoneDigits)}" target="_blank" rel="noopener">${esc(P.phone)}</a></li>` : ""}
        ${has(P.location) ? `<li><small>Location</small><span style="font-weight:700;font-size:18px">${esc(P.location)}</span></li>` : ""}`);
      fill("#contact-socials", socialLinks());
      fill("#services", arr(S.services).map(s => `<div class="service reveal"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join(""));
      if (has(CFG.booking_url)) {
        fill("#booking-area", `<iframe class="booking-embed" src="${esc(CFG.booking_url)}" title="Book an appointment" loading="lazy"></iframe>
          <p class="form-note" style="margin-top:12px">Calendar not loading? <a href="${esc(CFG.booking_url)}" target="_blank" rel="noopener">Open the booking page</a>.</p>`);
      }
      if ($("#booking-cal")) bookingCalendar(S.availability || {});
      $$(".tab").forEach(tab => tab.addEventListener("click", () => {
        $$(".tab").forEach(t => { t.classList.toggle("active", t === tab); t.setAttribute("aria-selected", t === tab); });
        $$(".tab-panel").forEach(p => (p.hidden = p.id !== tab.dataset.panel));
      }));
      const hash = location.hash.replace("#", "");
      $(`.tab[data-panel="panel-${hash}"]`)?.click();
    };

    /* ---------- booking calendar (Availability in the admin) ---------- */
    function bookingCalendar(A) {
      const box = $("#booking-cal"), input = $("#b-date");
      const pad = n => String(n).padStart(2, "0");
      const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const notice = Math.max(0, parseInt(A.min_notice_days, 10) || 0);
      const first = new Date(today); first.setDate(first.getDate() + notice);
      const ahead = Math.min(24, Math.max(1, parseInt(A.months_ahead, 10) || 6));
      const last = new Date(today.getFullYear(), today.getMonth() + ahead + 1, 0);
      const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
      const off = A.weekly_off || {};
      const periods = arr(A.periods).filter(p => /^\d{4}-\d{2}-\d{2}/.test(p.from || ""))
        .map(p => ({ ...p, from: String(p.from).slice(0, 10), to: /^\d{4}-\d{2}-\d{2}/.test(p.to || "") ? String(p.to).slice(0, 10) : String(p.from).slice(0, 10) }));
      if (has(A.intro)) fill("#booking-intro", esc(A.intro));

      // meeting places
      const sel = $("#b-mode");
      if (sel) {
        const places = arr(A.in_person_locations).filter(has);
        sel.innerHTML = `<option>Online (Google Meet / Zoom)</option><option>Phone / WhatsApp call</option>` +
          places.map(p => `<option value="In person — ${esc(p)}">In person — ${esc(p)}</option>`).join("") +
          (A.allow_other_location !== false ? `<option value="other">In person — somewhere else…</option>` : "");
        const locField = $("#b-location-field"), loc = $("#b-location");
        sel.addEventListener("change", () => {
          const other = sel.value === "other";
          locField.hidden = !other; loc.required = other;
          if (other) loc.focus();
        });
      }

      function status(d) {
        const k = key(d);
        if (d < first || d > last) return { s: "past" };
        const p = periods.find(p => k >= p.from && k <= p.to);
        if (p) return { s: p.status === "limited" ? "limited" : "busy", label: p.label || (p.status === "limited" ? "Limited" : "Busy"), note: p.note || "" };
        if (off[DAYS[d.getDay()]]) return { s: "busy", label: "Not available on " + DAYS[d.getDay()][0].toUpperCase() + DAYS[d.getDay()].slice(1) + "s", note: "" };
        return { s: "open" };
      }

      let view = new Date(first.getFullYear(), first.getMonth(), 1);
      function draw() {
        const y = view.getFullYear(), m = view.getMonth();
        const start = new Date(y, m, 1), lead = (start.getDay() + 6) % 7; // Monday first
        const dim = new Date(y, m + 1, 0).getDate();
        const canPrev = new Date(y, m, 1) > new Date(first.getFullYear(), first.getMonth(), 1);
        const canNext = new Date(y, m + 1, 1) <= last;
        let cells = "";
        for (let i = 0; i < lead; i++) cells += `<span class="cal-blank"></span>`;
        for (let d = 1; d <= dim; d++) {
          const date = new Date(y, m, d), k = key(date), st = status(date);
          const tip = st.s === "past" ? "Not bookable" : st.s === "open" ? "Available" : `${st.label}${st.note ? " — " + st.note : ""}`;
          cells += `<button type="button" class="cal-day is-${st.s}${input.value === k ? " is-selected" : ""}${k === key(today) ? " is-today" : ""}"
            data-date="${k}" ${st.s === "busy" || st.s === "past" ? "disabled" : ""} title="${esc(tip)}" aria-label="${esc(date.toDateString() + ": " + tip)}">${d}</button>`;
        }
        box.innerHTML = `
          <div class="cal-head">
            <button type="button" class="cal-nav" data-go="-1" ${canPrev ? "" : "disabled"} aria-label="Previous month">‹</button>
            <strong>${start.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</strong>
            <button type="button" class="cal-nav" data-go="1" ${canNext ? "" : "disabled"} aria-label="Next month">›</button>
          </div>
          <div class="cal-grid cal-week">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(w => `<span>${w}</span>`).join("")}</div>
          <div class="cal-grid">${cells}</div>
          <div class="cal-legend"><span><i class="lg-open"></i>Available</span><span><i class="lg-limited"></i>Limited</span><span><i class="lg-busy"></i>In school / busy</span></div>
          <p class="cal-picked" aria-live="polite">${picked()}</p>`;
      }
      function picked() {
        if (!input.value) return "No date picked yet.";
        const [yy, mm, dd] = input.value.split("-").map(Number), d = new Date(yy, mm - 1, dd), st = status(d);
        const nice = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        return `<b>${esc(nice)}</b>${st.s === "limited" ? ` — <span class="cal-warn">${esc(st.label)}${st.note ? ": " + esc(st.note) : ""}</span>` : ""}`;
      }
      box.addEventListener("click", e => {
        const nav = e.target.closest(".cal-nav");
        if (nav) { view = new Date(view.getFullYear(), view.getMonth() + +nav.dataset.go, 1); draw(); return; }
        const day = e.target.closest(".cal-day");
        if (day && !day.disabled) {
          input.value = day.dataset.date; draw(); box.querySelector(".is-selected")?.focus();
          const st = input.form?.querySelector(".form-status");
          if (st && st.textContent === input.dataset.requiredMsg) { st.textContent = ""; st.className = "form-status"; }
        }
      });
      // clear the date after a successful send
      input.form?.addEventListener("reset", () => setTimeout(() => { input.value = ""; draw(); $("#b-location-field").hidden = true; }, 0));
      draw();
    }

    /* ---------- forms: saved to your Google Sheet (Apps Script) ---------- */
    function bindForms() {
      const endpoint = CFG.forms_url;
      const okText = {
        newsletter: "You're subscribed — thank you! Check your inbox for a welcome email.",
        contact: "Thanks! Your message has been sent. I'll reply soon.",
        booking: "Thanks! Your request has been sent. I'll confirm by email within 48 hours."
      };
      $$(".js-form").forEach(form => {
        form.addEventListener("submit", async e => {
          e.preventDefault();
          const status = $(".form-status", form);
          const type = form.dataset.form;
          const btn = form.querySelector('button[type="submit"]');
          const missing = [...form.querySelectorAll("input[type=hidden][data-required-msg]")].find(i => !i.value);
          if (missing) {
            status.className = "form-status err";
            status.textContent = missing.dataset.requiredMsg;
            form.querySelector(".cal")?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
          }
          if (!form.checkValidity()) {
            status.className = "form-status err";
            status.textContent = "Please fill in the required fields correctly.";
            form.reportValidity();
            return;
          }
          const data = Object.fromEntries(new FormData(form).entries());
          if (data._gotcha) return; // spam bot
          if (data.meeting_format === "other") data.meeting_format = `In person — ${data.meeting_location || "location not given"}`;
          delete data.meeting_location;
          if (!has(endpoint)) {
            status.className = "form-status err";
            status.textContent = type === "newsletter"
              ? "Newsletter sign-up isn't switched on yet. Please check back soon."
              : `This form isn't switched on yet. Please email ${P.email} directly.`;
            return;
          }
          status.className = "form-status"; status.textContent = "Sending…";
          if (btn) btn.disabled = true;
          try {
            const res = await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "text/plain;charset=utf-8" }, // simple request: no CORS preflight
              body: JSON.stringify({ ...data, action: type === "newsletter" ? "subscribe" : type, source: page })
            });
            const out = await res.json();
            if (!out.ok) throw new Error(out.error || "failed");
            form.reset();
            status.className = "form-status ok";
            status.textContent = out.already ? "You're already subscribed — thank you!" : okText[type] || "Sent — thank you!";
          } catch (err) {
            status.className = "form-status err";
            status.textContent = /valid email|name and email/i.test(err.message) ? err.message : `Something went wrong. Please try again, or email ${P.email}.`;
          } finally { if (btn) btn.disabled = false; }
        });
      });
    }

    /* ---------- lightbox ---------- */
    function bindLightbox(buttons, items) {
      if (!buttons.length) return;
      let lb = $(".lightbox");
      if (!lb) {
        document.body.insertAdjacentHTML("beforeend", `
          <div class="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer">
            <button class="lb-btn lb-close" aria-label="Close">×</button>
            <button class="lb-btn lb-prev" aria-label="Previous">‹</button>
            <figure><div class="lb-media"></div><figcaption></figcaption></figure>
            <button class="lb-btn lb-next" aria-label="Next">›</button>
          </div>`);
        lb = $(".lightbox");
      }
      let current = 0;
      const visible = () => buttons.filter(el => el.style.display !== "none").map(el => +el.dataset.index);
      const show = idx => {
        const g = items[idx]; current = idx;
        $(".lb-media", lb).innerHTML = imgOr(g.src, g.caption, photoPlaceholder(g.src));
        $("figcaption", lb).innerHTML = `${esc(g.caption)}${has(g.meta) ? `<small>${esc(g.meta)}</small>` : ""}${has(g.link) ? `<div style="margin-top:12px">${linkHtml({ label: "Read more", url: g.link, style: "button" })}</div>` : ""}`;
      };
      const step = dir => { const v = visible(); show(v[(v.indexOf(current) + dir + v.length) % v.length]); };
      const close = () => lb.classList.remove("open");
      buttons.forEach(el => el.addEventListener("click", () => { show(+el.dataset.index); lb.classList.add("open"); $(".lb-close", lb).focus(); }));
      $(".lb-close", lb).onclick = close;
      $(".lb-prev", lb).onclick = () => step(-1);
      $(".lb-next", lb).onclick = () => step(1);
      lb.onclick = e => { if (e.target === lb) close(); };
      document.onkeydown = e => {
        if (!lb.classList.contains("open")) return;
        if (e.key === "Escape") close();
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      };
    }

    function bindFilters() {
      $$(".filters").forEach(group => group.addEventListener("click", e => {
        const btn = e.target.closest(".chip");
        if (!btn) return;
        $$(".chip", group).forEach(c => c.classList.toggle("active", c === btn));
        const f = btn.dataset.filter;
        $$(`${group.dataset.target} [data-category]`).forEach(el => (el.style.display = f === "*" || el.dataset.category === f ? "" : "none"));
      }));
    }

    function bindReveal() {
      const els = $$(".reveal");
      if (!("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("in")); return; }
      const io = new IntersectionObserver(entries => entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      }), { threshold: 0.08, rootMargin: "0px 0px -30px 0px" });
      els.forEach(e => io.observe(e));
    }

    /* footer */
    function renderFooter() {
      const el = $("#site-footer");
      if (!el) return;
      el.outerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div class="footer-about">
              <a href="index.html" class="brand">${brandMark()}<span class="brand-name">${esc(P.name)}</span></a>
              <p>${esc(P.tagline)}</p>
              <div class="socials">${socialLinks()}</div>
            </div>
            <div><h4>Explore</h4><ul>${NAV.slice(0, 4).map(n => `<li><a href="${n.href}">${n.label}</a></li>`).join("")}</ul></div>
            <div><h4>More</h4><ul>${NAV.slice(4).map(n => `<li><a href="${n.href}">${n.label}</a></li>`).join("")}<li><a href="contact.html">Contact</a></li></ul></div>
            <div>
              <h4>Newsletter</h4>
              <p style="color:var(--on-dark-muted);font-size:15px">Occasional updates on my research, projects and STEM outreach. No spam.</p>
              ${newsletterForm("footer")}
            </div>
          </div>
          <div class="footer-bottom">
            <span>© ${new Date().getFullYear()} ${esc(P.formal_name || P.name)}</span>
            <span>${esc(P.coordinates)} · ${esc(P.location)}</span>
          </div>
        </div>
      </footer>`;
    }

    /* run */
    if (R[page]) R[page]();
    // Banners for the other pages (Banners in the admin)
    {
      const B = (S.banners || {})[page === "post" ? "" : page];
      const hero = $(".page-hero");
      if (B && has(B.image) && hero) addBanner(hero, B.image, B.focus, hero.querySelector("h1"));
    }
    $$("[data-newsletter]").forEach(el => (el.innerHTML = newsletterForm(el.dataset.newsletter)));
    renderFooter();
    bindFilters();
    bindCarousels();
    bindForms();
    bindReveal();
    if (page !== "post") document.title = document.title.replace("{name}", P.name || "");
  }

  loadAll().then(S => {
    if (!S.profile) { showLoadError(); return; }
    start(S);
  });
})();
