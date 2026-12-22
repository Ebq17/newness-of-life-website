// POST /api/team – Team-Bereich von Newness of Life (Konten, Aufgaben, Kalender, Planung, Dokumente).
// Übernommen vom POWERHOUSE-System; Events, Tickets, Gebet und Spenden laufen hier nicht.
import { createHash } from "node:crypto";
import {
  json, readBody, clean, oneOf, store, listKeys, getMany, rid,
  loadEvents, loadExternal, checkPassword, makeToken, readTokenData, signData, session, mailConfigured, sendMail, welcomeMail, simpleMail, adminInbox, SITE, bootstrapAdmins,
  driveSend, driveConfigured, DOC_CATS, DEFAULT_LINKS, buildBackup,
  ROLES, loadContent, hashPw, verifyPw, loadUsers, saveUsers, publicUser,
  TASK_STATUS, TASK_AREAS, CAL_TYPES, loadTeamItems, icalKey,
  normPhone, vapidKeys, savePushSub, removePushSub, pushCount, sendPush, recipients,
  TASK_REMIND, CAL_REMIND, TEMPLATES, AREA_OWNER,
} from "../lib/team-core.mjs";

const ADMIN_URL = "/admin/";
const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(v);
const findLogin = (list, v) => { const k = String(v || "").trim().toLowerCase(); return k ? list.find((x) => x.username === k || (x.email && x.email === k)) : null; };
// Benutzername aus Name ableiten, eindeutig machen (stephan, stephan2 …)
function makeUsername(list, name) {
  const base = clean(name, 40).toLowerCase().split(/\s+/)[0].replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9._-]/g, "") || "person";
  let u = base, i = 2; while (list.some((x) => x.username === u)) u = base + i++;
  return u;
}
// Benachrichtigung verschicken, ohne dass ein Fehler das Speichern blockiert
const notify = async (uids, payload) => { try { await sendPush(uids, payload); } catch {} };

// Nur für Admins (Emmanuel / Haupt-Passwort): Konten, Spendendaten, Sicherungen.
// „Nur ansehen“: darf lesen, kommentieren, eigene Aufgaben abhaken, eigenes Konto pflegen
const READ_OK = new Set(["me", "team", "tasks", "calendar", "projects", "goals", "rateGoal", "meetings", "addAgenda", "data", "docs", "getDoc", "content", "commentTask", "saveTask",
  "changePassword", "saveMyPhone", "pushInfo", "pushSubscribe", "pushUnsubscribe", "pushTest"]);
const ADMIN_ONLY = new Set(["inviteUser", "saveContent", "approveUser", "rejectUser", "makeResetLink", "users", "saveUser", "deleteUser", "backup", "backupToDrive", "renewIcal"]);

const BOARD_ONLY = new Set(["meetings", "saveMeeting", "addAgenda", "deleteMeeting", "meetingTasks", "notifyMeeting", "saveMeetSlot"]);
const MAX_FILE = 4_200_000; // ca. 4 MB pro Datei (Grenze der Server-Funktion)
const safeName = (n) => clean(n, 140).replace(/[\\/:*?"<>|]+/g, "_") || "datei";

async function syncDoc(dst, meta) {
  const bytes = await dst.get("file/" + meta.id, { type: "arrayBuffer" });
  if (!bytes) return { ...meta, drive: { ok: false, error: "datei_fehlt" } };
  const r = await driveSend({ folder: meta.cat, name: meta.name, mimeType: meta.mime, base64: Buffer.from(bytes).toString("base64"),
    description: (meta.note ? meta.note + " · " : "") + "Hochgeladen über newnessoflife.de am " + meta.createdAt.slice(0, 10) });
  const next = { ...meta, drive: r.ok ? { ok: true, url: r.url, id: r.id, at: new Date().toISOString() } : { ok: false, error: r.error, at: new Date().toISOString() } };
  await dst.setJSON("meta/" + meta.id, next);
  return next;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => clean(s, 60).toLowerCase()
  .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event";
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v) => /^\d{2}:\d{2}$/.test(v);

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b; try { b = await readBody(req); } catch { return json({ error: "bad_request" }, 400); }

  if (b.action === "login") {
    const name = clean(b.username, 60).toLowerCase();
    if (!name) {
      if (!checkPassword(b.password)) { await sleep(900); return json({ error: "falsches_passwort" }, 401); }
      return json({ token: makeToken(), me: { id: "root", name: "Admin", role: "admin", root: true } });
    }
    const u = findLogin(await loadUsers(), name);
    if (!u || !verifyPw(b.password, u.pw)) { await sleep(900); return json({ error: "falsches_passwort" }, 401); }
    if (u.pending) return json({ error: "wartet" }, 403);
    if (!u.active) { await sleep(900); return json({ error: "gesperrt" }, 403); }
    return json({ token: makeToken({ uid: u.id, role: u.role, ver: u.ver || 0 }, 24 * 180),
      me: { id: u.id, name: u.name, role: u.role, mustChange: !!u.mustChange } });
  }
  /* ── Passwort vergessen (ohne Anmeldung) ── */
  const sha = (t) => createHash("sha256").update(String(t)).digest("hex");
  if (b.action === "register") {
    if (b.website) { await sleep(800); return json({ ok: true }); } // Spam-Falle
    const name = clean(b.name, 60), email = clean(b.email, 200).toLowerCase(), pw = String(b.password || "");
    if (name.length < 2 || !isEmail(email)) return json({ error: "angaben" }, 400);
    if (pw.length < 8) return json({ error: "passwort_kurz" }, 400);
    const list = await loadUsers();
    if (list.some((x) => x.email === email)) { await sleep(600); return json({ error: "email_vergeben" }, 409); }
    if (list.filter((x) => x.pending).length >= 25) return json({ error: "zu_viele" }, 429);
    const u = { id: "u-" + rid(5), name, username: makeUsername(list, name), email, phone: normPhone(b.phone), bereich: "", note: clean(b.note, 300),
      role: "team", active: false, pending: true, pw: hashPw(pw), mustChange: false, ver: 0, color: "", createdAt: new Date().toISOString() };
    await saveUsers([...list, u]);
    const admins = [...list.filter((x) => x.active && x.role === "admin").map((x) => x.id), "root"];
    await notify(admins, { title: "👤 Neue Registrierung: " + name, body: email + (u.note ? " · " + u.note.slice(0, 80) : "") + " – bitte bestätigen", url: ADMIN_URL + "#approve-user=" + u.id, tag: "reg-" + u.id });
    // E-Mails: Bestätigung an die Person, Hinweis ans Gemeinde-Postfach
    try {
      const esc2 = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
      const m1 = simpleMail({ kicker: "Anfrage erhalten", title: `Danke, ${name.split(" ")[0]}!`, paragraphs: ["Deine Registrierung für den Team-Bereich von Newness of Life ist bei uns angekommen.", "Ein Admin schaut sie sich an und schaltet dich frei. Sobald das passiert ist, bekommst du eine E-Mail und kannst dich mit deiner E-Mail-Adresse und deinem Passwort anmelden."], footer: "Du bekommst diese E-Mail, weil du dich im Team-Bereich von Newness of Life registriert hast." });
      await sendMail({ to: email, name, subject: "Deine Registrierung bei Newness of Life ist eingegangen", html: m1.html, text: m1.text, tag: "registrierung" });
      const m2 = simpleMail({ kicker: "Neue Registrierung", title: `${name} möchte ins Team`, paragraphs: [`<b>E-Mail:</b> ${esc2(email)}`, u.note ? `<b>Nachricht:</b> ${esc2(u.note)}` : "", "Öffne den Team-Bereich, um die Person freizugeben und die Rechte festzulegen, oder um die Anfrage abzulehnen."].filter(Boolean), button: "Jetzt prüfen", buttonUrl: SITE + ADMIN_URL + "#approve-user=" + u.id });
      await sendMail({ to: adminInbox(), name: "Newness of Life", subject: `Neue Registrierung: ${name} – bitte freigeben`, html: m2.html, text: m2.text, tag: "registrierung-admin" });
    } catch (err) { console.error("reg-mail", err); }
    return json({ ok: true, username: u.username });
  }

  if (b.action === "forgot") {
    const list = await loadUsers();
    const f = findLogin(list, clean(b.username, 200)); const u = f && f.active ? f : null;
    const last = u?.resetRequestAt ? Date.parse(u.resetRequestAt) : 0;
    if (u && Date.now() - last > 2 * 60_000) {
      const tok = rid(24);
      u.resetRequestAt = new Date().toISOString(); u.resetHash = sha(tok); u.resetExp = new Date(Date.now() + 2 * 3600_000).toISOString();
      await saveUsers(list);
      if (u.email) {
        try {
          const m = simpleMail({ kicker: "Passwort vergessen", title: `Neues Passwort festlegen`, paragraphs: [`Hallo ${u.name.split(" ")[0]}, über den Knopf legst du ein neues Passwort für den Team-Bereich fest. Der Link gilt 2 Stunden und funktioniert nur einmal.`, "Du hast das nicht angefordert? Dann ignoriere diese E-Mail einfach – dein altes Passwort bleibt gültig."], button: "Neues Passwort festlegen", buttonUrl: `${SITE}${ADMIN_URL}#reset=${tok}` });
          await sendMail({ to: u.email, name: u.name, subject: "Neues Passwort für den Team-Bereich", html: m.html, text: m.text, tag: "passwort" });
        } catch (err) { console.error("forgot-mail", err); }
      } else {
        const admins = [...list.filter((x) => x.active && x.role === "admin" && x.id !== u.id).map((x) => x.id), "root"];
        await notify(admins, { title: "🔑 " + u.name + " hat das Passwort vergessen", body: "Tippen, um einen Link zum Zurücksetzen zu schicken.", url: ADMIN_URL + "#reset-user=" + u.id, tag: "reset-" + u.id });
      }
    }
    await sleep(700);
    return json({ ok: true }); // immer gleiche Antwort – verrät nicht, ob es das Konto gibt
  }

  /* ── Anmelde-Link per E-Mail (ohne Passwort; auch zum ersten Einrichten der Haupt-Admins) ── */
  if (b.action === "linkLogin") {
    const email = clean(b.email, 200).toLowerCase();
    if (!isEmail(email)) return json({ error: "email" }, 400);
    const list = await loadUsers();
    const u = list.find((x) => x.email === email && x.active);
    if ((u || bootstrapAdmins().includes(email)) && mailConfigured()) {
      const tok = signData({ t: "link", m: email, e: Date.now() + 20 * 60_000, n: rid(4) });
      try {
        const m = simpleMail({ kicker: "Anmeldung", title: "Dein Anmelde-Link", paragraphs: ["Tippe auf den Knopf, um dich im Team-Bereich von Newness of Life anzumelden. Der Link gilt 20 Minuten.", "Du hast keine Anmeldung angefordert? Dann ignoriere diese E-Mail einfach – ohne den Link kann sich niemand anmelden."], button: "Jetzt anmelden", buttonUrl: `${SITE}${ADMIN_URL}#login=${tok}` });
        await sendMail({ to: email, name: u?.name || "", subject: "Dein Anmelde-Link für den Team-Bereich", html: m.html, text: m.text, tag: "anmeldelink" });
      } catch (err) { console.error("link-mail", err); }
    }
    await sleep(500);
    return json({ ok: true });
  }
  if (b.action === "linkVerify") {
    const d = readTokenData(b.link);
    if (!d || d.t !== "link") { await sleep(600); return json({ error: "link_ungueltig" }, 400); }
    const list = await loadUsers();
    let u = list.find((x) => x.email === d.m);
    if (!u && bootstrapAdmins().includes(d.m)) {
      // Erster Login eines Haupt-Admins: Konto automatisch anlegen
      const nm = d.m === "emmanuel.quainoo@clgi.org" ? "Emmanuel Quainoo" : d.m.split("@")[0];
      u = { id: "u-" + rid(5), name: nm, username: makeUsername(list, d.m.split("@")[0]), email: d.m, bereich: "", color: "", phone: "",
        role: "admin", active: true, pending: false, pw: "", mustChange: true, ver: 0, createdAt: new Date().toISOString() };
      list.push(u); await saveUsers(list);
    }
    if (!u || !u.active) { await sleep(600); return json({ error: "link_ungueltig" }, 400); }
    if (!u.pw) {
      // Noch kein Passwort: direkt zum „Passwort festlegen“
      const tok = rid(24);
      u.resetHash = sha(tok); u.resetExp = new Date(Date.now() + 2 * 3600_000).toISOString();
      await saveUsers(list);
      return json({ reset: tok });
    }
    return json({ token: makeToken({ uid: u.id, role: u.role, ver: u.ver || 0 }, 24 * 180), me: { id: u.id, name: u.name, role: u.role, mustChange: !!u.mustChange } });
  }
  if (b.action === "checkReset" || b.action === "resetPassword") {
    const list = await loadUsers();
    const u = typeof b.reset === "string" && b.reset.length > 20 ? list.find((x) => x.resetHash && x.resetHash === sha(b.reset) && x.active) : null;
    if (!u || !(Date.parse(u.resetExp) > Date.now())) { await sleep(600); return json({ error: "link_ungueltig" }, 400); }
    if (b.action === "checkReset") return json({ name: u.name, username: u.username });
    if (String(b.password || "").length < 8) return json({ error: "passwort_kurz" }, 400);
    u.pw = hashPw(b.password); u.mustChange = false; u.ver = (u.ver || 0) + 1;
    delete u.resetHash; delete u.resetExp; u.resetRequestAt = ""; u.updatedAt = new Date().toISOString();
    await saveUsers(list);
    return json({ token: makeToken({ uid: u.id, role: u.role, ver: u.ver }, 24 * 180), me: { id: u.id, name: u.name, role: u.role } });
  }

  const me = await session(b.token);
  if (!me) return json({ error: "login" }, 401);
  if (ADMIN_ONLY.has(b.action) && me.role !== "admin") return json({ error: "keine_berechtigung" }, 403);
  if (me.role === "lesen" && !READ_OK.has(b.action)) return json({ error: "nur_ansehen" }, 403);
  if (BOARD_ONLY.has(b.action) && !me.board) return json({ error: "nur_board" }, 403);
  if (me.role === "lesen" && b.action === "saveTask") {
    const t = b.task || {};
    const old = t.id ? await (await store("team")).get("task/" + clean(t.id, 40), { type: "json" }) : null;
    if (!old || !(old.assignee === me.id || old.assignee === "alle")) return json({ error: "nur_ansehen" }, 403);
    b.task = { ...old, status: t.status }; // nur den Status der eigenen Aufgabe ändern
  }

  switch (b.action) {
    case "me":
      return json(me);

    case "content":
      return json(await loadContent());

    case "saveContent": {
      const c = b.content || {}, v = c.vision || {};
      const content = {
        vision: { was: clean(v.was, 1500), geschichte: clean(v.geschichte, 1500), satz: clean(v.satz, 600), reflexion: clean(v.reflexion, 1500) },
        leads: (Array.isArray(c.leads) ? c.leads : []).slice(0, 12).map((l) => ({ name: clean(l.name, 60), titel: clean(l.titel, 120), aufgaben: clean(l.aufgaben, 1200), color: clean(l.color, 20) })).filter((l) => l.name),
        gemeinsam: clean(c.gemeinsam, 1500),
      };
      await (await store("team")).setJSON("content", content);
      return json({ ok: true, content });
    }

    /* ── Team-Konten ── */
    case "team": {
      const users = (await loadUsers()).filter((u) => u.active).map(publicUser);
      return json({ users, areas: TASK_AREAS, calTypes: CAL_TYPES, templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, v]) => [k, v.name])) });
    }

    case "users":
      return json({ users: (await loadUsers()).map((u) => ({ ...publicUser(u), email: u.email || "", pending: !!u.pending, note: u.note || "", mustChange: !!u.mustChange, createdAt: u.createdAt, resetRequestAt: u.resetRequestAt || "", invitedAt: u.invitedAt || "" })) });

    case "approveUser": {
      const list = await loadUsers();
      const u = list.find((x) => x.id === b.id && x.pending);
      if (!u) return json({ error: "nicht_gefunden" }, 404);
      u.pending = false; u.active = true; u.role = oneOf(b.role, ROLES, "team"); if (b.board !== undefined) u.board = !!b.board; u.bereich = clean(b.bereich, 300) || u.bereich || "";
      u.ver = (u.ver || 0) + 1; u.approvedBy = me.name; u.updatedAt = new Date().toISOString();
      await saveUsers(list);
      await notify([u.id], { title: "✅ Willkommen im Team von Newness of Life!", body: "Dein Konto ist freigeschaltet. Du kannst dich jetzt anmelden.", url: ADMIN_URL, tag: "welcome" });
      let mailed = false;
      if (u.email) try {
        const rl = { admin: "Admin", team: "Bearbeiten", lesen: "Nur ansehen" }[u.role];
        const m = simpleMail({ kicker: "Du bist freigeschaltet", title: `Willkommen im Team, ${u.name.split(" ")[0]}!`, paragraphs: ["Dein Konto im Team-Bereich von Newness of Life ist jetzt freigegeben.", `Melde dich mit <b>${u.email}</b> und deinem Passwort an. Deine Rechte: <b>${rl}</b>${u.bereich ? ` · Dein Bereich: <b>${u.bereich.replace(/[<>&]/g, "")}</b>` : ""}.`, "Tipp fürs Handy: Seite öffnen und „Zum Home-Bildschirm“ wählen, dann hast du den Team-Bereich wie eine App."], button: "Jetzt anmelden", buttonUrl: SITE + ADMIN_URL, footer: "Du bekommst diese E-Mail, weil deine Registrierung freigegeben wurde." });
        mailed = await sendMail({ to: u.email, name: u.name, subject: "Du bist im Team von Newness of Life freigeschaltet", html: m.html, text: m.text, tag: "freigabe" });
      } catch (err) { console.error("approve-mail", err); }
      return json({ ok: true, mailed, user: publicUser(u) });
    }

    case "rejectUser": {
      const list = await loadUsers();
      await saveUsers(list.filter((x) => !(x.id === b.id && x.pending)));
      return json({ ok: true });
    }

    case "inviteUser": {
      // Konto mit E-Mail anlegen (oder vorhandenes nehmen) und Willkommens-Mail mit „Passwort festlegen“-Link schicken
      if (!mailConfigured()) return json({ error: "mail_nicht_eingerichtet" }, 400);
      const list = await loadUsers();
      const email = clean(b.email, 200).toLowerCase();
      if (!isEmail(email)) return json({ error: "email" }, 400);
      let u = list.find((x) => x.email === email);
      if (!u) {
        if (!clean(b.name)) return json({ error: "name" }, 400);
        let base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 30) || "person", username = base, i = 2;
        while (list.some((x) => x.username === username)) username = base + i++;
        u = { id: "u-" + rid(5), name: clean(b.name, 60), username, email, bereich: clean(b.bereich, 300), color: "", phone: normPhone(b.phone),
          role: oneOf(b.role, ROLES, "team"), board: !!b.board, active: true, pending: false, pw: hashPw(rid(24)), mustChange: false,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        list.push(u);
      }
      const tok = rid(24);
      u.resetHash = sha(tok); u.resetExp = new Date(Date.now() + 7 * 24 * 3600_000).toISOString(); u.resetRequestAt = ""; u.invitedAt = new Date().toISOString();
      await saveUsers(list);
      const m = welcomeMail({ name: u.name, email: u.email, link: `${SITE}/admin/#reset=${tok}`, roleLabel: { admin: "Admin", team: "Bearbeiten", lesen: "Nur ansehen" }[u.role] || u.role, bereich: u.bereich });
      const ok = await sendMail({ to: u.email, name: u.name, subject: m.subject, html: m.html, text: m.text, tag: "einladung" });
      return json({ ok, user: publicUser(u) });
    }

    case "makeResetLink": {
      const list = await loadUsers();
      const u = list.find((x) => x.id === b.id);
      if (!u) return json({ error: "nicht_gefunden" }, 404);
      const tok = rid(24);
      u.resetHash = sha(tok); u.resetExp = new Date(Date.now() + 48 * 3600_000).toISOString(); u.resetRequestAt = "";
      await saveUsers(list);
      return json({ reset: tok, name: u.name, phone: u.phone || "", expires: u.resetExp });
    }

    case "saveUser": {
      const x = b.user || {};
      const list = await loadUsers();
      const old = list.find((u) => u.id === x.id);
      const username = clean(x.username, 40).toLowerCase();
      if (!clean(x.name) || !/^[a-z0-9._-]{2,40}$/.test(username)) return json({ error: "name" }, 400);
      if (list.some((u) => u.username === username && u.id !== old?.id)) return json({ error: "vergeben" }, 409);
      const email = clean(x.email, 200).toLowerCase();
      if (email && !isEmail(email)) return json({ error: "email" }, 400);
      if (email && list.some((u) => u.email === email && u.id !== old?.id)) return json({ error: "email_vergeben" }, 409);
      const pw = String(x.password || "");
      if (!old && pw.length < 8) return json({ error: "passwort_kurz" }, 400);
      if (pw && pw.length < 8) return json({ error: "passwort_kurz" }, 400);
      const u = {
        ...(old || {}),
        id: old?.id || "u-" + rid(5),
        name: clean(x.name, 60), username, email, bereich: clean(x.bereich, 300), color: clean(x.color, 20), phone: normPhone(x.phone),
        role: oneOf(x.role, ROLES, "team"), board: x.board === undefined ? !!old?.board : !!x.board, active: x.active !== false, pending: old?.pending && x.active === false ? true : false,
        createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      if (pw) { u.pw = hashPw(pw); u.mustChange = true; u.resetRequestAt = ""; delete u.resetHash; delete u.resetExp; }
      // Gesperrt, Rolle geändert oder neues Passwort → alte Anmeldungen ungültig
      if (old && (pw || old.role !== u.role || old.active !== u.active)) u.ver = (old.ver || 0) + 1;
      await saveUsers(old ? list.map((y) => (y.id === u.id ? u : y)) : [...list, u]);
      return json({ ok: true, user: publicUser(u) });
    }

    case "deleteUser": {
      const list = await loadUsers();
      await saveUsers(list.filter((u) => u.id !== b.id));
      return json({ ok: true });
    }

    case "changePassword": {
      if (me.root) return json({ error: "root" }, 400);
      const list = await loadUsers();
      const u = list.find((x) => x.id === me.id);
      if (!u || !verifyPw(b.old, u.pw)) { await sleep(600); return json({ error: "altes_passwort" }, 400); }
      if (String(b.password || "").length < 8) return json({ error: "passwort_kurz" }, 400);
      u.pw = hashPw(b.password); u.mustChange = false; u.ver = (u.ver || 0) + 1; u.updatedAt = new Date().toISOString();
      await saveUsers(list);
      return json({ ok: true, token: makeToken({ uid: u.id, role: u.role, ver: u.ver }, 24 * 180) });
    }

    case "saveMyPhone": {
      if (me.root) return json({ error: "root" }, 400);
      const list = await loadUsers();
      const u = list.find((x) => x.id === me.id);
      if (!u) return json({ error: "nicht_gefunden" }, 404);
      u.phone = normPhone(b.phone); u.updatedAt = new Date().toISOString();
      await saveUsers(list);
      return json({ ok: true, phone: u.phone });
    }

    /* ── Push ── */
    case "pushInfo":
      return json({ publicKey: (await vapidKeys()).publicKey, devices: await pushCount(me.id) });
    case "pushSubscribe":
      if (!(await savePushSub(me.id, b.sub, req.headers.get("user-agent")))) return json({ error: "sub" }, 400);
      return json({ ok: true, devices: await pushCount(me.id) });
    case "pushUnsubscribe":
      await removePushSub(me.id, b.endpoint);
      return json({ ok: true, devices: await pushCount(me.id) });
    case "pushTest": {
      const n = await sendPush([me.id], { title: "Newness of Life", body: "Benachrichtigungen funktionieren. 🙌", url: ADMIN_URL, tag: "test" });
      return json({ ok: n > 0, sent: n });
    }

    /* ── Aufgaben ── */
    case "tasks":
      return json({ tasks: await loadTeamItems("task/") });

    case "saveTask": {
      const t = b.task || {};
      if (!clean(t.title)) return json({ error: "pflichtfelder" }, 400);
      const st = await store("team");
      const old = t.id ? await st.get("task/" + clean(t.id, 40), { type: "json" }) : null;
      const now = new Date().toISOString();
      const status = oneOf(t.status, TASK_STATUS, "offen");
      const task = {
        ...(old || {}),
        id: old?.id || "t-" + Date.now().toString(36) + rid(2),
        title: clean(t.title, 140), note: clean(t.note, 3000),
        assignee: clean(t.assignee, 40) || "alle", area: oneOf(t.area, TASK_AREAS, "Sonstiges"),
        due: isDate(t.due) ? t.due : "", prio: t.prio === "hoch" ? "hoch" : "normal", status,
        remind: oneOf(String(t.remind ?? "1"), TASK_REMIND, "1"), project: clean(t.project, 40),
        comments: old?.comments || [],
        createdBy: old?.createdBy || me.name, createdAt: old?.createdAt || now, updatedAt: now, updatedBy: me.name,
        doneAt: status === "erledigt" ? (old?.doneAt || now) : "",
      };
      await st.setJSON("task/" + task.id, task);
      // Neue Zuständigkeit → Person sofort benachrichtigen
      if (!old || old.assignee !== task.assignee) {
        const to = await recipients(task.assignee, me.id);
        await notify(to, { title: "Neue Aufgabe für " + (task.assignee === "alle" ? "alle" : "dich"), body: task.title + (task.due ? " · bis " + task.due.split("-").reverse().join(".") : "") + " (von " + me.name + ")", url: ADMIN_URL + "#task=" + task.id, tag: "task-" + task.id });
      } else if (old.status !== "erledigt" && task.status === "erledigt" && old.createdBy !== me.name) {
        const creator = (await loadUsers()).find((u) => u.name === old.createdBy);
        if (creator) await notify([creator.id], { title: "Erledigt ✓", body: me.name + ": " + task.title, url: ADMIN_URL + "#task=" + task.id, tag: "task-" + task.id });
      }
      return json({ ok: true, task });
    }

    case "commentTask": {
      const st = await store("team");
      const task = await st.get("task/" + clean(b.id, 40), { type: "json" });
      if (!task) return json({ error: "nicht_gefunden" }, 404);
      const text = clean(b.text, 1500);
      if (!text) return json({ error: "leer" }, 400);
      task.comments = [...(task.comments || []), { by: me.name, text, at: new Date().toISOString() }].slice(-200);
      task.updatedAt = new Date().toISOString();
      await st.setJSON("task/" + task.id, task);
      // Zuständige + Ersteller + alle, die schon kommentiert haben, informieren
      const users = await loadUsers();
      const involved = new Set(await recipients(task.assignee, me.id));
      [task.createdBy, ...task.comments.map((c) => c.by)].forEach((n) => { const u = users.find((x) => x.name === n); if (u && u.id !== me.id) involved.add(u.id); });
      await notify([...involved], { title: "💬 " + me.name + " zu „" + task.title.slice(0, 50) + "“", body: text.slice(0, 140), url: ADMIN_URL + "#task=" + task.id, tag: "task-" + task.id });
      return json({ ok: true, task });
    }

    case "deleteTask":
      await (await store("team")).delete("task/" + clean(b.id, 40));
      return json({ ok: true });

    /* ── Team-Kalender ── */
    case "calendar": {
      const entries = await loadTeamItems("cal/");
      const events = (await loadEvents()).map((e) => ({ id: e.id, title: e.title, date: e.date, time: e.time, endTime: e.endTime, place: e.place, published: e.published }));
      let external = { cals: [], items: [] };
      try { external = await loadExternal(); } catch (e) { console.error("ext", e?.message); }
      return json({ entries, events, external: external.items, extCals: external.cals, icalKey: await icalKey() });
    }

    case "saveCal": {
      const c = b.entry || {};
      if (!clean(c.title) || !isDate(c.date)) return json({ error: "pflichtfelder" }, 400);
      const st = await store("team");
      const old = c.id ? await st.get("cal/" + clean(c.id, 40), { type: "json" }) : null;
      const allDay = !!c.allDay || !isTime(c.time);
      const entry = {
        ...(old || {}),
        id: old?.id || "c-" + Date.now().toString(36) + rid(2),
        title: clean(c.title, 120), type: oneOf(c.type, CAL_TYPES, "Treffen"),
        date: c.date, endDate: isDate(c.endDate) && c.endDate > c.date ? c.endDate : "",
        allDay, time: allDay ? "" : c.time, endTime: !allDay && isTime(c.endTime) ? c.endTime : "",
        place: clean(c.place, 140), who: clean(c.who, 40) || "alle", note: clean(c.note, 2000), host: clean(c.host, 120), link: (clean(c.link, 400).match(/^https?:\/\/\S+$/) || [""])[0],
        remind: oneOf(String(c.remind ?? "1d"), CAL_REMIND, "1d"), project: clean(c.project, 40),
        // Planung des Abends
        thema: clean(c.thema, 200), team: clean(c.team, 1500), marketing: clean(c.marketing, 1500), ziel: clean(c.ziel, 1500),
        reflexion: old?.reflexion || null,
        createdBy: old?.createdBy || me.name, createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      await st.setJSON("cal/" + entry.id, entry);
      if (!old && b.announce !== false) {
        const d = entry.date.split("-").reverse().join(".");
        await notify(await recipients(entry.who, me.id), { title: "📅 Neuer Termin: " + entry.title, body: d + (entry.time ? ", " + entry.time + " Uhr" : "") + (entry.place ? " · " + entry.place : "") + " (eingetragen von " + me.name + ")", url: ADMIN_URL + "#cal=" + entry.id, tag: "cal-" + entry.id });
      }
      return json({ ok: true, entry });
    }

    case "saveReflexion": {
      const st = await store("team");
      const entry = await st.get("cal/" + clean(b.id, 40), { type: "json" });
      if (!entry) return json({ error: "nicht_gefunden" }, 404);
      const r = b.reflexion || {};
      entry.reflexion = { gott: clean(r.gott, 2000), gut: clean(r.gut, 2000), besser: clean(r.besser, 2000), dank: clean(r.dank, 2000),
        teilnehmer: Math.max(0, Math.min(5000, parseInt(r.teilnehmer, 10) || 0)), notizen: clean(r.notizen, 3000), by: me.name, at: new Date().toISOString() };
      await st.setJSON("cal/" + entry.id, entry);
      return json({ ok: true, entry });
    }

    case "deleteCal":
      await (await store("team")).delete("cal/" + clean(b.id, 40));
      return json({ ok: true });

    case "deleteCalMany": {
      const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 500).map((x) => clean(x, 40)).filter(Boolean);
      const st = await store("team");
      for (let i = 0; i < ids.length; i += 20) await Promise.all(ids.slice(i, i + 20).map((id) => st.delete("cal/" + id)));
      return json({ ok: true, deleted: ids.length });
    }

    /* ── Planung: Projekte & Mindmap ── */
    case "projects":
      return json({ projects: await loadTeamItems("proj/") });

    case "saveProject": {
      const x = b.project || {};
      if (!clean(x.title)) return json({ error: "pflichtfelder" }, 400);
      const st = await store("team");
      const old = x.id ? await st.get("proj/" + clean(x.id, 40), { type: "json" }) : null;
      const now = new Date().toISOString();
      const p = {
        ...(old || {}),
        id: old?.id || "p-" + Date.now().toString(36) + rid(2),
        title: clean(x.title, 120), goal: clean(x.goal, 1500), date: isDate(x.date) ? x.date : "", owner: clean(x.owner, 40) || "alle",
        status: oneOf(x.status, ["aktiv", "pausiert", "abgeschlossen"], "aktiv"), color: clean(x.color, 20),
        nodes: old?.nodes || [{ id: "root", parent: null, text: clean(x.title, 120), x: 0, y: 0 }],
        createdBy: old?.createdBy || me.name, createdAt: old?.createdAt || now, updatedAt: now,
      };
      if (old) p.nodes = p.nodes.map((n) => (n.id === "root" ? { ...n, text: p.title } : n));
      let created = [];
      // Vorlage: Aufgaben + Mindmap-Äste automatisch anlegen
      const tpl = !old && TEMPLATES[x.template];
      if (tpl && p.date) {
        const users = (await loadUsers()).filter((u) => u.active);
        const ownerOf = (area) => users.find((u) => u.username === AREA_OWNER[area])?.id || "alle";
        const areas = [...new Set(tpl.steps.map((s) => s[2]))];
        const R = 260;
        areas.forEach((a, i) => { const ang = (i / areas.length) * Math.PI * 2 - Math.PI / 2;
          p.nodes.push({ id: "a" + i, parent: "root", text: a, x: Math.round(Math.cos(ang) * R * 1.35), y: Math.round(Math.sin(ang) * R) }); });
        for (const [off, title, area] of tpl.steps) {
          const d = new Date(p.date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + off);
          const task = { id: "t-" + Date.now().toString(36) + rid(3), title, note: "", assignee: ownerOf(area), area, due: d.toISOString().slice(0, 10),
            prio: "normal", status: "offen", remind: "1", project: p.id, comments: [], createdBy: me.name, createdAt: now, updatedAt: now, updatedBy: me.name, doneAt: "" };
          await st.setJSON("task/" + task.id, task); created.push(task);
          const ai = areas.indexOf(area), an = p.nodes.find((n) => n.id === "a" + ai);
          const kids = p.nodes.filter((n) => n.parent === an.id).length;
          p.nodes.push({ id: "n" + rid(3), parent: an.id, text: title, taskId: task.id, x: an.x + (an.x >= 0 ? 230 : -230), y: an.y + kids * 46 - 60 });
        }
        const entry = { id: "c-" + Date.now().toString(36) + rid(2), title: p.title, type: "Event", date: p.date, endDate: "", allDay: true, time: "", endTime: "", place: "", who: "alle", note: "Projekt: " + p.title, remind: "1d", project: p.id, createdBy: me.name, createdAt: now, updatedAt: now };
        await st.setJSON("cal/" + entry.id, entry); created.push(entry);
        p.needsLayout = true;
      }
      await st.setJSON("proj/" + p.id, p);
      if (!old) await notify(await recipients("alle", me.id), { title: "🗺️ Neues Projekt: " + p.title, body: (p.date ? "Ziel: " + p.date.split("-").reverse().join(".") + " · " : "") + (tpl ? created.length - 1 + " Aufgaben verteilt" : "von " + me.name), url: ADMIN_URL + "#proj=" + p.id, tag: "proj-" + p.id });
      return json({ ok: true, project: p, created: created.length });
    }

    case "saveMindmap": {
      const st = await store("team");
      const p = await st.get("proj/" + clean(b.id, 40), { type: "json" });
      if (!p) return json({ error: "nicht_gefunden" }, 404);
      const nodes = (Array.isArray(b.nodes) ? b.nodes : []).slice(0, 400).map((n) => ({
        id: clean(n.id, 30), parent: n.parent == null ? null : clean(n.parent, 30), text: clean(n.text, 160),
        x: Math.round(Number(n.x) || 0), y: Math.round(Number(n.y) || 0), color: clean(n.color, 20), taskId: clean(n.taskId, 40), note: clean(n.note, 600),
      })).filter((n) => n.id);
      if (!nodes.some((n) => n.id === "root")) return json({ error: "root" }, 400);
      p.nodes = nodes; p.needsLayout = false; p.updatedAt = new Date().toISOString();
      await st.setJSON("proj/" + p.id, p);
      return json({ ok: true, updatedAt: p.updatedAt });
    }

    case "deleteProject": {
      const st = await store("team");
      const id = clean(b.id, 40);
      if (b.withTasks) for (const t of await loadTeamItems("task/")) if (t.project === id) await st.delete("task/" + t.id);
      await st.delete("proj/" + id);
      return json({ ok: true });
    }

    /* ── Ziele (messbar, mit Fortschritt) ── */
    case "goals": {
      const goals = (await loadTeamItems("goal/")).map((g) => g.year ? g : { ...g, year: Number((g.due || g.start || g.createdAt || "").slice(0, 4)) || new Date().getFullYear() });
      return json({ goals });
    }

    case "carryGoal": {
      const st = await store("team");
      const g = await st.get("goal/" + clean(b.id, 40), { type: "json" });
      if (!g) return json({ error: "nicht_gefunden" }, 404);
      if (g.carriedTo) return json({ error: "schon_uebernommen" }, 409);
      const fromYear = g.year || Number((g.due || g.createdAt || "").slice(0, 4)) || new Date().getFullYear();
      const y = Math.max(fromYear + 1, Math.min(2100, parseInt(b.year, 10) || fromYear + 1));
      const now = new Date().toISOString();
      const pct = g.kind === "zahl" ? (g.target !== g.startValue ? Math.round(Math.max(0, Math.min(1, (g.current - g.startValue) / (g.target - g.startValue))) * 100) : 0)
        : g.kind === "schritte" ? Math.round(((g.steps || []).filter((s) => s.done).length / Math.max(1, (g.steps || []).length)) * 100)
        : (() => { const v = Object.values(g.ratings || {}); return v.length ? Math.round(v.reduce((a, x) => a + x.p, 0) / v.length) : 0; })();
      const n = {
        ...g, id: "g-" + Date.now().toString(36) + rid(2), year: y, start: y + "-01-01", due: g.due ? y + g.due.slice(4) : y + "-12-31",
        status: "aktiv", carriedFrom: g.id, carriedTo: "", ratings: {}, createdBy: me.name, createdAt: now, updatedAt: now, updatedBy: me.name,
        log: [{ at: now, by: me.name, text: `Aus ${fromYear} übernommen (Stand dort: ${pct} %)` }],
      };
      if (g.kind === "einschaetzung" && Object.keys(g.ratings || {}).length) n.why = (g.why ? g.why + "\n" : "") + `Einschätzung Ende ${fromYear}: ${pct} %`;
      g.status = "uebernommen"; g.carriedTo = n.id; g.updatedAt = now; g.updatedBy = me.name;
      g.log = [...(g.log || []), { at: now, by: me.name, text: `Ins Jahr ${y} übernommen` }].slice(-60);
      await st.setJSON("goal/" + n.id, n); await st.setJSON("goal/" + g.id, g);
      return json({ ok: true, goal: g, next: n });
    }

    case "saveGoal": {
      const x = b.goal || {};
      if (!clean(x.title)) return json({ error: "pflichtfelder" }, 400);
      const st = await store("team");
      const old = x.id ? await st.get("goal/" + clean(x.id, 40), { type: "json" }) : null;
      const now = new Date().toISOString();
      const num = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
      const kind = oneOf(x.kind, ["zahl", "schritte", "einschaetzung"], "zahl");
      const steps = (Array.isArray(x.steps) ? x.steps : []).slice(0, 40).map((s) => ({ id: clean(s.id, 20) || "s" + rid(3), text: clean(s.text, 160), done: !!s.done, doneAt: s.done ? clean(s.doneAt, 30) || now : "" })).filter((s) => s.text);
      const g = {
        ...(old || {}),
        id: old?.id || "g-" + Date.now().toString(36) + rid(2),
        title: clean(x.title, 140), why: clean(x.why, 1500), area: clean(x.area, 60), owner: clean(x.owner, 40) || "alle",
        due: isDate(x.due) ? x.due : "", start: isDate(x.start) ? x.start : (old?.start || now.slice(0, 10)),
        kind, unit: clean(x.unit, 30), startValue: num(x.startValue), target: num(x.target),
        current: old && old.kind === kind && kind === "zahl" && x.current === undefined ? old.current : num(x.current ?? x.startValue),
        steps, status: oneOf(x.status, ["aktiv", "erreicht", "pausiert", "archiviert", "uebernommen"], "aktiv"),
        year: (() => { const y = parseInt(x.year, 10); if (y >= 2020 && y <= 2100) return y; if (isDate(x.due)) return Number(x.due.slice(0, 4)); return old?.year || new Date().getFullYear(); })(),
        ratings: old?.ratings || {}, log: old?.log || [],
        createdBy: old?.createdBy || me.name, createdAt: old?.createdAt || now, updatedAt: now, updatedBy: me.name,
      };
      if (kind === "zahl" && g.target === g.startValue) return json({ error: "ziel_gleich_start" }, 400);
      if (kind === "schritte" && !steps.length) return json({ error: "schritte_fehlen" }, 400);
      if (!old) g.log = [{ at: now, by: me.name, text: "Ziel angelegt" }];
      await st.setJSON("goal/" + g.id, g);
      if (!old) await notify(await recipients("alle", me.id), { title: "🎯 Neues Ziel: " + g.title, body: "von " + me.name, url: ADMIN_URL + "#ziele", tag: "goal-" + g.id });
      return json({ ok: true, goal: g });
    }

    case "goalProgress": {
      const st = await store("team");
      const g = await st.get("goal/" + clean(b.id, 40), { type: "json" });
      if (!g) return json({ error: "nicht_gefunden" }, 404);
      const now = new Date().toISOString();
      if (g.kind === "zahl") {
        const n = Number(String(b.value ?? "").replace(",", "."));
        if (!Number.isFinite(n)) return json({ error: "zahl" }, 400);
        const prev = g.current; g.current = Math.round(n * 100) / 100;
        g.log = [...(g.log || []), { at: now, by: me.name, value: g.current, prev, text: clean(b.note, 300) }].slice(-60);
      } else if (g.kind === "schritte") {
        const s = (g.steps || []).find((x) => x.id === clean(b.step, 20));
        if (!s) return json({ error: "nicht_gefunden" }, 404);
        s.done = !!b.done; s.doneAt = s.done ? now : "";
        g.log = [...(g.log || []), { at: now, by: me.name, text: (s.done ? "✓ " : "↺ ") + s.text }].slice(-60);
      } else return json({ error: "falsche_art" }, 400);
      g.updatedAt = now; g.updatedBy = me.name;
      await st.setJSON("goal/" + g.id, g);
      return json({ ok: true, goal: g });
    }

    case "rateGoal": {
      const st = await store("team");
      const g = await st.get("goal/" + clean(b.id, 40), { type: "json" });
      if (!g) return json({ error: "nicht_gefunden" }, 404);
      const p = Math.max(0, Math.min(100, Math.round(Number(b.percent) || 0)));
      const now = new Date().toISOString();
      g.ratings = { ...(g.ratings || {}), [me.id]: { p, name: me.name, at: now, note: clean(b.note, 300) } };
      g.log = [...(g.log || []), { at: now, by: me.name, text: "Einschätzung: " + p + " %" + (b.note ? " – " + clean(b.note, 200) : "") }].slice(-60);
      g.updatedAt = now;
      await st.setJSON("goal/" + g.id, g);
      return json({ ok: true, goal: g });
    }

    case "deleteGoal": {
      await (await store("team")).delete("goal/" + clean(b.id, 40));
      return json({ ok: true });
    }

    /* ── Meetings & Protokolle (nur Board) ── */
    case "meetings": {
      const st = await store("team");
      const slot = (await st.get("meetSlot", { type: "json" })) || { weekday: 2, time: "19:00", place: "", title: "Board-Meeting" };
      return json({ meetings: await loadTeamItems("meet/"), slot });
    }

    case "saveMeetSlot": {
      if (me.role !== "admin") return json({ error: "keine_berechtigung" }, 403);
      const x = b.slot || {};
      const slot = { weekday: Math.max(0, Math.min(6, parseInt(x.weekday, 10) || 0)), time: /^\d{2}:\d{2}$/.test(x.time) ? x.time : "19:00", place: clean(x.place, 160), title: clean(x.title, 80) || "Board-Meeting" };
      await (await store("team")).setJSON("meetSlot", slot);
      return json({ ok: true, slot });
    }

    case "saveMeeting": {
      if (me.role === "lesen") return json({ error: "nur_ansehen" }, 403);
      const x = b.meeting || {};
      if (!isDate(x.date)) return json({ error: "datum" }, 400);
      const st = await store("team");
      const old = x.id ? await st.get("meet/" + clean(x.id, 40), { type: "json" }) : null;
      const now = new Date().toISOString();
      const removed = new Set((Array.isArray(b.removedAgenda) ? b.removedAgenda : []).map((v) => clean(v, 30)));
      const item = (a) => ({ id: clean(a.id, 30) || "a" + rid(4), text: clean(a.text, 300), by: clean(a.by, 60), notes: clean(a.notes, 4000), done: !!a.done });
      let agenda = (Array.isArray(x.agenda) ? x.agenda : []).slice(0, 60).map(item).filter((a) => a.text || a.notes);
      // Punkte, die andere inzwischen ergänzt haben, nicht überschreiben
      for (const a of old?.agenda || []) if (!agenda.some((z) => z.id === a.id) && !removed.has(a.id)) agenda.push(a);
      const m = {
        ...(old || {}),
        id: old?.id || "m-" + Date.now().toString(36) + rid(2),
        title: clean(x.title, 120) || "Board-Meeting", date: x.date, time: /^\d{2}:\d{2}$/.test(x.time) ? x.time : "", place: clean(x.place, 200),
        status: oneOf(x.status, ["geplant", "abgeschlossen", "abgesagt"], "geplant"),
        agenda, notes: clean(x.notes, 20000),
        decisions: (Array.isArray(x.decisions) ? x.decisions : []).slice(0, 60).map((d) => ({ id: clean(d.id, 30) || "d" + rid(4), text: clean(d.text, 500) })).filter((d) => d.text),
        actions: (Array.isArray(x.actions) ? x.actions : []).slice(0, 60).map((a) => ({ id: clean(a.id, 30) || "x" + rid(4), text: clean(a.text, 300), who: clean(a.who, 40) || "alle", due: isDate(a.due) ? a.due : "", taskId: clean(a.taskId, 40) })).filter((a) => a.text),
        attendees: (Array.isArray(x.attendees) ? x.attendees : []).slice(0, 60).map((v) => clean(v, 40)).filter(Boolean),
        guests: clean(x.guests, 300), goals: (Array.isArray(x.goals) ? x.goals : []).slice(0, 30).map((v) => clean(v, 40)).filter(Boolean),
        createdBy: old?.createdBy || me.name, createdAt: old?.createdAt || now, updatedAt: now, updatedBy: me.name,
      };
      // Termin im Team-Kalender anlegen bzw. mitziehen
      const calId = old?.calId || "c-" + Date.now().toString(36) + rid(2);
      const prevCal = old?.calId ? await st.get("cal/" + calId, { type: "json" }) : null;
      if (m.status === "abgesagt") { if (prevCal) await st.delete("cal/" + calId); m.calId = ""; }
      else {
        await st.setJSON("cal/" + calId, { ...(prevCal || {}), id: calId, title: m.title, type: "Treffen", date: m.date, endDate: "", allDay: !m.time, time: m.time, endTime: "", place: m.place, who: "alle",
          note: "Tagesordnung & Protokoll: " + SITE + ADMIN_URL + "#meeting=" + m.id, remind: prevCal?.remind ?? "1d", meeting: m.id,
          createdBy: prevCal?.createdBy || me.name, createdAt: prevCal?.createdAt || now, updatedAt: now });
        m.calId = calId;
      }
      await st.setJSON("meet/" + m.id, m);
      return json({ ok: true, meeting: m });
    }

    case "addAgenda": {
      const st = await store("team");
      const m = await st.get("meet/" + clean(b.id, 40), { type: "json" });
      if (!m) return json({ error: "nicht_gefunden" }, 404);
      const text = clean(b.text, 300);
      if (!text) return json({ error: "text" }, 400);
      m.agenda = [...(m.agenda || []), { id: "a" + rid(4), text, by: me.name, notes: "", done: false }].slice(0, 60);
      m.updatedAt = new Date().toISOString(); m.updatedBy = me.name;
      await st.setJSON("meet/" + m.id, m);
      return json({ ok: true, meeting: m });
    }

    case "deleteMeeting": {
      if (me.role === "lesen") return json({ error: "nur_ansehen" }, 403);
      const st = await store("team");
      const m = await st.get("meet/" + clean(b.id, 40), { type: "json" });
      if (m?.calId) await st.delete("cal/" + m.calId);
      await st.delete("meet/" + clean(b.id, 40));
      return json({ ok: true });
    }

    case "meetingTasks": {
      if (me.role === "lesen") return json({ error: "nur_ansehen" }, 403);
      const st = await store("team");
      const m = await st.get("meet/" + clean(b.id, 40), { type: "json" });
      if (!m) return json({ error: "nicht_gefunden" }, 404);
      const now = new Date().toISOString(); const created = [];
      for (const a of m.actions || []) {
        if (a.taskId) continue;
        const task = { id: "t-" + Date.now().toString(36) + rid(3), title: a.text, note: `Aus dem Meeting „${m.title}“ vom ${m.date.split("-").reverse().join(".")}`, assignee: a.who || "alle", area: "Organisation",
          due: a.due || "", prio: "normal", status: "offen", remind: a.due ? "1" : "", project: "", meeting: m.id, comments: [], createdBy: me.name, createdAt: now, updatedAt: now, updatedBy: me.name, doneAt: "" };
        await st.setJSON("task/" + task.id, task); a.taskId = task.id; created.push(task);
        if (task.assignee !== me.id) await notify(await recipients(task.assignee, me.id), { title: "📝 Neue Aufgabe aus dem Meeting", body: task.title, url: ADMIN_URL + "#task=" + task.id, tag: "task-" + task.id });
      }
      m.updatedAt = now; await st.setJSON("meet/" + m.id, m);
      return json({ ok: true, meeting: m, tasks: created });
    }

    case "notifyMeeting": {
      const st = await store("team");
      const m = await st.get("meet/" + clean(b.id, 40), { type: "json" });
      if (!m) return json({ error: "nicht_gefunden" }, 404);
      const kind = b.kind === "protokoll" ? "protokoll" : "agenda";
      const board = (await loadUsers()).filter((u) => u.active && !u.pending && (u.role === "admin" || u.board));
      const link = SITE + ADMIN_URL + "#meeting=" + m.id;
      const when = m.date.split("-").reverse().join(".") + (m.time ? ", " + m.time + " Uhr" : "") + (m.place ? " · " + m.place : "");
      const esc = (t) => String(t).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
      const list = (arr) => arr.length ? "<ul style=\"margin:6px 0 0;padding-left:20px\">" + arr.map((t) => `<li style="margin:3px 0">${esc(t)}</li>`).join("") + "</ul>" : "";
      const paras = kind === "agenda"
        ? [`<b>${esc(m.title)}</b> · ${esc(when)}`, (m.agenda || []).length ? "Auf der Tagesordnung:" + list(m.agenda.map((a) => a.text)) : "Die Tagesordnung ist noch leer – ergänzt gerne vorab eure Punkte.", "Über den Knopf kannst du jederzeit eigene Punkte ergänzen."]
        : [`<b>${esc(m.title)}</b> vom ${esc(when)}`, (m.decisions || []).length ? "Beschlüsse:" + list(m.decisions.map((d) => d.text)) : "", (m.actions || []).length ? "Aufgaben:" + list(m.actions.map((a) => a.text + (a.who && a.who !== "alle" ? " – " + (board.find((u) => u.id === a.who)?.name || "") : "") + (a.due ? " (bis " + a.due.split("-").reverse().join(".") + ")" : ""))) : "", "Das vollständige Protokoll findest du über den Knopf."].filter(Boolean);
      let mailed = 0;
      if (mailConfigured()) for (const u of board) {
        if (!u.email) continue;
        try {
          const mm = simpleMail({ kicker: kind === "agenda" ? "Einladung · Board" : "Protokoll · Board", title: kind === "agenda" ? "Tagesordnung: " + m.title : "Protokoll: " + m.title, paragraphs: paras, button: kind === "agenda" ? "Tagesordnung öffnen" : "Protokoll öffnen", buttonUrl: link, footer: "Nur für Mitglieder des Boards von Newness of Life." });
          if (await sendMail({ to: u.email, name: u.name, subject: (kind === "agenda" ? "Tagesordnung: " : "Protokoll: ") + m.title + " – " + m.date.split("-").reverse().join("."), html: mm.html, text: mm.text, tag: "meeting" })) mailed++;
        } catch (err) { console.error("meet-mail", err); }
      }
      await notify(board.map((u) => u.id).filter((id) => id !== me.id), { title: kind === "agenda" ? "🗓️ " + m.title + ": Tagesordnung" : "📄 Protokoll: " + m.title, body: when, url: ADMIN_URL + "#meeting=" + m.id, tag: "meet-" + m.id });
      m.sent = { ...(m.sent || {}), [kind]: new Date().toISOString() };
      await st.setJSON("meet/" + m.id, m);
      return json({ ok: true, mailed, total: board.length, meeting: m });
    }

    case "saveExtCals": {
      if (me.role !== "admin") return json({ error: "keine_berechtigung" }, 403);
      const cals = (Array.isArray(b.cals) ? b.cals : []).slice(0, 10).map((c, i) => ({
        id: (clean(c.id, 40) || "cal-" + rid(3)).replace(/[^\w-]/g, ""), name: clean(c.name, 40) || "Kalender " + (i + 1), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "#6B4FA0",
        url: (() => { let u = clean(c.url, 500).replace(/^webcal:/i, "https:"); return /^https:\/\/\S+$/.test(u) ? u : ""; })(), active: c.active !== false,
      })).filter((c) => c.url);
      const st = await store("team");
      await st.setJSON("extCals", cals);
      for (const c of cals) await st.delete("extCache/" + c.id);
      return json({ ok: true, cals });
    }

    case "renewIcal":
      return json({ icalKey: await icalKey(true) });
    case "data":
      // Veranstaltungen pflegt ihr unter „Website bearbeiten“; hier gibt es keine Anmeldungen/Gebetsanliegen
      return json({ events: [], prayers: [], registrations: [], restricted: me.role === "lesen" });

    case "docs": {
      const dst = await store("docs");
      const files = await getMany(dst, await listKeys(dst, "meta/"));
      const sst = await store("settings");
      const links = (await sst.get("links", { type: "json" })) || DEFAULT_LINKS;
      const lastBackup = await sst.get("lastBackup", { type: "json" });
      return json({ files, links, cats: DOC_CATS, driveConfigured: driveConfigured(), lastBackup });
    }

    case "uploadDoc": {
      const m = String(b.data || "");
      if (!m) return json({ error: "keine_datei" }, 400);
      const bytes = Buffer.from(m, "base64");
      if (!bytes.length) return json({ error: "keine_datei" }, 400);
      if (bytes.length > MAX_FILE) return json({ error: "zu_gross" }, 413);
      const id = `${Date.now()}-${rid(4)}`;
      const meta = {
        id, name: safeName(b.name), mime: clean(b.mime, 100) || "application/octet-stream", size: bytes.length,
        cat: oneOf(b.cat, DOC_CATS, "Sonstiges"), note: clean(b.note, 300), createdAt: new Date().toISOString(), drive: { ok: false, error: "ausstehend" },
      };
      const dst = await store("docs");
      await dst.set("file/" + id, bytes);
      await dst.setJSON("meta/" + id, meta);
      const saved = await syncDoc(dst, meta);
      return json({ ok: true, file: saved });
    }

    case "retryDrive": {
      const dst = await store("docs");
      const meta = await dst.get("meta/" + String(b.id), { type: "json" });
      if (!meta) return json({ error: "nicht_gefunden" }, 404);
      return json({ ok: true, file: await syncDoc(dst, meta) });
    }

    case "getDoc": {
      const dst = await store("docs");
      const meta = await dst.get("meta/" + String(b.id), { type: "json" });
      const bytes = meta && await dst.get("file/" + meta.id, { type: "arrayBuffer" });
      if (!bytes) return json({ error: "nicht_gefunden" }, 404);
      return json({ name: meta.name, mime: meta.mime, data: Buffer.from(bytes).toString("base64") });
    }

    case "deleteDoc": {
      const dst = await store("docs");
      await dst.delete("file/" + String(b.id)); await dst.delete("meta/" + String(b.id));
      return json({ ok: true });
    }

    case "saveLinks": {
      const links = (Array.isArray(b.links) ? b.links : []).slice(0, 60).map((l) => ({
        id: clean(l.id, 20) || rid(3), title: clean(l.title, 80), desc: clean(l.desc, 160),
        cat: oneOf(l.cat, DOC_CATS, "Sonstiges"), url: /^https:\/\//.test(String(l.url)) ? clean(l.url, 500) : "",
      })).filter((l) => l.title && l.url);
      await (await store("settings")).setJSON("links", links);
      return json({ ok: true, links });
    }

    case "backup":
      return json(await buildBackup());

    case "backupToDrive": {
      const data = await buildBackup();
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      const r = await driveSend({ kind: "backup", folder: "Backups", name: `newnessoflife-team-backup-${stamp}.json`, mimeType: "application/json",
        base64: Buffer.from(JSON.stringify(data, null, 2)).toString("base64"), description: "Manuelle Sicherung aus dem Admin" });
      const info = { at: new Date().toISOString(), ok: r.ok, error: r.error || "", url: r.url || "", auto: false };
      await (await store("settings")).setJSON("lastBackup", info);
      return json(info, r.ok ? 200 : 502);
    }

    default:
      return json({ error: "action" }, 400);
  }
};
export const config = { path: "/api/team" };
