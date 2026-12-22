// Gemeinsame Helfer für den Team-Bereich von Newness of Life (übernommen vom Newness of Life-System).
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/* ── Speicher ─────────────────────────────────────────────────── */
// Lokal (Tests) kann ein In-Memory-Speicher untergeschoben werden.
export async function store(name) {
  if (globalThis.__memStores) return globalThis.__memStores(name);
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name, consistency: "strong" });
}

export async function listKeys(st, prefix) {
  const { blobs } = await st.list(prefix ? { prefix } : {});
  return blobs.map((b) => b.key);
}

// Viele Einträge parallel laden (in Paketen, damit nichts überläuft).
export async function getMany(st, keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    const part = await Promise.all(keys.slice(i, i + 25).map(async (k) => {
      const v = await st.get(k, { type: "json" });
      return v ? { ...v, key: k } : null;
    }));
    out.push(...part.filter(Boolean));
  }
  return out;
}

/* ── Antworten ────────────────────────────────────────────────── */
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export async function readBody(req, max = 8_000_000) {
  const text = await req.text();
  if (text.length > max) throw new Error("too_large");
  return JSON.parse(text || "{}");
}

/* ── Texte säubern ────────────────────────────────────────────── */
export const clean = (v, max = 300) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
export const oneOf = (v, list, fallback = "") => (list.includes(v) ? v : fallback);
export const rid = (n = 6) => randomBytes(n).toString("hex");

/* ── Zeit (immer deutsche Zeit) ───────────────────────────────── */
export function berlinNow() {
  // "2026-11-27 17:54:00" → "2026-11-27T17:54"
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date()).replace(" ", "T");
}
export const eventEnd = (e) => `${e.date}T${e.endTime || "23:59"}`;
export const eventStart = (e) => `${e.date}T${e.time || "00:00"}`;
export const isPast = (e, now = berlinNow()) => eventEnd(e) < now;

/* ── Veranstaltungen der Website (nur lesen, für den Team-Kalender) ── */
export async function loadEvents() {
  try {
    const r = await fetch(SITE + "/data/events.json", { headers: { accept: "application/json" } });
    if (!r.ok) return [];
    const d = await r.json();
    return (d.items || []).filter((e) => e.published !== false && /^\d{4}-\d{2}-\d{2}/.test(e.date || "")).map((e) => ({
      id: String(e.id), title: e.title || "Veranstaltung", date: e.date.slice(0, 10), time: e.date.slice(11, 16) || "",
      endTime: (e.end_date || "").slice(11, 16) || "", place: e.location || "", published: true,
    }));
  } catch { return []; }
}

/* ── Externe Kalender (öffentliche iCal-Feeds, z. B. CLGI Europa) ── */
export const DEFAULT_EXT_CALS = [{ id: "clgi-europa", name: "CLGI Europa", color: "#6B4FA0", url: "https://calendar.google.com/calendar/ical/europe.media%40clgi.org/public/basic.ics" }];
function icsUnfold(t) { return t.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, ""); }
const icsText = (v) => String(v || "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
function icsTime(val, params) {
  // → { date: "YYYY-MM-DD", time: "HH:MM" | "" } in Berliner Zeit
  const m = String(val).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[4] || /VALUE=DATE(?!-)/.test(params)) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: "" };
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    const f = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
    return { date: f.slice(0, 10), time: f.slice(11, 16) };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` }; // TZID Europe/… = Berliner Zeit
}
function addIso(iso, days) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
function addMonths(iso, n) { const [y, mo, d] = iso.split("-").map(Number); const x = new Date(Date.UTC(y, mo - 1 + n, d, 12)); return x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; }
export function parseIcs(text, cal, from, to) {
  const out = [];
  for (const block of icsUnfold(text).split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0]; const f = {}; const ex = new Set();
    for (const line of body.split("\n")) {
      const i = line.indexOf(":"); if (i < 1) continue;
      const [name, ...pp] = line.slice(0, i).split(";"); const val = line.slice(i + 1); const params = pp.join(";");
      if (name === "EXDATE") val.split(",").forEach((v) => { const t = icsTime(v, params); if (t) ex.add(t.date); });
      else if (!f[name]) f[name] = { val, params };
    }
    if (/CANCELLED/i.test(f.STATUS?.val || "")) continue;
    const st = f.DTSTART && icsTime(f.DTSTART.val, f.DTSTART.params); if (!st) continue;
    let en = f.DTEND && icsTime(f.DTEND.val, f.DTEND.params);
    if (en && !st.time && en.date > st.date) en = { date: addIso(en.date, -1), time: "" }; // ganztägig: Ende exklusiv
    const span = en ? Math.round((Date.parse(en.date) - Date.parse(st.date)) / 864e5) : 0;
    const base = { cal: cal.id, calName: cal.name, color: cal.color, title: icsText(f.SUMMARY?.val) || "Termin", time: st.time, endTime: en && en.date === st.date ? en.time : "",
      place: icsText(f.LOCATION?.val).slice(0, 200), note: icsText(f.DESCRIPTION?.val).replace(/<[^>]+>/g, " ").slice(0, 1200), url: (icsText(f.URL?.val).match(/^https?:\/\/\S+/) || [""])[0], uid: icsText(f.UID?.val) };
    const push = (date) => { if (ex.has(date)) return; const endDate = span > 0 ? addIso(date, span) : ""; if ((endDate || date) < from || date > to) return; out.push({ ...base, id: "x-" + cal.id + "-" + (base.uid || base.title).slice(0, 40).replace(/[^\w-]/g, "") + "-" + date, date, endDate }); };
    const rr = f.RRULE?.val;
    if (!rr) { push(st.date); continue; }
    const r = Object.fromEntries(rr.split(";").map((x) => x.split("=")));
    const iv = Math.max(1, parseInt(r.INTERVAL, 10) || 1), count = parseInt(r.COUNT, 10) || 400;
    const until = r.UNTIL ? icsTime(r.UNTIL.slice(0, 15).replace(/Z?$/, r.UNTIL.endsWith("Z") ? "Z" : ""), "")?.date || to : to;
    let d = st.date, n = 0, guard = 0;
    while (d && d <= until && d <= to && n < count && guard++ < 800) {
      push(d); n++;
      d = r.FREQ === "DAILY" ? addIso(d, iv) : r.FREQ === "WEEKLY" ? addIso(d, 7 * iv) : r.FREQ === "MONTHLY" ? addMonths(d, iv) : r.FREQ === "YEARLY" ? addMonths(d, 12 * iv) : null;
    }
  }
  return out;
}
export async function loadExternal() {
  const st = await store("team");
  const cals = (await st.get("extCals", { type: "json" })) || DEFAULT_EXT_CALS;
  const today = new Date().toISOString().slice(0, 10), from = addIso(today, -120), to = addIso(today, 430);
  const all = [];
  for (const cal of cals.filter((c) => c.url && c.active !== false)) {
    const key = "extCache/" + cal.id; let cache = await st.get(key, { type: "json" });
    if (!cache || Date.now() - cache.at > 3 * 3600_000) {
      try {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
        const r = await fetch(cal.url, { signal: ctrl.signal, headers: { accept: "text/calendar" } }); clearTimeout(t);
        if (r.ok) { const text = await r.text(); if (/BEGIN:VCALENDAR/.test(text)) { cache = { at: Date.now(), items: parseIcs(text, cal, from, to) }; await st.setJSON(key, cache); } }
      } catch (e) { console.error("ext-cal", cal.id, e?.message); }
    }
    if (cache?.items) all.push(...cache.items.map((x) => ({ ...x, color: cal.color, calName: cal.name })));
  }
  return { cals: cals.map(({ id, name, color, url, active }) => ({ id, name, color, url, active: active !== false })), items: all };
}

/* ── Admin-Login ──────────────────────────────────────────────── */
const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k] ?? "");

export function checkPassword(pw) {
  const real = env("ADMIN_PASSWORD");
  if (!real) return false;
  const a = Buffer.from(String(pw ?? "")), b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function teamSecret() {
  const own = env("ADMIN_SECRET") || env("ADMIN_PASSWORD");
  if (own) return own + "|nol-team";
  const gh = env("GITHUB_TOKEN");
  return gh ? createHmac("sha256", "nol-team").update(gh).digest("hex") : "";
}
const sign = (payload) => createHmac("sha256", teamSecret()).update(payload).digest("base64url");
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Token = Daten (wer, Rolle, Version, Ablauf) + Signatur. Haupt-Passwort = Benutzer "root".
export function makeToken({ uid = "root", role = "admin", ver = 0 } = {}, hours = 12) {
  const payload = Buffer.from(JSON.stringify({ u: uid, r: role, v: ver, e: Date.now() + hours * 3600_000 })).toString("base64url");
  return payload + "." + sign(payload);
}
function readToken(token) {
  if (!teamSecret() || typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEq(sign(payload), sig)) return null;
  try { const d = JSON.parse(Buffer.from(payload, "base64url").toString()); return d && d.e > Date.now() ? d : null; } catch { return null; }
}
export const checkToken = (token) => !!readToken(token);
// Beliebige signierte Daten (z. B. Anmelde-Link per E-Mail). Feld e = Ablauf in ms.
export function signData(obj) { const p = Buffer.from(JSON.stringify(obj)).toString("base64url"); return p + "." + sign(p); }
export const readTokenData = (t) => readToken(t);
// Diese Adressen dürfen sich per E-Mail-Link als Haupt-Admin einrichten (auch ohne vorhandenes Konto)
// Weitere Adressen über die Netlify-Variable ADMIN_EMAILS (durch Komma getrennt).
export const bootstrapAdmins = () => ("newnessoflife@clgi.org,emmanuel.quainoo@clgi.org," + (env("TEAM_ADMIN_EMAILS") || "")).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);

// Liefert die angemeldete Person – oder null. Gesperrte/gelöschte Konten fliegen sofort raus.
export async function session(token) {
  const t = readToken(token);
  if (!t) return null;
  if (t.u === "root") return { id: "root", name: "Admin", role: "admin", root: true, board: true };
  const u = (await loadUsers()).find((x) => x.id === t.u);
  if (!u || !u.active || (u.ver || 0) !== t.v) return null;
  return { id: u.id, name: u.name, role: u.role, mustChange: !!u.mustChange, board: u.role === "admin" || !!u.board, email: u.email || "" };
}

/* ── Team-Konten ──────────────────────────────────────────────── */
export const ROLES = ["admin", "team", "lesen"];
export const ROLE_LABEL = { admin: "Admin", team: "Bearbeiten", lesen: "Nur ansehen" };

// Inhalte für „Vision & Zuständigkeiten“ (übernommen aus Notion, im Team-Bereich durch Admins änderbar)
export const DEFAULT_CONTENT = {
  vision: {
    was: "Newness of Life ist eine Freikirche in Mainz und Teil der weltweiten Church of the Living God International. Wir predigen auf Deutsch und Englisch.",
    geschichte: "",
    satz: "Menschen mit Gottes Liebe erreichen, im Glauben wachsen und als Gemeinde zusammenstehen.",
    reflexion: "Was hat Gott bewegt? Wo haben wir Frucht gesehen?\nWas lief gut und soll bleiben?\nWas machen wir beim nächsten Mal besser?\nWer braucht Dank, wer braucht Unterstützung?",
  },
  leads: [],
  gemeinsam: "",
};
export async function loadContent() {
  const c = await (await store("team")).get("content", { type: "json" });
  return { ...DEFAULT_CONTENT, ...(c || {}), vision: { ...DEFAULT_CONTENT.vision, ...(c?.vision || {}) } };
}
export function hashPw(pw) {
  const salt = randomBytes(16);
  return "s1$" + salt.toString("base64url") + "$" + scryptSync(String(pw), salt, 32).toString("base64url");
}
export function verifyPw(pw, stored) {
  const [v, salt, hash] = String(stored || "").split("$");
  if (v !== "s1" || !salt || !hash) return false;
  return safeEq(scryptSync(String(pw ?? ""), Buffer.from(salt, "base64url"), 32).toString("base64url"), hash);
}
export async function loadUsers() {
  const list = await (await store("team")).get("users", { type: "json" });
  return Array.isArray(list) ? list : [];
}
export async function saveUsers(list) { await (await store("team")).setJSON("users", list); }
export const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, bereich: u.bereich || "", role: u.role, active: !!u.active, color: u.color || "", phone: u.phone || "", board: u.role === "admin" || !!u.board });
// Handynummer → internationales Format ohne + (für WhatsApp), z. B. 0151… → 49151…
export const normPhone = (p) => { let d = String(p || "").replace(/[^\d+]/g, ""); if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "49" + d.slice(1); return /^\d{8,15}$/.test(d) ? d : ""; };

/* ── Push-Benachrichtigungen (kostenlos, wie bei einer App) ───── */
export async function vapidKeys() {
  const st = await store("team");
  let k = await st.get("vapid", { type: "json" });
  if (!k?.publicKey) {
    const wpm = await import("web-push"); const wp = wpm.default || wpm;
    k = wp.generateVAPIDKeys();
    await st.setJSON("vapid", k);
  }
  return k;
}
const subKey = (uid, endpoint) => `push/${uid}/` + createHmac("sha256", "ep").update(endpoint).digest("hex").slice(0, 24);
export async function savePushSub(uid, sub, ua) {
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return false;
  await (await store("team")).setJSON(subKey(uid, sub.endpoint), { sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, ua: String(ua || "").slice(0, 160), at: new Date().toISOString() });
  return true;
}
export async function removePushSub(uid, endpoint) { await (await store("team")).delete(subKey(uid, String(endpoint || ""))); }
export async function pushCount(uid) { return (await listKeys(await store("team"), `push/${uid}/`)).length; }

// Schickt eine Benachrichtigung an alle Geräte der angegebenen Personen. Tote Geräte werden entfernt.
export async function sendPush(uids, payload) {
  const ids = [...new Set(uids)].filter(Boolean);
  if (!ids.length) return 0;
  const wpm = await import("web-push"); const wp = wpm.default || wpm;
  const k = await vapidKeys();
  wp.setVapidDetails("mailto:newnessoflife@clgi.org", k.publicKey, k.privateKey);
  const st = await store("team");
  let sent = 0;
  for (const uid of ids) {
    for (const key of await listKeys(st, `push/${uid}/`)) {
      const rec = await st.get(key, { type: "json" });
      if (!rec?.sub) continue;
      try { await wp.sendNotification(rec.sub, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await st.delete(key); }
    }
  }
  return sent;
}
// Wer ist gemeint? "alle" = alle aktiven Konten (+ Haupt-Admin)
export async function recipients(who, exclude) {
  const users = (await loadUsers()).filter((u) => u.active);
  const ids = who === "alle" || !who ? [...users.map((u) => u.id), "root"] : [who];
  return ids.filter((id) => id !== exclude);
}

/* ── Google-Drive-Brücke (Apps Script) ────────────────────────── */
export const driveConfigured = () => !!(env("GDRIVE_BRIDGE_URL") && env("GDRIVE_BRIDGE_SECRET"));

// Schickt eine Datei an die Apps-Script-Web-App, die sie in Google Drive ablegt.
export async function driveSend({ kind = "upload", folder = "Sonstiges", name, mimeType, base64, description = "" }) {
  if (!driveConfigured()) return { ok: false, error: "nicht_eingerichtet" };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(env("GDRIVE_BRIDGE_URL"), {
      method: "POST", redirect: "follow", signal: ctrl.signal,
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: env("GDRIVE_BRIDGE_SECRET"), kind, folder, name, mimeType, data: base64, description }),
    });
    const text = await res.text();
    let d; try { d = JSON.parse(text); } catch { return { ok: false, error: "antwort_" + res.status }; }
    return d.ok ? { ok: true, id: d.id, url: d.url } : { ok: false, error: d.error || "fehler" };
  } catch (e) {
    return { ok: false, error: e.name === "AbortError" ? "zeitueberschreitung" : "verbindung" };
  } finally { clearTimeout(t); }
}

/* ── Dokumente ────────────────────────────────────────────────── */
export const DOC_CATS = ["Vision & Leitbild", "Glaubensgrundlagen", "Verein & Satzung", "Finanzen & Belege", "Protokolle", "Gottesdienst & Lobpreis", "Events", "Sonstiges"];
export const DEFAULT_LINKS = [];

/* ── Aufgaben & Team-Kalender ─────────────────────────────────── */
export const TASK_STATUS = ["offen", "in_arbeit", "erledigt"];
export const TASK_AREAS = ["Gottesdienst", "Lobpreis & Technik", "Gebet", "Kinder & Jugend", "Social Media & Website", "Finanzen", "Organisation", "Sonstiges"];
export const CAL_TYPES = ["Gottesdienst", "Gebet", "Bibelstudium", "Event", "Externes Event", "Treffen", "Planung", "Probe", "Deadline", "Entfällt", "Sonstiges"];
export const TASK_REMIND = ["", "0", "1", "3", "7"];        // Tage vor Fälligkeit, morgens um 9
export const CAL_REMIND = ["", "1h", "3h", "1d", "3d", "1w"]; // vor Beginn
export const REMIND_MIN = { "1h": 60, "3h": 180, "1d": 1440, "3d": 4320, "1w": 10080 };

// Vorlagen: Aufgaben rückwärts ab dem Datum (Tage relativ zum Event-Tag)
export const TEMPLATES = {
  event: { name: "Besonderes Event (z. B. Gospel Night)", steps: [
    [-42, "Termin, Ort und Ablauf-Idee festlegen", "Organisation"], [-35, "Gastsprecher / Gäste anfragen", "Organisation"],
    [-28, "Flyer gestalten und auf die Website stellen", "Social Media & Website"], [-21, "Event auf Instagram & WhatsApp ankündigen", "Social Media & Website"],
    [-21, "Lobpreis-Setlist festlegen", "Lobpreis & Technik"], [-14, "Helfer einteilen (Empfang, Technik, Kinder)", "Organisation"],
    [-14, "Technik & Sound planen", "Lobpreis & Technik"], [-10, "Gebetszeit für das Event", "Gebet"], [-7, "Lobpreis-Probe", "Lobpreis & Technik"],
    [-7, "Erinnerung in der Gemeinde und online", "Social Media & Website"], [-2, "Kollekte / Spenden vorbereiten", "Finanzen"],
    [-1, "Aufbau und Soundcheck", "Lobpreis & Technik"], [2, "Danke-Post mit Fotos", "Social Media & Website"], [7, "Nachbesprechung", "Organisation"],
  ] },
  gottesdienst: { name: "Gottesdienst-Vorbereitung", steps: [
    [-7, "Predigt / Predigtdienst klären", "Gottesdienst"], [-5, "Setlist an das Lobpreisteam", "Lobpreis & Technik"],
    [-3, "Kindergottesdienst vorbereiten", "Kinder & Jugend"], [-2, "Folien vorbereiten", "Lobpreis & Technik"], [-1, "Ankündigungen sammeln", "Organisation"],
  ] },
  schulung: { name: "Seminar / Schulung", steps: [
    [-21, "Thema und Ziel festlegen", "Organisation"], [-14, "Teilnehmer einladen", "Social Media & Website"],
    [-10, "Raum / Online-Link organisieren", "Organisation"], [-3, "Unterlagen vorbereiten", "Organisation"], [3, "Feedback einsammeln", "Organisation"],
  ] },
};
// Welcher Bereich gehört standardmäßig zu wem (Benutzername) – im Team-Bereich anpassbar über die Aufgaben selbst
export const AREA_OWNER = {};

export async function loadTeamItems(prefix) {
  const st = await store("team");
  return getMany(st, await listKeys(st, prefix));
}

// Geheimer Abo-Link für Handy-Kalender (Google, Apple, Outlook).
export async function icalKey(renew = false) {
  const st = await store("team");
  let k = renew ? "" : await st.get("icalKey", { type: "text" });
  if (!k) { k = rid(18); await st.set("icalKey", k); }
  return k;
}
export async function checkIcalKey(k) {
  const real = await (await store("team")).get("icalKey", { type: "text" });
  return !!real && typeof k === "string" && safeEq(k, real);
}

// Komplett-Sicherung aller Website-Daten (ohne Dateiinhalte, ohne Passwörter).
export async function buildBackup() {
  const events = await loadEvents();
  const dst = await store("docs"); const docs = await getMany(dst, await listKeys(dst, "meta/"));
  const links = (await (await store("settings")).get("links", { type: "json" })) || DEFAULT_LINKS;
  const team = (await loadUsers()).map(publicUser);
  const tasks = await loadTeamItems("task/");
  const calendar = await loadTeamItems("cal/");
  const projects = await loadTeamItems("proj/");
  const goals = await loadTeamItems("goal/");
  return { createdAt: new Date().toISOString(), site: "newnessoflife.de", events, docs, links, team, tasks, calendar, projects, goals };
}

/* ── Ticket per E-Mail (Brevo) ────────────────────────────────── */
export const SITE = "https://newnessoflife.de";
export const mailConfigured = () => !!env("BREVO_API_KEY");
// Kopie jeder verschickten Mail an das Newness of Life-Postfach (abschaltbar mit MAIL_BCC=aus)
const mailBcc = (to) => { const b = (env("MAIL_BCC") || "newnessoflife@clgi.org").trim().toLowerCase(); return b === "aus" || b === (to || "").toLowerCase() ? "" : b; };
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WDL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export function longDate(d) {
  const [y, m, da] = d.split("-").map(Number);
  return `${WDL[new Date(Date.UTC(y, m - 1, da)).getUTCDay()]}, ${da}. ${MON[m - 1]} ${y}`;
}
export async function sendMail({ to, name, subject, html, text, tag = "team" }) {
  // Team-Mails (Einladungen, Registrierung, Freigabe) kommen von team@ – tickets@ ist nur für Tickets
  const fromEmail = env("MAIL_FROM_TEAM") || "team@newnessoflife.de";
  const key = env("BREVO_API_KEY");
  if (!key || !to) return false;
  const entryMail = to;
  let r;
  try { r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Newness of Life Team", email: fromEmail },
      replyTo: { email: env("MAIL_REPLY_TO") || "newnessoflife@clgi.org", name: "Newness of Life" },
      ...(mailBcc(entryMail) ? { bcc: [{ email: mailBcc(entryMail), name: "Newness of Life Kopie" }] } : {}),
      to: [{ email: to, name: name || to }], subject, htmlContent: html, textContent: text, tags: [tag],
    }),
  }); } catch (err) { console.error("brevo", err?.message); return false; }
  if (!r.ok) { console.error("brevo", r.status, (await r.text()).slice(0, 300)); return false; }
  return true;
}

const NAVY = "#15233B", GOLD = "#B98A3C", INK = "#15233B", SOFT = "#4A5568", BG = "#F2F5FA";
function frame({ title, preheader = "", body, footer }) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${BG}">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden">
  <tr><td style="background:${NAVY};padding:20px 32px;border-bottom:4px solid ${GOLD}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td width="44"><img src="${SITE}/images/logo-mail.png" width="36" height="42" alt="" style="display:block;border:0"></td>
    <td style="font:700 17px/1.2 Georgia,serif;color:#FFFFFF">Newness of Life<br><span style="font:400 12px/1.4 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:${GOLD}">Team-Bereich</span></td></tr></table></td></tr>
  ${body}
  <tr><td style="background:${BG};padding:22px 32px" align="center"><p style="margin:0;font:400 12px/1.8 Arial,sans-serif;color:#6B7280">Newness of Life · Hebbelstr. 56–60 · 55127 Mainz · <a href="${SITE}" style="color:${INK};text-decoration:none">newnessoflife.de</a>${footer ? "<br>" + esc(footer) : ""}</p></td></tr>
</table></td></tr></table></body></html>`;
}
const btn = (label, url) => `<a href="${esc(url)}" style="display:inline-block;padding:15px 28px;background:#2350B8;color:#FFFFFF;font:700 15px/1 Arial,sans-serif;text-decoration:none;border-radius:8px">${esc(label)}</a>`;
const kickerH = (kicker, title) => `<p style="margin:0 0 8px;font:700 12px/1.4 Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:${GOLD}">${esc(kicker)}</p>
    <h1 style="margin:0 0 16px;font:700 26px/1.25 Georgia,serif;color:${INK}">${esc(title)}</h1>`;

export function welcomeMail({ name, email, link, roleLabel, bereich }) {
  const first = String(name).split(" ")[0];
  const row = (k, v, last) => `<tr><td style="padding:14px 20px;${last ? "" : "border-bottom:1px solid #E5E9F0;"}font:700 11px/1.4 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#6B7280;width:38%;vertical-align:top">${k}</td><td style="padding:14px 20px;${last ? "" : "border-bottom:1px solid #E5E9F0;"}font:400 15px/1.5 Arial,sans-serif;color:${INK}">${esc(v)}</td></tr>`;
  const body = `<tr><td style="padding:36px 32px 8px">${kickerH("Dein Zugang ist fertig", `Willkommen im Team, ${first}!`)}
    <p style="margin:0;font:400 16px/1.7 Arial,sans-serif;color:${SOFT}">Für dich wurde ein Konto im Team-Bereich von Newness of Life angelegt. Dort planen wir gemeinsam: Aufgaben, Kalender, Planung und Dokumente – alles an einem Ort.</p></td></tr>
  <tr><td style="padding:22px 32px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #D6DCE6;border-radius:10px">
    ${row("Anmelden mit", email, false)}${row("Rechte", roleLabel, !bereich)}${bereich ? row("Dein Bereich", bereich, true) : ""}
  </table></td></tr>
  <tr><td align="center" style="padding:26px 32px 8px">${btn("Passwort festlegen & loslegen", link)}
    <p style="margin:12px 0 0;font:400 13px/1.6 Arial,sans-serif;color:#6B7280">Der Link gilt 7 Tage und funktioniert nur einmal.</p></td></tr>
  <tr><td style="padding:18px 32px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};border-radius:10px"><tr><td style="padding:18px 20px;font:400 14px/1.7 Arial,sans-serif;color:${SOFT}">
    <b style="color:${INK}">So geht's</b><br>
    1. Auf den Knopf tippen und dein eigenes Passwort wählen.<br>
    2. Danach meldest du dich auf <a href="${SITE}/admin/" style="color:#2350B8">newnessoflife.de/admin</a> mit deiner E-Mail-Adresse und deinem Passwort an.<br>
    3. Tipp fürs Handy: Seite öffnen, „Zum Home-Bildschirm“ wählen – dann hast du den Team-Bereich wie eine App.<br><br>
    Passwort vergessen? Auf der Anmeldeseite „Passwort vergessen“ antippen.</td></tr></table></td></tr>`;
  const html = frame({ title: "Willkommen im Team von Newness of Life", preheader: "Dein Zugang zum Team-Bereich ist fertig. Leg jetzt dein Passwort fest.", body, footer: "Du bekommst diese E-Mail, weil du ins Team eingeladen wurdest." });
  const text = `Willkommen im Team, ${first}!\n\nFür dich wurde ein Konto im Team-Bereich von Newness of Life angelegt.\nAnmelden mit: ${email}\n\nPasswort festlegen (Link gilt 7 Tage): ${link}\n\nDanach: ${SITE}/admin/`;
  return { subject: "Willkommen im Team von Newness of Life – dein Zugang ist fertig", html, text };
}

/* ── Kurze Team-Mails im gleichen Design (Registrierung, Freigabe, Anmelde-Link) ── */
export function simpleMail({ kicker, title, paragraphs = [], button, buttonUrl, footer }) {
  const ps = paragraphs.map((p) => `<p style="margin:0 0 14px;font:400 16px/1.7 Arial,sans-serif;color:${SOFT}">${p}</p>`).join("");
  const body = `<tr><td style="padding:36px 32px 12px">${kickerH(kicker, title)}${ps}</td></tr>
  ${button ? `<tr><td align="center" style="padding:6px 32px 34px">${btn(button, buttonUrl)}</td></tr>` : ""}`;
  const html = frame({ title, body, footer });
  const text = [title, "", ...paragraphs.map((p) => p.replace(/<[^>]+>/g, "")), button ? `${button}: ${buttonUrl}` : ""].join("\n");
  return { html, text };
}
export const adminInbox = () => env("ADMIN_NOTIFY_EMAIL") || "newnessoflife@clgi.org";
