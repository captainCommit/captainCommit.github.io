/**
 * Backend for captaincommit.github.io, deployed as a Google Apps Script web app.
 *
 * One endpoint, two jobs (both are POSTs with a JSON body sent as text/plain,
 * which avoids a CORS preflight that Apps Script can't answer):
 *   { t: "contact", name, email, subject, message, website }  → emails you
 *   { t: "presence", id, pts: [[x, y, ageMs], ...] }           → map footprints
 *
 * Deploy: script.google.com → New project → paste this file → Deploy →
 * New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Put the /exec URL in CONTACT_ENDPOINT (assets/js/contact.js) and
 * PRESENCE_URL (assets/js/map.js).
 *
 * This file is not served by GitHub Pages; it only lives in the repo for safekeeping.
 */

var MAX_CONTACTS_PER_HOUR = 20;
var PRESENCE_WINDOW_MS = 8000;
var MAX_VISITORS = 40;

// Run this once from the editor to grant the "send email as you" permission.
function authorizeMail() {
  Logger.log("Emails left today: " + MailApp.getRemainingDailyQuota());
}

function doGet() {
  return json({ ok: true, service: "captaincommit backend" });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, error: "bad json" });
  }
  if (body && body.t === "presence") return json(presence(body));
  if (body && body.t === "contact") return json(contact(body));
  return json({ ok: false, error: "unknown type" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Contact form ----------

function contact(b) {
  if (b.website) return { ok: true }; // honeypot filled: pretend it worked

  var name = clean(b.name, 100);
  var email = clean(b.email, 200);
  var subject = clean(b.subject, 150) || "Hello from your website";
  var message = clean(b.message, 5000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
    return { ok: false, error: "invalid" };
  }

  var cache = CacheService.getScriptCache();
  if (cache.get("rl:" + email.toLowerCase())) return { ok: false, error: "slow down" };
  var hourKey = "rl:hour:" + new Date().toISOString().slice(0, 13);
  var count = Number(cache.get(hourKey) || 0);
  if (count >= MAX_CONTACTS_PER_HOUR) return { ok: false, error: "busy" };

  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    replyTo: email,
    name: "Portfolio contact form",
    subject: "[Portfolio] " + subject,
    body: message + "\n\n— " + name + " <" + email + ">"
  });

  cache.put("rl:" + email.toLowerCase(), "1", 60);
  cache.put(hourKey, String(count + 1), 3600);
  return { ok: true };
}

function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
}

// ---------- Map presence ----------
// Each visitor posts the trail they walked since their last poll and gets back
// everyone else's trail from the last few seconds. Timestamps are server
// time, so the browser can skip points it has already replayed.

function presence(b) {
  var id = String(b.id || "");
  if (!/^[a-z0-9]{1,16}$/.test(id)) return { ok: false, error: "bad id" };

  var now = Date.now();
  var cache = CacheService.getScriptCache();
  var mine = parse(cache.get("p:" + id)) || [];
  var incoming = (Array.isArray(b.pts) ? b.pts : []).slice(0, 80).map(function (p) {
    var x = Number(p[0]), y = Number(p[1]), age = Number(p[2]);
    if (!isFinite(x) || !isFinite(y) || !isFinite(age)) return null;
    return [Math.round(Math.max(0, Math.min(1600, x))), Math.round(Math.max(0, Math.min(1100, y))), now - Math.max(0, Math.min(30000, age))];
  }).filter(Boolean);
  mine = mine.concat(incoming).filter(function (p) { return now - p[2] < PRESENCE_WINDOW_MS; }).slice(-150);
  cache.put("p:" + id, JSON.stringify(mine), 30);

  var lock = LockService.getScriptLock();
  var ids = [];
  if (lock.tryLock(2000)) {
    try {
      ids = (parse(cache.get("ids")) || []).filter(function (e) { return now - e[1] < 20000 && e[0] !== id; });
      ids.push([id, now]);
      ids = ids.slice(-MAX_VISITORS);
      cache.put("ids", JSON.stringify(ids), 60);
    } finally {
      lock.releaseLock();
    }
  }

  var others = ids.map(function (e) { return e[0]; }).filter(function (o) { return o !== id; });
  var trails = others.length ? cache.getAll(others.map(function (o) { return "p:" + o; })) : {};
  var peers = others.map(function (o) {
    var pts = parse(trails["p:" + o]) || [];
    return { t: "pos", id: o, pts: pts.map(function (p) { return [p[0], p[1], now - p[2], p[2]]; }) };
  }).filter(function (p) { return p.pts.length; });

  return { ok: true, peers: peers };
}

function parse(s) {
  try { return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
