/* =====================================================================
   Website admin panel — builds editing forms from admin/schema.json,
   saves to content/*.json and uploads files through admin_server.py.
   ===================================================================== */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s = "") => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach(k => k !== null && k !== undefined && el.append(k.nodeType ? k : document.createTextNode(k)));
    return el;
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const mediaUrl = p => !p ? "" : /^(https?:|data:|blob:)/.test(p) ? p : p.startsWith("/") ? p : "/" + p;

  const INFO = {
    newsletter: { icon: "✉", sub: "Your subscribers, messages from your site, and newsletters you send." },
    posts: { icon: "✎", sub: "Stories and updates. They appear in the home page carousel and on the Blog page.", add: "New post" },
    home: { icon: "⌂", sub: "The headline, intro, numbers and buttons on your home page." },
    banners: { icon: "▭", sub: "A banner photo for each page. Pick the shape and darkness in Site settings." },
    about: { icon: "☺", sub: "Your full story, quick facts, skills and timeline." },
    projects: { icon: "▣", sub: "Your projects. Turn on \"Show on home page\" to feature one.", add: "New project" },
    research: { icon: "⚗", sub: "Papers, conference work, proposals and studies.", add: "New research item" },
    volunteer: { icon: "♥", sub: "Leadership roles and volunteer activities.", add: "New activity" },
    gallery: { icon: "▦", sub: "Photos with captions for the Gallery page.", add: "Add photo" },
    availability: { icon: "▦", sub: "Mark the days you're in school or busy. Visitors can only book the free days." },
    services: { icon: "✦", sub: "What people can book you for (Contact page).", add: "New service" },
    profile: { icon: "◉", sub: "Your profile photo, logo, CV, contact details and social links." },
    settings: { icon: "⚙", sub: "Colour theme, form links and booking calendar." }
  };
  const GROUPS = [["Audience", ["newsletter"]], ["Blog", ["posts"]], ["Pages", ["home", "about", "banners", "projects", "research", "volunteer", "gallery", "availability", "services"]], ["Profile & settings", ["profile", "settings"]]];

  const S = { schema: [], data: {}, dirty: new Set(), section: null, item: null, server: false, search: "" };

  /* ---------- toast & banner ---------- */
  let toastTimer;
  function toast(msg, err) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = "toast"), err ? 6000 : 2600);
  }
  function banner(html, err) { const b = $("#banner"); b.innerHTML = html; b.className = "banner" + (err ? " err" : ""); b.hidden = !html; }

  /* ---------- dirty state ---------- */
  function markDirty(file) {
    if (file.startsWith("__")) { NL.saveDraft(); return; }
    S.dirty.add(file);
    $("#dirty").hidden = false;
    $("#save-btn").disabled = !S.server;
  }
  function clearDirty() { S.dirty.clear(); $("#dirty").hidden = true; $("#save-btn").disabled = true; }
  window.addEventListener("beforeunload", e => { if (S.dirty.size) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------- server calls ---------- */
  async function api(path, opts = {}) {
    const res = await fetch(path, opts);
    const json = await res.json().catch(() => ({ ok: false, error: `Server replied ${res.status}` }));
    if (!json.ok) throw new Error(json.error || "Something went wrong");
    return json;
  }
  async function saveAll() {
    if (!S.server) return toast("Start the admin with admin_server.py to save.", true);
    const files = [...S.dirty];
    if (!files.length) return true;
    $("#save-btn").disabled = true; $("#save-btn").textContent = "Saving…";
    try {
      for (const f of files) {
        await api(`/api/save/${f}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(S.data[f]) });
      }
      clearDirty(); toast("Saved ✓  Refresh your website tab to see changes"); if (files.includes("settings")) NL.config = null;
      renderMenu();
      return true;
    } catch (e) { toast(e.message, true); $("#save-btn").disabled = false; return false; }
    finally { $("#save-btn").textContent = "Save"; }
  }

  async function prepareImage(file) {
    // Shrink big photos so the site stays fast (max 1920px, JPEG quality 0.85)
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 500 * 1024) return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const keepPng = file.type === "image/png" && file.size < 1.5 * 1024 * 1024;
      const blob = await new Promise(r => c.toBlob(r, keepPng ? "image/png" : "image/jpeg", 0.85));
      if (!blob || blob.size >= file.size) return file;
      const name = file.name.replace(/\.(png|webp|jpe?g)$/i, keepPng ? ".png" : ".jpg");
      return new File([blob], name, { type: blob.type });
    } catch { return file; }
  }
  async function upload(file) {
    if (!S.server) throw new Error("Start the admin with admin_server.py to upload.");
    const f = await prepareImage(file);
    const r = await api(`/api/upload?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f });
    return r.path;
  }

  /* ---------- Markdown preview (same rules as the website) ---------- */
  function inline(t) {
    return t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => `<img src="${mediaUrl(u)}" alt="${a}">`)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  }
  function md(text) {
    if (!text) return "<p style='color:#999'>Nothing written yet.</p>";
    return esc(text.trim()).split(/\n{2,}/).map(b => {
      const L = b.split("\n"), m = b.match(/^(#{1,4})\s+(.*)$/);
      if (m && L.length === 1) return `<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`;
      if (L.every(l => /^\s*[-*+]\s+/.test(l))) return `<ul>${L.map(l => `<li>${inline(l.replace(/^\s*[-*+]\s+/, ""))}</li>`).join("")}</ul>`;
      if (L.every(l => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${L.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
      if (L.every(l => /^&gt;\s?/.test(l))) return `<blockquote>${inline(L.map(l => l.replace(/^&gt;\s?/, "")).join("<br>"))}</blockquote>`;
      return `<p>${inline(L.join("<br>"))}</p>`;
    }).join("");
  }

  /* ---------- default values for new entries ---------- */
  function emptyFor(field) {
    if (field.list) return [];
    if (field.type === "object") { const o = {}; (field.fields || []).forEach(f => (o[f.name] = emptyFor(f))); return o; }
    if (field.type === "boolean") return field.default ?? false;
    if (field.type === "date") return today();
    if (field.type === "select") return field.default ?? "";
    return field.default ?? "";
  }
  const emptyItem = fields => { const o = {}; fields.forEach(f => (o[f.name] = emptyFor(f))); return o; };

  /* ---------- field renderers ---------- */
  function fieldLabel(f) {
    return h("label", {}, f.label || f.name, f.required ? h("span", { class: "req" }, " *") : null);
  }

  function renderFields(fields, obj, file) {
    return fields.map(f => renderField(f, obj, file));
  }

  function renderField(f, obj, file) {
    const set = v => { obj[f.name] = v; markDirty(file); };
    const val = obj[f.name];
    const wrap = h("div", { class: "field" });

    // list of objects (e.g. links, stats, photos)
    if (f.type === "object" && f.list) {
      if (!Array.isArray(obj[f.name])) obj[f.name] = [];
      wrap.append(h("div", { class: "label" }, f.label || f.name), repeatEditor(f, obj[f.name], file));
      return wrap;
    }
    // single object
    if (f.type === "object") {
      if (!obj[f.name] || typeof obj[f.name] !== "object") obj[f.name] = emptyFor({ ...f, list: false });
      wrap.append(h("div", { class: "label" }, f.label || f.name), h("div", { class: "card" }, renderFields(f.fields, obj[f.name], file)));
      return wrap;
    }
    // list of simple values (tags, highlights…)
    if (f.list) {
      if (!Array.isArray(obj[f.name])) obj[f.name] = [];
      wrap.append(h("div", { class: "label" }, f.label || f.name), stringList(obj[f.name], file));
      return wrap;
    }

    if (f.widget === "focus") return focusField(f, obj, file, wrap);
    switch (f.type) {
      case "boolean": {
        const cb = h("input", { type: "checkbox", onchange: e => set(e.target.checked) });
        cb.checked = !!val;
        wrap.append(h("label", { class: "switch" }, cb, f.label || f.name));
        return wrap;
      }
      case "select": {
        const opts = (f.options?.values || []).map(o => (typeof o === "object" ? o : { value: o, label: o }));
        const sel = h("select", { onchange: e => set(e.target.value) },
          h("option", { value: "" }, "— choose —"), opts.map(o => h("option", { value: o.value }, o.label)));
        sel.value = val ?? "";
        if (val && !opts.some(o => o.value === val)) sel.append(h("option", { value: val, selected: true }, val));
        wrap.append(fieldLabel(f), sel);
        return wrap;
      }
      case "date": {
        const inp = h("input", { type: "date", value: val || "", oninput: e => set(e.target.value) });
        wrap.append(fieldLabel(f), inp);
        return wrap;
      }
      case "text": {
        const ta = h("textarea", { oninput: e => set(e.target.value) }); ta.value = val || "";
        wrap.append(fieldLabel(f), ta);
        return wrap;
      }
      case "rich-text": return richText(f, obj, file, wrap);
      case "image": case "file": return mediaField(f, obj, file, wrap);
      default: {
        const inp = h("input", { type: "text", value: val ?? "", oninput: e => set(e.target.value) });
        wrap.append(fieldLabel(f), inp);
        if (f.name === "slug") wrap.append(h("p", { class: "help" }, "Optional. Leave empty and it's made from the title. Use lowercase-and-dashes."));
        if (f.name === "url") wrap.append(h("p", { class: "help" }, "A full web link (https://…), a page on your site (e.g. contact.html), or an uploaded file's path."));
        return wrap;
      }
    }
  }

  /* ---------- photo focus picker with phone + laptop previews ---------- */
  function focusField(f, obj, file, wrap) {
    const parse = v => { const m = String(v || "").match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/); return m ? [+m[1], +m[2]] : [50, 50]; };
    const RATIO = { slim: [2, 3], standard: [16 / 9, 21 / 9], tall: [4 / 3, 16 / 9] }; // [phone, laptop] width ÷ height
    const box = h("div", { class: "focus-wrap" });
    const txt = h("input", { type: "text", value: obj[f.name] || "50% 50%", oninput: e => { obj[f.name] = e.target.value; markDirty(file); paint(); } });
    function frame(kind, w, hgt, pos, src, shade, name) {
      return h("div", { class: "pv " + kind },
        h("div", { class: "pv-screen", style: `width:${w}px;height:${hgt}px` },
          h("img", { src, alt: "", style: `object-position:${pos}` }),
          h("div", { class: "pv-shade", style: `background:linear-gradient(180deg, rgba(0,0,0,${shade * .25}) 0%, rgba(0,0,0,${Math.min(1, shade + .3)}) 100%)` }),
          h("div", { class: "pv-name", style: `font-size:${kind === "phone" ? 16 : 19}px` }, name)),
        h("small", {}, kind === "phone" ? "Phone" : "Laptop"));
    }
    function paint() {
      box.innerHTML = "";
      const img = obj[f.image_field];
      if (!img) { box.append(h("div", { class: "empty", style: "padding:22px" }, "Upload a top photo above, then click on it here to choose what stays in view.")); return; }
      const [x, y] = parse(obj[f.name]); const pos = `${x}% ${y}%`;
      const u = mediaUrl(img);
      const st = S.data.settings || {};
      const ov = parseFloat(st.banner_overlay); const shade = (isFinite(ov) ? ov : 50) / 100;
      const [rp, rl] = RATIO[st.banner_shape] || RATIO.standard;
      const pick = h("div", { class: "focus-pick", title: "Click the most important part of the photo" },
        h("img", { src: u, alt: "", onclick: e => {
          const r = e.target.getBoundingClientRect();
          const nx = Math.round(((e.clientX - r.left) / r.width) * 100), ny = Math.round(((e.clientY - r.top) / r.height) * 100);
          obj[f.name] = `${Math.max(0, Math.min(100, nx))}% ${Math.max(0, Math.min(100, ny))}%`; txt.value = obj[f.name]; markDirty(file); paint();
        } }),
        h("span", { class: "focus-dot", style: `left:${x}%;top:${y}%` }));
      box.append(
        h("p", { class: "help", style: "margin:0 0 8px" }, "Click the part of the photo that must always stay visible (e.g. your face). The previews show how each screen crops it."),
        h("div", { class: "focus-grid" }, pick,
          h("div", { class: "pv-row" },
            frame("phone", 200, Math.round(200 / rp), pos, u, shade, obj.hero_name || "Page title"),
            frame("laptop", 300, Math.round(300 / rl), pos, u, shade, obj.hero_name || "Page title"))));
    }
    const repaint = () => { if (box.isConnected) paint(); };
    document.addEventListener("media-changed", repaint);
    document.addEventListener("change", e => { if (e.target.closest(".form") && box.isConnected) setTimeout(paint, 0); });
    paint();
    wrap.append(fieldLabel(f), box, h("div", { class: "btn-line", style: "margin-top:10px" }, txt,
      h("button", { type: "button", class: "small-btn", onclick: () => { obj[f.name] = "50% 50%"; txt.value = obj[f.name]; markDirty(file); paint(); } }, "Centre")));
    return wrap;
  }

  function richText(f, obj, file, wrap) {
    const ta = h("textarea", { class: "rich", oninput: e => { obj[f.name] = e.target.value; markDirty(file); } });
    ta.value = obj[f.name] || "";
    const pv = h("div", { class: "preview", hidden: true });
    const wrapSel = (before, after = before, ph = "text") => {
      const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e) || ph;
      ta.setRangeText(before + sel + after, s, e, "end"); ta.focus(); ta.dispatchEvent(new Event("input"));
    };
    const linePrefix = p => {
      const s = ta.selectionStart, start = ta.value.lastIndexOf("\n", s - 1) + 1;
      ta.setRangeText(p, start, start, "end"); ta.focus(); ta.dispatchEvent(new Event("input"));
    };
    const imgInput = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async e => {
      const fl = e.target.files[0]; if (!fl) return;
      try { toast("Uploading…"); const p = await upload(fl); wrapSel(`\n\n![`, `](${p})\n\n`, "photo description"); toast("Photo added"); }
      catch (err) { toast(err.message, true); }
      e.target.value = "";
    } });
    const tb = h("div", { class: "toolbar" },
      h("button", { type: "button", title: "Bold", onclick: () => wrapSel("**") }, "B"),
      h("button", { type: "button", title: "Italic", onclick: () => wrapSel("*") }, "I"),
      h("button", { type: "button", onclick: () => linePrefix("## ") }, "Heading"),
      h("button", { type: "button", onclick: () => linePrefix("- ") }, "• List"),
      h("button", { type: "button", onclick: () => linePrefix("> ") }, "❝ Quote"),
      h("button", { type: "button", onclick: () => { const u = prompt("Paste the link (https://…)"); if (u) wrapSel("[", `](${u})`, "link text"); } }, "Link"),
      h("button", { type: "button", onclick: () => imgInput.click() }, "Photo"),
      h("span", { class: "spacer" }),
      h("button", { type: "button", onclick: e => {
        const show = pv.hidden; pv.hidden = !show; ta.hidden = show;
        if (show) pv.innerHTML = md(ta.value);
        e.target.textContent = show ? "Edit" : "Preview";
      } }, "Preview"),
      imgInput);
    wrap.append(fieldLabel(f), tb, ta, pv,
      h("p", { class: "help" }, "Leave an empty line between paragraphs. **bold**, *italic*, ## heading, - list item, [text](link)."));
    return wrap;
  }

  function mediaField(f, obj, file, wrap) {
    const isImg = f.type === "image";
    const thumb = h("div", { class: "media-thumb" + (f.name === "photo" ? " round" : "") });
    const path = h("input", { type: "text", placeholder: "No file yet", oninput: e => { obj[f.name] = e.target.value; markDirty(file); paint(); document.dispatchEvent(new Event("media-changed")); } });
    path.value = obj[f.name] || "";
    function paint() {
      const v = obj[f.name];
      if (isImg && v) {
        thumb.style.backgroundImage = `url("${mediaUrl(v)}")`; thumb.textContent = "";
        const probe = new Image(); probe.onerror = () => { thumb.style.backgroundImage = ""; thumb.textContent = "File not found yet"; }; probe.src = mediaUrl(v);
      } else { thumb.style.backgroundImage = ""; thumb.textContent = v ? "📄 " + v.split("/").pop() : (isImg ? "No photo" : "No file"); }
    }
    const input = h("input", { type: "file", hidden: true, accept: isImg ? "image/*" : ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip", onchange: async e => {
      const fl = e.target.files[0]; if (!fl) return;
      try { toast("Uploading…"); const p = await upload(fl); obj[f.name] = p; path.value = p; markDirty(file); paint(); document.dispatchEvent(new Event("media-changed")); toast("Uploaded — remember to Save"); }
      catch (err) { toast(err.message, true); }
      e.target.value = "";
    } });
    paint();
    wrap.append(fieldLabel(f), h("div", { class: "media" }, thumb, h("div", { class: "media-ctrl" },
      h("div", { class: "btns" },
        h("button", { type: "button", class: "small-btn", onclick: () => input.click() }, obj[f.name] ? (isImg ? "Change photo" : "Change file") : (isImg ? "Upload photo" : "Upload file")),
        h("button", { type: "button", class: "small-btn danger", onclick: () => { obj[f.name] = ""; path.value = ""; markDirty(file); paint(); document.dispatchEvent(new Event("media-changed")); } }, "Remove")),
      path, input)));
    return wrap;
  }

  function stringList(list, file) {
    const box = h("div", { class: "str-list" });
    function draw() {
      box.innerHTML = "";
      list.forEach((v, i) => {
        const inp = h("input", { type: "text", value: v ?? "", oninput: e => { list[i] = e.target.value; markDirty(file); } });
        box.append(h("div", { class: "str-row field" }, inp,
          h("button", { type: "button", class: "icon-btn", title: "Move up", onclick: () => { if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; markDirty(file); draw(); } } }, "↑"),
          h("button", { type: "button", class: "icon-btn danger", title: "Remove", onclick: () => { list.splice(i, 1); markDirty(file); draw(); } }, "✕")));
      });
      box.append(h("div", {}, h("button", { type: "button", class: "small-btn", onclick: () => { list.push(""); markDirty(file); draw(); box.querySelectorAll("input")[list.length - 1]?.focus(); } }, "+ Add")));
    }
    draw();
    return box;
  }

  const addWord = l => /busy|period/i.test(l || "") ? "busy period" : /link|button/i.test(l || "") ? "link / button" : /photo/i.test(l || "") ? "photo" : /number/i.test(l || "") ? "number" : /skill/i.test(l || "") ? "skill group" : /milestone|journey/i.test(l || "") ? "milestone" : /social/i.test(l || "") ? "social link" : "item";
  const itemTitle = it => it?.title || (it?.role ? `${it.role}${it.org ? " — " + it.org : ""}` : "") || it?.label || it?.caption || it?.value || it?.group || it?.date || "Untitled";

  function repeatEditor(f, list, file) {
    const box = h("div", { class: "repeat" });
    function draw(openIndex) {
      box.innerHTML = "";
      list.forEach((it, i) => {
        const t = h("span", { class: "t" }, itemTitle(it));
        const body = h("div", { class: "repeat-body", oninput: () => (t.textContent = itemTitle(it)) }, renderFields(f.fields, it, file));
        const det = h("details", { class: "repeat-item", open: i === openIndex },
          h("summary", {}, t,
            h("button", { type: "button", class: "icon-btn", title: "Move up", onclick: e => { e.preventDefault(); if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; markDirty(file); draw(i - 1); } } }, "↑"),
            h("button", { type: "button", class: "icon-btn", title: "Move down", onclick: e => { e.preventDefault(); if (i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; markDirty(file); draw(i + 1); } } }, "↓"),
            h("button", { type: "button", class: "icon-btn danger", title: "Remove", onclick: e => { e.preventDefault(); if (confirm(`Remove "${itemTitle(it)}"?`)) { list.splice(i, 1); markDirty(file); draw(); } } }, "✕")),
          body);
        box.append(det);
      });
      box.append(h("div", {}, h("button", { type: "button", class: "small-btn", onclick: () => { list.push(emptyItem(f.fields)); markDirty(file); draw(list.length - 1); } }, `+ Add ${addWord(f.label)}`)));
    }
    draw();
    return box;
  }

  /* ---------- views ---------- */
  function renderMenu() {
    const menu = $("#menu"); menu.innerHTML = "";
    GROUPS.forEach(([g, files]) => {
      menu.append(h("div", { class: "menu-group" }, g));
      files.forEach(f => {
        if (f === "newsletter") {
          const n = NL.data ? NL.data.subscribers.filter(x => x.Status === "active").length : null;
          menu.append(h("button", { class: "menu-item" + (S.section === f ? " active" : ""), onclick: () => go(f) },
            h("span", {}, "✉"), "Newsletter & inbox", n !== null ? h("span", { class: "count" }, String(n)) : null));
          return;
        }
        const sec = S.schema.find(s => s.file === f); if (!sec) return;
        const n = Array.isArray(S.data[f]) ? S.data[f].length : null;
        menu.append(h("button", { class: "menu-item" + (S.section === f ? " active" : ""), onclick: () => go(f) },
          h("span", {}, INFO[f]?.icon || "•"), sec.label, S.dirty.has(f) ? " •" : "", n !== null ? h("span", { class: "count" }, String(n)) : null));
      });
    });
  }

  function go(file, item = null) {
    S.section = file; S.item = item;
    $("#side").classList.remove("open");
    location.hash = item === null ? file : `${file}/${item}`;
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    renderMenu();
    const ed = $("#editor"); ed.innerHTML = "";
    if (S.section === "newsletter") {
      $("#section-title").textContent = "Newsletter & inbox";
      $("#section-sub").textContent = INFO.newsletter.sub;
      if (!S.server) NL.error = "Start the admin with admin_server.py (start-admin.bat) to use the newsletter.";
      return NL.render(ed);
    }
    const sec = S.schema.find(s => s.file === S.section);
    if (!sec) return;
    $("#section-title").textContent = sec.label;
    $("#section-sub").textContent = INFO[sec.file]?.sub || "";
    let data = S.data[sec.file];

    if (sec.list) {
      if (!Array.isArray(data)) data = S.data[sec.file] = [];
      if (S.item !== null && data[S.item]) return renderItem(sec, data, S.item, ed);
      return renderList(sec, data, ed);
    }
    if (!data || typeof data !== "object") data = S.data[sec.file] = {};
    ed.append(h("div", { class: "form card" }, renderFields(sec.fields, data, sec.file)));
  }

  function renderList(sec, data, ed) {
    const info = INFO[sec.file] || {};
    const rows = h("div", { class: "rows" });
    const draw = () => {
      rows.innerHTML = "";
      const q = S.search.toLowerCase();
      const items = data.map((it, i) => [it, i]).filter(([it]) => !q || JSON.stringify(it).toLowerCase().includes(q));
      if (!items.length) rows.append(h("div", { class: "empty" }, q ? "Nothing matches your search." : "Nothing here yet — add your first one."));
      items.forEach(([it, i]) => {
        const pic = it.cover || it.image || "";
        const thumb = h("div", { class: "row-thumb" }, pic ? "" : (INFO[sec.file]?.icon || "•"));
        if (pic) thumb.style.backgroundImage = `url("${mediaUrl(pic)}")`;
        const meta = [it.date, it.year, it.period, it.status, it.category, it.type, it.location].filter(Boolean).join(" · ");
        rows.append(h("div", { class: "row", onclick: () => go(sec.file, i) },
          thumb,
          h("div", { class: "row-text" },
            h("strong", {}, itemTitle(it)),
            h("small", {}, meta,
              it.published === false ? h("span", { class: "pill off" }, "Hidden") : null,
              it.featured ? h("span", { class: "pill" }, sec.file === "posts" ? "Pinned" : "On home page") : null)),
          h("div", { class: "row-actions", onclick: e => e.stopPropagation() },
            h("button", { class: "icon-btn mv", title: "Move up", onclick: () => { if (i) { [data[i - 1], data[i]] = [data[i], data[i - 1]]; markDirty(sec.file); draw(); } } }, "↑"),
            h("button", { class: "icon-btn mv", title: "Move down", onclick: () => { if (i < data.length - 1) { [data[i + 1], data[i]] = [data[i], data[i + 1]]; markDirty(sec.file); draw(); } } }, "↓"),
            h("button", { class: "icon-btn", title: "Duplicate", onclick: () => { const c = clone(it); if (c.title) c.title += " (copy)"; if ("slug" in c) c.slug = ""; data.splice(i + 1, 0, c); markDirty(sec.file); draw(); } }, "⧉"),
            h("button", { class: "icon-btn danger", title: "Delete", onclick: () => { if (confirm(`Delete "${itemTitle(it)}"? (You can still undo by not saving.)`)) { data.splice(i, 1); markDirty(sec.file); draw(); renderMenu(); } } }, "✕"))));
      });
    };
    const search = h("input", { class: "search", type: "search", placeholder: "Search…", value: S.search, oninput: e => { S.search = e.target.value; draw(); } });
    ed.append(
      h("div", { class: "list-head" }, search,
        h("button", { class: "gold-btn", onclick: () => {
          const it = emptyItem(sec.fields);
          if (sec.file === "posts") { it.published = true; it.date = today(); }
          data.unshift(it); markDirty(sec.file); go(sec.file, 0);
        } }, `+ ${info.add || "Add"}`)),
      sec.file === "posts" ? h("p", { class: "help", style: "margin:-6px 0 14px" }, "Pinned posts show first; the rest are ordered by date (newest first).") : "",
      rows);
    draw();
  }

  function renderItem(sec, data, i, ed) {
    const it = data[i];
    $("#section-title").textContent = itemTitle(it) === "Untitled" ? (INFO[sec.file]?.add || "New entry") : itemTitle(it);
    const form = h("div", { class: "form card", oninput: () => ($("#section-title").textContent = itemTitle(it)) }, renderFields(sec.fields, it, sec.file));
    ed.append(
      h("button", { class: "back", onclick: () => go(sec.file) }, `← All ${sec.label.toLowerCase()}`),
      form,
      h("div", { style: "display:flex;gap:10px;margin-top:18px;flex-wrap:wrap" },
        h("button", { class: "gold-btn", onclick: async () => { if (await saveAll()) go(sec.file); } }, "Save & go back"),
        sec.file === "posts" ? h("a", { class: "ghost-btn", style: "text-decoration:none", target: "_blank", href: `/post.html?p=${encodeURIComponent((it.slug || it.title || "").toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-"))}` }, "View post ↗") : "",
        h("button", { class: "ghost-btn", style: "margin-left:auto;color:var(--red)", onclick: () => { if (confirm(`Delete "${itemTitle(it)}"?`)) { data.splice(i, 1); markDirty(sec.file); go(sec.file); } } }, "Delete")));
  }

  /* =====================================================================
     NEWSLETTER & INBOX
     ===================================================================== */
  const NL = {
    data: null, tab: "write", loading: false, config: null, error: "",
    draft: (() => { try { return JSON.parse(localStorage.getItem("nl-draft")) || {}; } catch { return {}; } })(),
    saveDraft() { try { localStorage.setItem("nl-draft", JSON.stringify(NL.draft)); } catch {} },

    async call(action, extra = {}) {
      const r = await fetch("/api/newsletter/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const j = await r.json().catch(() => ({ ok: false, error: "No reply from the admin server." }));
      if (!j.ok) throw new Error(j.error || "Something went wrong.");
      return j;
    },
    async load(force) {
      if (!S.server) { NL.error = "Start the admin with admin_server.py to use the newsletter."; return; }
      if (NL.loading || (NL.data && !force)) return;
      NL.loading = true; NL.error = "";
      try {
        NL.config = await (await fetch("/api/newsletter/config")).json();
        if (!NL.config.url || !NL.config.hasKey) { NL.data = null; if (!force) NL.tab = "connect"; return; }
        NL.data = await NL.call("list");
      } catch (e) { NL.error = e.message; NL.data = null; }
      finally { NL.loading = false; }
    },

    /* --- email HTML (inline styles so it looks right in Gmail, Outlook…) --- */
    abs(u) {
      if (!u) return u;
      if (/^(https?:|mailto:|tel:|#)/.test(u)) return u;
      const base = String(S.data.settings?.site_url || "").replace(/\/+$/, "");
      return base ? base + "/" + u.replace(/^\/+/, "") : u;
    },
    emailHtml(subject, body) {
      const P = S.data.profile || {}, site = String(S.data.settings?.site_url || "").replace(/\/+$/, "");
      let inner = md(body)
        .replace(/<p style='color:#999'>Nothing written yet.<\/p>/, "")
        .replace(/src="([^"]+)"/g, (_, u) => `src="${NL.abs(u.replace(/^\//, ""))}"`)
        .replace(/href="([^"]+)"/g, (_, u) => `href="${NL.abs(u)}"`)
        .replace(/<p>/g, '<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:#2a2a2a">')
        .replace(/<h(\d)>/g, (_, n) => `<h${n} style="font-family:Georgia,serif;color:#111;margin:26px 0 10px;font-size:${n === "2" ? 24 : 20}px;line-height:1.25">`)
        .replace(/<ul>/g, '<ul style="margin:0 0 16px;padding-left:22px;color:#2a2a2a;font-size:16px;line-height:1.65">')
        .replace(/<ol>/g, '<ol style="margin:0 0 16px;padding-left:22px;color:#2a2a2a;font-size:16px;line-height:1.65">')
        .replace(/<blockquote>/g, '<blockquote style="margin:20px 0;padding:4px 0 4px 18px;border-left:3px solid #c9a227;font-family:Georgia,serif;font-style:italic;font-size:18px;color:#333">')
        .replace(/<img /g, '<img style="max-width:100%;height:auto;border-radius:8px;display:block;margin:8px 0" ')
        .replace(/<a /g, '<a style="color:#9a7a14;font-weight:bold" ');
      const logo = P.logo && site ? `<img src="${NL.abs(P.logo.replace(/^\//, ""))}" alt="" width="36" height="36" style="vertical-align:middle;border-radius:8px;margin-right:10px">` : "";
      return `<!doctype html><html><body style="margin:0;background:#f4f1ea">
<div style="background:#f4f1ea;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
    <div style="background:#0b0b0c;padding:20px 28px">
      <a href="${site || "#"}" style="color:#c9a227;font-size:20px;font-weight:bold;font-family:Georgia,serif;text-decoration:none">${logo}${esc(P.name || "Newsletter")}</a>
    </div>
    <div style="padding:30px 28px 10px">
      <h1 style="font-family:Georgia,serif;font-size:28px;line-height:1.2;color:#111;margin:0 0 18px">${esc(subject)}</h1>
      ${inner}
    </div>
    ${site ? `<div style="padding:4px 28px 28px"><a href="${site}" style="display:inline-block;background:#c9a227;color:#0b0b0c;padding:12px 22px;border-radius:999px;font-weight:bold;text-decoration:none">Visit my website</a></div>` : ""}
    <div style="padding:18px 28px;border-top:1px solid #eee;color:#888;font-size:12px;line-height:1.5">
      You're receiving this because you subscribed on ${site ? `<a href="${site}" style="color:#888">my website</a>` : "my website"}.
      <a href="{{unsubscribe_url}}" style="color:#888">Unsubscribe</a>
    </div>
  </div>
</div></body></html>`;
    },

    render(ed) {
      ed.innerHTML = "";
      if (!NL.data && !NL.loading && !NL.error && S.server && !NL.config) { NL.load().then(() => render()); ed.append(h("p", {}, "Loading…")); return; }
      if (NL.loading) { ed.append(h("p", {}, "Loading your subscribers…")); return; }

      const active = NL.data ? NL.data.subscribers.filter(x => x.Status === "active").length : 0;
      const tabs = [["write", "✍ Write newsletter"], ["subscribers", `Subscribers${NL.data ? ` (${active})` : ""}`], ["messages", `Messages${NL.data ? ` (${NL.data.messages.length})` : ""}`], ["sent", "Sent"], ["connect", "⚙ Connect"]];
      ed.append(h("div", { class: "nl-tabs" }, tabs.map(([id, label]) =>
        h("button", { class: "nl-tab" + (NL.tab === id ? " active" : ""), onclick: () => { NL.tab = id; render(); } }, label)),
        h("button", { class: "small-btn", style: "margin-left:auto", onclick: async () => { await NL.load(true); render(); toast(NL.error ? NL.error : "Refreshed"); } }, "↻ Refresh")));

      if (NL.error) ed.append(h("div", { class: "banner err", style: "margin:0 0 18px" }, NL.error));
      if (!NL.data && NL.tab !== "connect") {
        ed.append(h("div", { class: "empty" }, h("p", {}, "Your newsletter isn't connected yet."), h("button", { class: "gold-btn", onclick: () => { NL.tab = "connect"; render(); } }, "Connect it (5 minutes)")));
        return;
      }
      ({ write: NL.viewWrite, subscribers: NL.viewSubs, messages: NL.viewMsgs, sent: NL.viewSent, connect: NL.viewConnect })[NL.tab](ed, active);
    },

    viewWrite(ed, active) {
      const d = NL.draft;
      const subj = h("input", { type: "text", value: d.subject || "", placeholder: "e.g. New: my flood early-warning app is live", oninput: e => { d.subject = e.target.value; NL.saveDraft(); } });
      const bodyField = richText({ name: "body", label: "Your newsletter" }, d, "__nl", h("div", { class: "field" }));
      const posts = (S.data.posts || []).filter(p => p.published !== false);
      const pick = h("select", { onchange: e => {
        const p = posts[+e.target.value]; e.target.value = ""; if (!p) return;
        const slug = (p.slug || p.title || "").toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-");
        const url = `post.html?p=${encodeURIComponent(slug)}`;
        const block = `\n\n## [${p.title}](${url})\n\n${p.cover ? `![${p.title}](${p.cover})\n\n` : ""}${p.summary || ""}\n\n[Read the full story →](${url})\n\n`;
        d.body = (d.body || "") + block; NL.saveDraft(); render();
      } }, h("option", { value: "" }, "+ Insert a blog post…"), posts.map((p, i) => h("option", { value: i }, p.title)));

      const status = h("p", { class: "help", style: "font-size:14px" });
      const html = () => NL.emailHtml(d.subject || "", d.body || "");
      const preview = h("iframe", { class: "nl-preview", title: "Email preview", hidden: true });
      const site = S.data.settings?.site_url;

      ed.append(h("div", { class: "form card" },
        h("div", { class: "field" }, h("label", {}, "Subject line", h("span", { class: "req" }, " *")), subj),
        bodyField,
        h("div", { class: "field" }, pick, h("p", { class: "help" }, "Adds the post's title, picture, summary and a link. Write {{name}} anywhere to greet each subscriber by first name.")),
        !site ? h("div", { class: "banner", style: "margin:0" }, "Tip: add your live website address in Site settings so pictures and links in emails work.") : "",
        h("div", { class: "btn-line" },
          h("button", { class: "ghost-btn", onclick: () => { preview.hidden = !preview.hidden; if (!preview.hidden) preview.srcdoc = html().replace(/\{\{unsubscribe_url\}\}/g, "#").replace(/\{\{\s*name\s*\}\}/g, "Kofi"); } }, "👁 Preview email"),
          h("button", { class: "ghost-btn", onclick: async e => {
            if (!d.subject || !d.body) return toast("Add a subject and some content first.", true);
            e.target.disabled = true; status.textContent = "Sending test…";
            try { const r = await NL.call("test", { subject: d.subject, html: html() }); status.textContent = `✓ Test sent to ${r.to}. Check your inbox.`; }
            catch (err) { status.textContent = "✕ " + err.message; } finally { e.target.disabled = false; }
          } }, "Send test to me"),
          h("button", { class: "gold-btn", disabled: !active, onclick: async e => {
            if (!d.subject || !d.body) return toast("Add a subject and some content first.", true);
            const cont = !!d.id;
            if (!confirm(cont ? `Continue sending "${d.subject}" to the remaining subscribers?` : `Send "${d.subject}" to ${active} subscriber${active === 1 ? "" : "s"} now?`)) return;
            e.target.disabled = true; status.textContent = "Sending… this can take a minute.";
            try {
              const r = await NL.call("send", { subject: d.subject, html: html(), id: d.id || "" });
              if (r.remaining > 0) {
                d.id = r.id; NL.saveDraft();
                status.innerHTML = `✓ Sent to <b>${r.sent}</b>. <b>${r.remaining}</b> still to go — your Gmail's daily sending limit was reached. Come back tomorrow and click <b>Continue sending</b>.`;
              } else {
                status.innerHTML = `✓ Done! Sent to <b>${r.sent}</b> subscriber${r.sent === 1 ? "" : "s"}.`;
                NL.draft = {}; NL.saveDraft();
              }
              await NL.load(true); setTimeout(render, 2500);
            } catch (err) { status.textContent = "✕ " + err.message; e.target.disabled = false; }
          } }, d.id ? "Continue sending" : `Send to ${active} subscriber${active === 1 ? "" : "s"}`),
          h("button", { class: "small-btn danger", style: "margin-left:auto", onclick: () => { if (confirm("Clear this draft?")) { NL.draft = {}; NL.saveDraft(); render(); } } }, "Clear draft")),
        status, preview,
        h("p", { class: "help" }, `Your draft is kept on this computer automatically. Free Gmail can send about 100 emails a day${NL.data ? ` — ${NL.data.quota} left today` : ""}.`)));
    },

    viewSubs(ed) {
      const list = NL.data.subscribers;
      let q = "";
      const rows = h("div", { class: "rows" });
      const draw = () => {
        rows.innerHTML = "";
        const items = list.filter(x => !q || `${x.Email} ${x.Name}`.toLowerCase().includes(q));
        if (!items.length) rows.append(h("div", { class: "empty" }, q ? "No match." : "No subscribers yet. When people subscribe on your site, they appear here."));
        items.forEach(x => rows.append(h("div", { class: "row", style: "cursor:default" },
          h("div", { class: "row-thumb" }, (x.Email || "?")[0].toUpperCase()),
          h("div", { class: "row-text" }, h("strong", {}, x.Email),
            h("small", {}, [x.Name, x.Subscribed ? new Date(x.Subscribed).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "", x.Source].filter(Boolean).join(" · "),
              x.Status !== "active" ? h("span", { class: "pill off" }, x.Status) : null)),
          h("div", { class: "row-actions" },
            x.Status === "active"
              ? h("button", { class: "small-btn danger", onclick: async () => { if (!confirm(`Remove ${x.Email} from your list?`)) return; try { await NL.call("remove", { email: x.Email }); x.Status = "removed"; draw(); renderMenu(); } catch (e) { toast(e.message, true); } } }, "Remove")
              : x.Status === "removed" ? h("button", { class: "small-btn", onclick: async () => { try { await NL.call("restore", { email: x.Email }); x.Status = "active"; draw(); renderMenu(); } catch (e) { toast(e.message, true); } } }, "Restore") : ""))));
      };
      const email = h("input", { type: "text", placeholder: "email@example.com" }), name = h("input", { type: "text", placeholder: "Name (optional)" });
      ed.append(
        h("div", { class: "list-head" },
          h("input", { class: "search", type: "search", placeholder: "Search subscribers…", oninput: e => { q = e.target.value.toLowerCase(); draw(); } }),
          h("button", { class: "ghost-btn", onclick: () => {
            const csv = [["Email", "Name", "Subscribed", "Status", "Source"], ...list.map(x => [x.Email, x.Name, x.Subscribed, x.Status, x.Source])]
              .map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
            const a = h("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `subscribers-${today()}.csv` }); a.click();
          } }, "⬇ Export CSV")),
        h("details", { class: "card", style: "margin-bottom:16px;display:block" }, h("summary", { style: "cursor:pointer;font-weight:700" }, "+ Add a subscriber by hand"),
          h("div", { class: "btn-line field", style: "margin-top:14px" }, email, name,
            h("button", { class: "gold-btn", onclick: async () => { try { await NL.call("addSubscriber", { email: email.value, name: name.value }); toast("Added"); await NL.load(true); render(); } catch (e) { toast(e.message, true); } } }, "Add")),
          h("p", { class: "help" }, "Only add people who agreed to receive your newsletter.")),
        rows);
      draw();
    },

    viewMsgs(ed) {
      const list = NL.data.messages;
      if (!list.length) { ed.append(h("div", { class: "empty" }, "No messages yet. Contact and booking requests from your site appear here (you also get an email for each).")); return; }
      ed.append(h("div", { class: "rows" }, list.map(m => h("div", { class: "card msg" },
        h("div", { class: "msg-head" },
          h("span", { class: "pill" + (m.Type === "booking" ? " gold" : "") }, m.Type === "booking" ? "📅 Booking" : "✉ Message"),
          h("strong", {}, m.Name || "—"),
          h("a", { href: `mailto:${m.Email}` }, m.Email),
          h("small", { class: "muted-txt" }, m.Received ? new Date(m.Received).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "")),
        m.Subject ? h("div", { style: "font-weight:700" }, m.Subject) : "",
        m.Message ? h("p", { class: "msg-text" }, m.Message) : "",
        m.Details ? h("pre", { class: "msg-details" }, m.Details) : "",
        m.Phone ? h("small", {}, "📞 " + m.Phone) : "",
        h("div", { class: "btn-line" },
          h("a", { class: "gold-btn", style: "text-decoration:none", href: `mailto:${m.Email}?subject=${encodeURIComponent("Re: " + (m.Subject || "your message"))}` }, "Reply by email"),
          m.Phone ? h("a", { class: "ghost-btn", style: "text-decoration:none", target: "_blank", href: `https://wa.me/${String(m.Phone).replace(/\D/g, "").replace(/^0/, "233")}` }, "WhatsApp") : "",
          h("button", { class: "small-btn danger", style: "margin-left:auto", onclick: async () => { if (!confirm("Delete this message?")) return; try { await NL.call("deleteMessage", { received: m.Received, email: m.Email }); list.splice(list.indexOf(m), 1); render(); } catch (e) { toast(e.message, true); } } }, "Delete"))))));
    },

    viewSent(ed) {
      const list = NL.data.newsletters;
      if (!list.length) { ed.append(h("div", { class: "empty" }, "You haven't sent a newsletter yet.")); return; }
      ed.append(h("div", { class: "rows" }, list.map(n => h("div", { class: "row", style: "cursor:default" },
        h("div", { class: "row-thumb" }, "✉"),
        h("div", { class: "row-text" }, h("strong", {}, n.Subject),
          h("small", {}, `${n.Created ? new Date(n.Created).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""} · sent to ${n.Sent} of ${n.Total}`))))));
    },

    viewConnect(ed) {
      const c = NL.config || {};
      const key = h("input", { type: "password", placeholder: c.hasKey ? `Saved (${c.keyHint}) — paste a new one to replace` : "Paste the ADMIN KEY from the setup log" });
      const out = h("p", { class: "help", style: "font-size:14px" });
      ed.append(h("div", { class: "form card" },
        h("h2", { style: "font-size:22px" }, "Connect your newsletter"),
        h("p", { style: "margin:0;color:var(--muted)" }, "Subscribers and messages are stored in a Google Sheet in your own Google account, and newsletters are sent from your Gmail. Follow ", h("b", {}, "SETUP.md → Newsletter & forms"), " (about 5 minutes), then:"),
        h("div", { class: "field" }, h("label", {}, "1. Forms & newsletter URL"),
          c.url ? h("p", { style: "margin:0;word-break:break-all" }, "✓ ", c.url) : h("p", { style: "margin:0;color:var(--red)" }, "Not set yet."),
          h("p", { class: "help" }, "Set it in ", h("a", { href: "#settings" }, "Site settings"), " → Forms & newsletter URL → Save. Your website's forms use it too.")),
        h("div", { class: "field" }, h("label", {}, "2. Admin key"), key,
          h("p", { class: "help" }, "Kept only on this computer (admin/secrets.json), never uploaded to GitHub.")),
        h("div", { class: "btn-line" },
          h("button", { class: "gold-btn", onclick: async () => {
            try {
              if (key.value.trim()) await api("/api/newsletter/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ admin_key: key.value.trim() }) });
              NL.config = await (await fetch("/api/newsletter/config")).json();
              const p = await NL.call("ping");
              out.textContent = `✓ Connected! Emails will be sent from ${p.owner}. ${p.quota} emails left today.`;
              await NL.load(true); renderMenu();
            } catch (e) { out.textContent = "✕ " + e.message; }
          } }, "Save & test connection")),
        out));
    }
  };

  /* ---------- publish ---------- */
  $("#publish-btn").onclick = async () => {
    if (!S.server) return toast("Start the admin with admin_server.py first.", true);
    if (S.dirty.size && !(await saveAll())) return;
    $("#publish-log").hidden = true; $("#publish-go").disabled = false;
    $("#publish-dialog").showModal();
  };
  $("#publish-go").onclick = async e => {
    e.preventDefault();
    const btn = $("#publish-go"), log = $("#publish-log");
    btn.disabled = true; btn.textContent = "Publishing…";
    try {
      const r = await api("/api/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: $("#publish-msg").value }) });
      log.textContent = "✓ Sent to GitHub. Your live site updates in about a minute.\n\n" + (r.log || "");
      log.hidden = false; $("#publish-msg").value = "";
    } catch (err) { log.textContent = "✕ " + err.message; log.hidden = false; btn.disabled = false; }
    finally { btn.textContent = "Publish now"; }
  };

  /* ---------- wiring ---------- */
  $("#save-btn").onclick = saveAll;
  $("#menu-btn").onclick = () => $("#side").classList.toggle("open");
  document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveAll(); } });
  window.addEventListener("hashchange", () => {
    const [f, i] = location.hash.slice(1).split("/");
    if (f && (f !== S.section || String(S.item ?? "") !== (i ?? ""))) { S.section = f; S.item = i !== undefined && i !== "" ? +i : null; render(); }
  });

  /* ---------- start ---------- */
  (async function init() {
    try {
      S.schema = await (await fetch("schema.json", { cache: "no-store" })).json();
    } catch {
      banner("Couldn't load the admin. Start it with <b>admin_server.py</b> (Windows: double-click <b>start-admin.bat</b>) and open <b>http://localhost:8000/admin/</b>.", true);
      return;
    }
    try { const p = await api("/api/ping"); S.server = true;
      $("#git-hint").textContent = p.git ? (p.remote ? "Connected to GitHub ✓" : "Git folder found, but no GitHub link yet.") : "Not connected to GitHub yet — see SETUP.md, Step 2.";
    } catch {
      S.server = false;
      banner(`You're viewing the admin without its server, so changes can't be saved here.
        On your computer, run <b>admin_server.py</b> (Windows: double-click <b>start-admin.bat</b>).
        To edit from your phone once the site is online, use <a href="https://app.pagescms.org" target="_blank" rel="noopener">app.pagescms.org</a>.`, true);
      $("#git-hint").textContent = "Admin server not running.";
    }
    const results = await Promise.all(S.schema.map(s => fetch(`/content/${s.file}.json`, { cache: "no-store" }).then(r => r.json()).catch(() => (s.list ? [] : {}))));
    S.schema.forEach((s, k) => (S.data[s.file] = results[k]));
    const [f, i] = location.hash.slice(1).split("/");
    S.section = (f === "newsletter" || S.schema.some(s => s.file === f)) ? f : "posts";
    S.item = i !== undefined && i !== "" ? +i : null;
    render();
  })();
})();
