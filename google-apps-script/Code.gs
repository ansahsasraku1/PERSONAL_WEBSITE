/* =====================================================================
   Dennis Appiah — website forms & newsletter backend (Google Apps Script)
   ---------------------------------------------------------------------
   Stores newsletter subscribers, contact messages and booking requests
   in this Google Sheet, emails you when someone writes, and sends your
   newsletters from your Gmail with a personal unsubscribe link.

   SETUP (once) — full steps in SETUP.md, "Newsletter & forms":
     1. Create a Google Sheet → Extensions → Apps Script → paste this file.
     2. Run  setup  (choose it in the toolbar, click Run, allow access).
        Copy the ADMIN KEY it shows (View → Logs / Execution log).
     3. Deploy → New deployment → Web app
          Execute as: Me      Who has access: Anyone
        Copy the Web app URL (ends with /exec).
     4. Paste the URL in your admin: Site settings → "Forms & newsletter URL".
        Paste the URL + ADMIN KEY in the admin's Newsletter → Connect tab.
   ===================================================================== */

const SENDER_NAME = "Dennis Appiah";   // name people see on your newsletters
const SEND_WELCOME_EMAIL = true;       // send a short thank-you when someone subscribes
const NOTIFY_ME_ON_MESSAGES = true;    // email you when a contact/booking message arrives
const NOTIFY_ME_ON_SUBSCRIBE = false;  // email you on every new subscriber

const SHEETS = {
  subs: ["Subscribers", ["Email", "Name", "Subscribed", "Status", "Source", "Token"]],
  msgs: ["Messages", ["Received", "Type", "Name", "Email", "Phone", "Subject", "Message", "Details"]],
  news: ["Newsletters", ["ID", "Created", "Subject", "Sent", "Total", "Last sent"]],
  sent: ["Sent", ["Newsletter ID", "Email", "Sent at"]]
};

/* ---------- one-time setup ---------- */
function setup() {
  Object.keys(SHEETS).forEach(k => sheet_(k));
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty("ADMIN_KEY");
  if (!key) { key = Utilities.getUuid().replace(/-/g, ""); props.setProperty("ADMIN_KEY", key); }
  // touch MailApp so Google asks for email permission during setup
  MailApp.getRemainingDailyQuota();
  Logger.log("✅ Setup complete.\n\nYOUR ADMIN KEY (keep it private):\n" + key +
             "\n\nNext: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).");
  return key;
}

/* Run this if you ever need a new admin key (the old one stops working). */
function resetAdminKey() {
  PropertiesService.getScriptProperties().deleteProperty("ADMIN_KEY");
  return setup();
}

/* ---------- web endpoints ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.unsub) return unsubscribePage_(p.unsub);
  return json_({ ok: true, service: "website-forms", version: 1 });
}

function doPost(e) {
  let d = {};
  try { d = JSON.parse((e.postData && e.postData.contents) || "{}"); }
  catch (_) { d = (e && e.parameter) || {}; }
  try {
    if (d._gotcha) return json_({ ok: true }); // spam bot filled the hidden field
    switch (d.action) {
      case "subscribe": return json_(subscribe_(d));
      case "contact":
      case "booking":   return json_(message_(d));
    }
    // ---- admin-only actions below ----
    if (!isAdmin_(d.key)) return json_({ ok: false, error: "Wrong admin key." });
    switch (d.action) {
      case "ping":    return json_({ ok: true, owner: Session.getEffectiveUser().getEmail(), quota: MailApp.getRemainingDailyQuota() });
      case "list":    return json_(list_());
      case "test":    return json_(sendTest_(d));
      case "send":    return json_(sendNewsletter_(d));
      case "remove":  return json_(setStatus_(d.email, "removed"));
      case "restore": return json_(setStatus_(d.email, "active"));
      case "addSubscriber": return json_(subscribe_({ email: d.email, name: d.name, source: "added by admin", silent: true }));
      case "deleteMessage": return json_(deleteMessage_(d.received, d.email));
    }
    return json_({ ok: false, error: "Unknown action." });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- public actions ---------- */
function subscribe_(d) {
  const email = String(d.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Please enter a valid email address." };
  const name = String(d.name || "").trim().slice(0, 120);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_("subs");
    const rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === email) {
        if (rows[i][3] === "active") return { ok: true, already: true };
        sh.getRange(i + 1, 4).setValue("active");
        return { ok: true, resubscribed: true };
      }
    }
    sh.appendRow([email, name, new Date(), "active", String(d.source || "website").slice(0, 60), Utilities.getUuid()]);
  } finally { lock.releaseLock(); }

  if (!d.silent && SEND_WELCOME_EMAIL) {
    try {
      MailApp.sendEmail({
        to: email, name: SENDER_NAME,
        subject: "Thanks for subscribing!",
        htmlBody: wrap_(`<p>Hi${name ? " " + esc_(name) : ""},</p>
          <p>Thanks for subscribing to my newsletter. I'll share updates on my research, new projects and STEM outreach — occasionally, never spam.</p>
          <p>— ${esc_(SENDER_NAME)}</p>`, unsubUrl_(tokenFor_(email)))
      });
    } catch (_) { /* daily quota reached — subscription is still saved */ }
  }
  if (NOTIFY_ME_ON_SUBSCRIBE) {
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "New newsletter subscriber", email); } catch (_) {}
  }
  return { ok: true };
}

function message_(d) {
  const email = String(d.email || "").trim();
  if (!email || !String(d.name || "").trim()) return { ok: false, error: "Please add your name and email." };
  const known = ["action", "name", "email", "phone", "subject", "message", "details", "key", "_gotcha", "source"];
  const extra = Object.keys(d).filter(k => known.indexOf(k) < 0 && d[k]).map(k => `${k.replace(/_/g, " ")}: ${d[k]}`).join("\n");
  const text = d.message || d.details || "";
  sheet_("msgs").appendRow([new Date(), d.action, d.name, email, d.phone || "", d.subject || d.project_type || "", text, extra]);
  if (NOTIFY_ME_ON_MESSAGES) {
    try {
      MailApp.sendEmail({
        to: Session.getEffectiveUser().getEmail(), replyTo: email, name: "Your website",
        subject: (d.action === "booking" ? "📅 New booking request from " : "✉️ New message from ") + d.name,
        body: `From: ${d.name} <${email}>\n${d.phone ? "Phone: " + d.phone + "\n" : ""}${d.subject ? "Subject: " + d.subject + "\n" : ""}\n${text}\n\n${extra}\n\n— Reply to this email to answer them directly.`
      });
    } catch (_) {}
  }
  return { ok: true };
}

/* ---------- admin actions ---------- */
function list_() {
  const objs = (k) => {
    const v = sheet_(k).getDataRange().getValues(); const head = v.shift();
    return v.map(r => { const o = {}; head.forEach((h, i) => o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]); return o; });
  };
  const subs = objs("subs").map(s => { delete s.Token; return s; });
  return {
    ok: true,
    subscribers: subs,
    messages: objs("msgs").reverse().slice(0, 300),
    newsletters: objs("news").reverse(),
    quota: MailApp.getRemainingDailyQuota(),
    owner: Session.getEffectiveUser().getEmail()
  };
}

function sendTest_(d) {
  if (!d.subject || !d.html) return { ok: false, error: "Add a subject and some content first." };
  const to = d.to || Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({ to, name: SENDER_NAME, subject: "[TEST] " + d.subject,
    htmlBody: wrap_(personalise_(d.html, "Friend"), "#") });
  return { ok: true, to, quota: MailApp.getRemainingDailyQuota() };
}

function sendNewsletter_(d) {
  if (!d.subject || !d.html) return { ok: false, error: "Add a subject and some content first." };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const news = sheet_("news");
    let id = d.id;
    const active = sheet_("subs").getDataRange().getValues().slice(1).filter(r => r[3] === "active");
    if (!id) {
      id = "N" + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd-HHmmss");
      news.appendRow([id, new Date(), d.subject, 0, active.length, ""]);
    }
    const sentSheet = sheet_("sent");
    const already = new Set(sentSheet.getDataRange().getValues().filter(r => r[0] === id).map(r => String(r[1]).toLowerCase()));
    const todo = active.filter(r => !already.has(String(r[0]).toLowerCase()));
    let quota = MailApp.getRemainingDailyQuota(), sent = 0;
    const log = [];
    for (const r of todo) {
      if (quota <= 1) break; // keep 1 spare for contact-form notifications
      const [email, name, , , , token] = r;
      try {
        MailApp.sendEmail({ to: email, name: SENDER_NAME, subject: d.subject,
          htmlBody: wrap_(personalise_(d.html, name), unsubUrl_(token)) });
        log.push([id, email, new Date()]); sent++; quota--;
      } catch (err) { break; }
    }
    if (log.length) sentSheet.getRange(sentSheet.getLastRow() + 1, 1, log.length, 3).setValues(log);
    // update the newsletter row
    const nv = news.getDataRange().getValues();
    for (let i = 1; i < nv.length; i++) if (nv[i][0] === id) {
      news.getRange(i + 1, 4, 1, 3).setValues([[Number(nv[i][3] || 0) + sent, active.length, new Date()]]);
    }
    const remaining = todo.length - sent;
    return { ok: true, id, sent, remaining, quota };
  } finally { lock.releaseLock(); }
}

function setStatus_(email, status) {
  const sh = sheet_("subs"), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]).toLowerCase() === String(email).toLowerCase()) {
    sh.getRange(i + 1, 4).setValue(status); return { ok: true };
  }
  return { ok: false, error: "Subscriber not found." };
}

function deleteMessage_(received, email) {
  const sh = sheet_("msgs"), v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) {
    const r = v[i][0] instanceof Date ? v[i][0].toISOString() : String(v[i][0]);
    if (r === received && v[i][3] === email) { sh.deleteRow(i + 1); return { ok: true }; }
  }
  return { ok: false, error: "Message not found." };
}

/* ---------- unsubscribe ---------- */
function unsubscribePage_(token) {
  const sh = sheet_("subs"), v = sh.getDataRange().getValues();
  let done = false;
  for (let i = 1; i < v.length; i++) if (v[i][5] === token) { sh.getRange(i + 1, 4).setValue("unsubscribed"); done = true; break; }
  return HtmlService.createHtmlOutput(
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;text-align:center;color:#141414">
      <h2>${done ? "You're unsubscribed" : "Link not recognised"}</h2>
      <p>${done ? "You won't receive any more newsletters from " + esc_(SENDER_NAME) + "." : "This unsubscribe link is invalid or has already been used."}</p>
    </div>`).setTitle("Unsubscribe");
}

/* ---------- helpers ---------- */
function sheet_(k) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const [name, head] = SHEETS[k];
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function isAdmin_(key) { const k = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY"); return !!k && key === k; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function esc_(s) { return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function tokenFor_(email) {
  const v = sheet_("subs").getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]).toLowerCase() === email) return v[i][5];
  return "";
}
function unsubUrl_(token) { return ScriptApp.getService().getUrl() + "?unsub=" + encodeURIComponent(token); }
function personalise_(html, name) {
  const first = String(name || "").trim().split(/\s+/)[0] || "there";
  return String(html).replace(/\{\{\s*name\s*\}\}/g, esc_(first));
}
function wrap_(inner, unsubUrl) {
  // If the admin already sent a full branded email, just fill in the unsubscribe link
  if (/\{\{\s*unsubscribe_url\s*\}\}/.test(inner)) return inner.replace(/\{\{\s*unsubscribe_url\s*\}\}/g, unsubUrl);
  return `<div style="background:#f4f1ea;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
      <div style="background:#0b0b0c;padding:20px 28px;color:#c9a227;font-size:20px;font-weight:bold;font-family:Georgia,serif">${esc_(SENDER_NAME)}</div>
      <div style="padding:28px;color:#222;font-size:16px;line-height:1.6">${inner}</div>
      <div style="padding:18px 28px;border-top:1px solid #eee;color:#888;font-size:12px">
        You're receiving this because you subscribed on my website. <a href="${unsubUrl}" style="color:#888">Unsubscribe</a>
      </div>
    </div></div>`;
}
