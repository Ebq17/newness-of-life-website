/* Website-Admin – Newness of Life
   Lädt alle Inhalte (data/*.json) über /.netlify/functions/admin-api,
   zeigt sie als Formulare und speichert Änderungen als Commit.  */
(function () {
  'use strict';

  var API = '/.netlify/functions/admin-api';
  var SESSION_KEY = 'nol-admin-session';

  // ------------------------------------------------------------------
  // Bereiche (linke Navigation)
  // ------------------------------------------------------------------
  var PAGES = [
    { id: 'start', title: 'Übersicht', icon: 'fa-gauge-high', url: '/', files: ['data/events.json'],
      hint: 'Das Wichtigste auf einen Blick.' },
    { id: 'home', title: 'Startseite', icon: 'fa-house', url: '/', files: ['data/homepage.json'],
      hint: 'Alles, was auf der Startseite steht.' },
    { id: 'gottesdienste', title: 'Gottesdienste', icon: 'fa-church', url: '/gottesdienste', files: ['data/pages/gottesdienste.json'],
      hint: 'Zeiten, Ablauf und weitere Treffen.' },
    { id: 'events', title: 'Veranstaltungen', icon: 'fa-calendar-days', url: '/veranstaltungen',
      files: ['data/events.json', 'data/pages/veranstaltungen.json'],
      hint: 'Termine anlegen, ändern oder löschen. Vergangene Termine verschwinden automatisch von der Website.' },
    { id: 'ueber-uns', title: 'Über uns', icon: 'fa-people-group', url: '/ueber-uns', files: ['data/pages/ueber-uns.json'],
      hint: 'Geschichte, Vision und Werte der Gemeinde.' },
    { id: 'spenden', title: 'Spenden', icon: 'fa-hand-holding-heart', url: '/spenden', files: ['data/pages/spenden.json'],
      hint: 'Bankverbindung, PayPal und Texte der Spendenseite.' },
    { id: 'global', title: 'Menü & Fußbereich', icon: 'fa-bars', url: '/', files: ['data/global.json'],
      hint: 'Logo, Menüpunkte, Hinweisbalken und der untere Bereich jeder Seite.' },
    { id: 'design', title: 'Design & Farben', icon: 'fa-palette', url: '/', files: ['data/settings.json'],
      hint: 'Farben, Hintergründe, Schrift und Ecken der ganzen Website. Oben siehst du sofort eine Vorschau.' },
    { id: 'settings', title: 'Kontakt & Social Media', icon: 'fa-address-card', url: '/#kontakt', files: ['data/settings.json'],
      hint: 'Adresse, E-Mail, Telefon und Social-Media-Links – erscheinen auf allen Seiten.' },
    { id: 'impressum', title: 'Impressum', icon: 'fa-scale-balanced', url: '/impressum', files: ['data/pages/impressum.json'] },
    { id: 'datenschutz', title: 'Datenschutz', icon: 'fa-shield-halved', url: '/datenschutz', files: ['data/pages/datenschutz.json'] }
  ];

  // ------------------------------------------------------------------
  // Beschriftungen
  // ------------------------------------------------------------------
  var SECTION_LABELS = {
    hero: 'Großer Bereich oben', service_info: 'Kasten „Unser Gottesdienst“', services_section: 'Abschnitt Gottesdienst',
    meetings: 'Regelmäßige Treffen', about_section: 'Abschnitt „Über uns“', events_section: 'Kommende Veranstaltungen',
    contact_section: 'Kontaktformular', seo: 'Google-Suche (Titel & Beschreibung)', intro: 'Einleitung',
    first_visit: 'Dein erster Besuch', main_service: 'Hauptgottesdienst', other_meetings: 'Weitere Treffen',
    cta: 'Einladung (dunkler Balken)', anfahrt: 'Anfahrt', story: 'Geschichte', vision: 'Vision & Mission',
    values: 'Werte', roots: 'Unsere Wurzeln (CLGI)', impact: 'Was deine Spende bewirkt', options: 'Überschrift Spendenwege',
    bank_details: 'Banküberweisung', online_donation: 'PayPal', receipt: 'Spendenquittung',
    header: 'Kopfbereich & Menü', footer: 'Fußbereich', announcement: 'Hinweisbalken ganz oben',
    contact: 'Kontaktdaten', social_media: 'Social Media', items: 'Termine', categories: 'Kategorien',
    regular: 'Regelmäßige Termine', upcoming: 'Kommende Veranstaltungen', logo: 'Logo', navigation: 'Menüpunkte',
    cta_button: 'Button oben rechts', features: 'Was dich erwartet (Punkte)'
  };

  var LABELS = {
    title: 'Überschrift', subtitle: 'Untertitel', text: 'Text', description: 'Beschreibung', background_image: 'Hintergrundbild',
    image: 'Bild', video: 'Hintergrundvideo (Adresse einer MP4-Datei, optional)', cta_text: 'Button-Text', cta_link: 'Button-Link',
    cta2_text: 'Zweiter Button – Text', cta2_link: 'Zweiter Button – Link', button_text: 'Button-Text', button_link: 'Button-Link',
    when: 'Wann', kids: 'Kinder', language: 'Sprache', directions_text: 'Link-Text „Route planen“', label: 'Kategorie-Text',
    time: 'Uhrzeit', day: 'Tag', link: 'Link (optional)', show: 'Auf der Website anzeigen', count: 'Wie viele Termine anzeigen?',
    form_title: 'Überschrift Formular', name_placeholder: 'Feld „Name“', email_placeholder: 'Feld „E-Mail“',
    message_placeholder: 'Feld „Nachricht“', send_button: 'Button „Senden“', address_title: 'Überschrift Adresse',
    success_message: 'Meldung nach dem Absenden', error_message: 'Meldung bei Fehler', meta_title: 'Titel in Google',
    meta_description: 'Beschreibung in Google', duration: 'Dauer', icon: 'Symbol', mission: 'Hervorgehobener Satz (Auftrag)',
    verse: 'Bibelstelle', account_holder: 'Empfänger', iban: 'IBAN', bic: 'BIC', bank_name: 'Bank', reference: 'Verwendungszweck',
    recipient_label: 'Bezeichnung „Empfänger“', bank_label: 'Bezeichnung „Bank“', reference_label: 'Bezeichnung „Verwendungszweck“',
    paypal_link: 'PayPal-Spendenlink', note: 'Hinweis', alt: 'Bildbeschreibung (für Blinde)', subtext: 'Untertitel unter dem Namen',
    url: 'Link', about_text: 'Text über die Gemeinde', nav_heading: 'Überschrift Navigation', contact_heading: 'Überschrift Kontakt',
    contact_button: 'Link „Kontaktformular“', follow_heading: 'Überschrift Social Media', donate_heading: 'Überschrift Spenden',
    donation_text: 'Text Spenden', donate_button: 'Link „Jetzt spenden“', copyright: 'Name im Copyright',
    rights_text: '„Alle Rechte vorbehalten“', privacy_label: 'Link „Datenschutz“', imprint_label: 'Link „Impressum“',
    site_title: 'Name der Website', site_description: 'Kurzbeschreibung der Gemeinde', email: 'E-Mail', phone: 'Telefon',
    whatsapp: 'WhatsApp-Nummer', address: 'Straße und Hausnummer', city: 'PLZ und Ort', maps_url: 'Google-Maps-Link',
    instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', date: 'Beginn', end_date: 'Ende (optional)',
    location: 'Ort', category: 'Kategorie', published: 'Veröffentlicht', content_html: 'Inhalt', all_label: 'Filter „Alle Monate“',
    empty_text: 'Text, wenn keine Termine geplant sind', at: 'Wort zwischen Tag und Uhrzeit (z. B. „um“)',
    link_text: 'Link-Text „Mehr erfahren“', text_2: 'Text – 2. Absatz', text_3: 'Text – 3. Absatz', text_4: 'Text – 4. Absatz',
    address_label: 'Bezeichnung „Adresse:“', calendar_button: 'Link „Zum Kalender“', name: 'Name', color: 'Farbe'
  };

  var HIDDEN_KEYS = ['id', 'i18n_key', 'design'];
  var NOT_TRANSLATED = ['url', 'link', 'cta_link', 'cta2_link', 'button_link', 'image', 'background_image', 'video', 'icon',
    'color', 'date', 'end_date', 'category', 'email', 'phone', 'whatsapp', 'maps_url', 'iban', 'bic', 'account_holder',
    'bank_name', 'paypal_link', 'instagram', 'facebook', 'youtube', 'tiktok', 'address', 'city', 'site_title', 'meta_title',
    'meta_description', 'site_description', 'copyright', 'name'];
  var LONG_KEYS = ['text', 'text_2', 'text_3', 'text_4', 'intro', 'description', 'subtitle', 'about_text', 'note', 'site_description', 'meta_description',
    'success_message', 'error_message', 'donation_text', 'mission', 'empty_text'];
  var ICONS = [
    ['fa-church', 'Kirche'], ['fa-music', 'Musik'], ['fa-book-bible', 'Bibel'], ['fa-book-open', 'Buch'], ['fa-hands-praying', 'Gebet'],
    ['fa-pray', 'Beten'], ['fa-cross', 'Kreuz'], ['fa-dove', 'Taube'], ['fa-child', 'Kind'], ['fa-children', 'Kinder'],
    ['fa-users', 'Gruppe'], ['fa-people-group', 'Gemeinschaft'], ['fa-heart', 'Herz'], ['fa-hand-holding-heart', 'Hilfe'],
    ['fa-seedling', 'Wachstum'], ['fa-globe', 'Welt'], ['fa-star', 'Stern'], ['fa-microphone', 'Mikrofon'],
    ['fa-utensils', 'Essen'], ['fa-mug-hot', 'Kaffee'], ['fa-calendar', 'Kalender'], ['fa-clock', 'Uhr'], ['fa-language', 'Sprache']
  ];

  // ------------------------------------------------------------------
  // Zustand & Hilfsfunktionen
  // ------------------------------------------------------------------
  var state = { session: null, email: '', files: {}, original: {}, images: [], localPreviews: {}, page: null };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function humanize(key) { return key.replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }); }
  function labelFor(key) { return LABELS[key] || humanize(key); }

  function api(action, payload) {
    var headers = { 'Content-Type': 'application/json' };
    if (state.session) headers.Authorization = 'Bearer ' + state.session;
    return fetch(API, { method: 'POST', headers: headers, body: JSON.stringify(Object.assign({ action: action }, payload || {})) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.status === 401 && action !== 'verify') { logout('Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.'); }
          if (!res.ok) throw new Error(data.error || 'Fehler ' + res.status);
          return data;
        });
      });
  }

  function isDirty(file) { return JSON.stringify(state.files[file]) !== state.original[file]; }
  function dirtyFiles() { return Object.keys(state.files).filter(isDirty); }
  function markChanged() {
    var n = dirtyFiles().length;
    $('#save-btn').disabled = n === 0;
    setSaveStatus(n ? 'Nicht gespeicherte Änderungen' : '', n ? 'pending' : '');
    document.querySelectorAll('#page-nav a').forEach(function (a) {
      var page = PAGES.find(function (p) { return p.id === a.dataset.page; });
      a.classList.toggle('has-changes', page.files.some(isDirty));
    });
  }
  function setSaveStatus(text, kind) {
    var s = $('#save-status');
    s.textContent = text;
    s.className = 'save-status' + (kind ? ' is-' + kind : '');
  }

  // ------------------------------------------------------------------
  // Anmeldung
  // ------------------------------------------------------------------
  function showLogin(message) {
    $('#app-view').hidden = true;
    $('#login-view').hidden = false;
    if (message) setLoginStatus(message, 'error');
  }
  function setLoginStatus(text, kind) {
    var s = $('#login-status');
    s.textContent = text;
    s.className = 'status' + (kind ? ' is-' + kind : '');
  }
  function logout(message) {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignorieren */ }
    state.session = null;
    showLogin(message);
  }

  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#login-email').value.trim();
    var btn = e.target.querySelector('button');
    btn.disabled = true;
    setLoginStatus('Einen Moment …');
    api('request-link', { email: email })
      .then(function (data) { setLoginStatus(data.message + ' Schau auch im Spam-Ordner nach.', 'ok'); })
      .catch(function (err) {
        if (/nicht fertig eingerichtet/.test(err.message)) { $('#setup-help').hidden = false; setLoginStatus('', ''); }
        else setLoginStatus(err.message, 'error');
      })
      .finally(function () { btn.disabled = false; });
  });
  $('#logout-btn').addEventListener('click', function () {
    if (dirtyFiles().length && !confirm('Es gibt nicht gespeicherte Änderungen. Trotzdem abmelden?')) return;
    if (state.team) { location.href = '/admin/'; return; }
    logout('Du bist abgemeldet.');
  });

  function start() {
    var m = location.hash.match(/login=([^&]+)/);
    if (m) {
      history.replaceState(null, '', location.pathname);
      $('#login-view').hidden = false;
      setLoginStatus('Anmeldung wird geprüft …');
      api('verify', { token: m[1] }).then(function (data) {
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch (e) { /* ignorieren */ }
        boot(data);
      }).catch(function (err) { showLogin(err.message); });
      return;
    }
    // Anmeldung aus dem Team-Bereich (/admin) übernehmen
    var team = null;
    try { team = sessionStorage.getItem('nol_admin') || localStorage.getItem('nol_team'); } catch (e) { team = null; }
    if (team) {
      fetch('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'me', token: team }) })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('login')); })
        .then(function (me) {
          if (me.role === 'lesen') { location.href = '/admin/'; return; }
          boot({ session: team, email: me.name || 'Team', team: true });
        })
        .catch(function () { location.href = '/admin/'; });
      return;
    }
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && saved.session && saved.exp * 1000 > Date.now()) boot(saved);
    else location.href = '/admin/';
  }

  function boot(data) {
    state.session = data.session;
    state.email = data.email;
    state.team = !!data.team;
    $('#login-view').hidden = true;
    $('#app-view').hidden = false;
    $('#user-email').textContent = data.email;
    buildNav();
    api('load').then(function (res) {
      Object.keys(res.files).forEach(function (f) {
        if (res.files[f]) { state.files[f] = res.files[f]; state.original[f] = JSON.stringify(res.files[f]); }
      });
      state.images = res.images || [];
      var start = (location.hash.match(/seite=([\w-]+)/) || [])[1] || 'start';
      openPage(start);
    }).catch(function (err) {
      $('#editor').innerHTML = '';
      $('#editor').appendChild(el('div', { class: 'notice is-error' }, [el('strong', { text: 'Inhalte konnten nicht geladen werden. ' }), err.message]));
    });
  }

  // ------------------------------------------------------------------
  // Navigation
  // ------------------------------------------------------------------
  function buildNav() {
    var nav = $('#page-nav');
    nav.innerHTML = '';
    PAGES.forEach(function (p) {
      nav.appendChild(el('a', { href: '#seite=' + p.id, 'data-page': p.id, onclick: function (e) {
        e.preventDefault(); openPage(p.id); document.body.classList.remove('nav-open');
      } }, [el('i', { class: 'fa-solid ' + p.icon, 'aria-hidden': 'true' }), el('span', { text: p.title })]));
    });
  }
  $('#nav-btn').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
  $('#en-toggle').addEventListener('change', function (e) { document.body.classList.toggle('show-en', e.target.checked); });

  function openPage(id) {
    var page = PAGES.find(function (p) { return p.id === id; }) || PAGES[0];
    state.page = page;
    history.replaceState(null, '', '#seite=' + page.id);
    document.querySelectorAll('#page-nav a').forEach(function (a) { a.classList.toggle('is-active', a.dataset.page === page.id); });
    $('#page-title').textContent = page.title;
    $('#page-hint').textContent = page.hint || '';
    $('#view-page').href = page.url;
    var editor = $('#editor');
    editor.innerHTML = '';
    if (page.id === 'start') { renderDashboard(editor); markChanged(); window.scrollTo(0, 0); return; }
    if (page.id === 'design') { renderDesign(editor); markChanged(); window.scrollTo(0, 0); return; }
    page.files.forEach(function (file) {
      var data = state.files[file];
      if (!data) { editor.appendChild(el('div', { class: 'notice is-error', text: 'Datei fehlt: ' + file })); return; }
      if (file === 'data/events.json') renderEvents(editor, file);
      else if (file === 'data/pages/veranstaltungen.json') {
        var box = el('details', { class: 'card card-collapsible' }, [el('summary', {}, [el('h2', { text: 'Texte der Veranstaltungsseite' })])]);
        renderTopLevel(box, data, file, null);
        editor.appendChild(box);
      }
      else renderTopLevel(editor, data, file, null);
    });
    markChanged();
    window.scrollTo(0, 0);
  }


  // ------------------------------------------------------------------
  // Design & Farben
  // ------------------------------------------------------------------
  var DESIGN_DEFAULTS = {
    primary_color: '#2563EB', secondary_color: '#10B981', hero_color_1: '#5fa4dd', hero_color_2: '#eef2f3',
    hero_text_color: '#ffffff', banner_color_1: '#2563EB', banner_color_2: '#10B981', dark_banner_color_1: '#1e3a5f',
    dark_banner_color_2: '#2563EB', footer_color: '#111827', page_color: '#F9FAFB', text_color: '#111827', font: 'Poppins', radius: 16
  };
  var DESIGN_PRESETS = [
    { name: 'Original (Blau)', v: {} },
    { name: 'Navy & Gold', v: { primary_color: '#B98A3C', secondary_color: '#D9B46A', hero_color_1: '#15233B', hero_color_2: '#2C4266', banner_color_1: '#15233B', banner_color_2: '#B98A3C', dark_banner_color_1: '#0E1828', dark_banner_color_2: '#15233B', footer_color: '#0E1828', text_color: '#15233B' } },
    { name: 'Dunkel & Elegant', v: { primary_color: '#C9A227', secondary_color: '#8C6D1F', hero_color_1: '#111111', hero_color_2: '#3A3A3A', banner_color_1: '#1C1C1C', banner_color_2: '#4A4A4A', dark_banner_color_1: '#000000', dark_banner_color_2: '#2B2B2B', footer_color: '#0B0B0B', text_color: '#1A1A1A' } },
    { name: 'Warm & Freundlich', v: { primary_color: '#C2410C', secondary_color: '#F59E0B', hero_color_1: '#9A3412', hero_color_2: '#FDBA74', banner_color_1: '#C2410C', banner_color_2: '#F59E0B', dark_banner_color_1: '#431407', dark_banner_color_2: '#9A3412', footer_color: '#1C1917', page_color: '#FFFBF5', text_color: '#1C1917' } },
    { name: 'Lila & Ruhig', v: { primary_color: '#6D28D9', secondary_color: '#A78BFA', hero_color_1: '#4C1D95', hero_color_2: '#C4B5FD', banner_color_1: '#5B21B6', banner_color_2: '#8B5CF6', dark_banner_color_1: '#2E1065', dark_banner_color_2: '#5B21B6', footer_color: '#1E1B2E', text_color: '#1E1B2E' } }
  ];
  var DESIGN_GROUPS = [
    { title: 'Hauptfarben', text: 'Knöpfe (z. B. „Spenden“), Links, Linien unter Überschriften und Symbole.', fields: [
      ['primary_color', 'Hauptfarbe'], ['secondary_color', 'Zweite Farbe (für Farbverläufe)']] },
    { title: 'Startseite – oberer Bereich', text: 'Der große Bereich ganz oben auf der Startseite (wenn dort kein Hintergrundbild eingestellt ist).', fields: [
      ['hero_color_1', 'Hintergrund – Farbe links'], ['hero_color_2', 'Hintergrund – Farbe rechts'], ['hero_text_color', 'Schriftfarbe']] },
    { title: 'Farbige Banner', text: 'Zum Beispiel „Komm, wie du bist“ (Gottesdienste) und der Kopf der Spenden-Seite.', fields: [
      ['banner_color_1', 'Farbe links'], ['banner_color_2', 'Farbe rechts']] },
    { title: 'Dunkle Banner', text: 'Zum Beispiel „Du bist herzlich willkommen“ und der Kopf der Veranstaltungs-Seite.', fields: [
      ['dark_banner_color_1', 'Farbe links'], ['dark_banner_color_2', 'Farbe rechts']] },
    { title: 'Seite, Text & Fußbereich', text: 'Grundfarben, die auf jeder Seite vorkommen.', fields: [
      ['page_color', 'Heller Seiten-Hintergrund'], ['text_color', 'Überschriften & Text'], ['footer_color', 'Fußbereich (ganz unten)']] }
  ];
  var DESIGN_FONTS = ['Poppins', 'Montserrat', 'Open Sans', 'Lato', 'Nunito', 'Raleway', 'Playfair Display', 'Merriweather'];

  function renderDesign(container) {
    var settings = state.files['data/settings.json'];
    if (!settings.design) settings.design = {};
    var d = settings.design;
    Object.keys(DESIGN_DEFAULTS).forEach(function (k) { if (d[k] === undefined || d[k] === '') d[k] = DESIGN_DEFAULTS[k]; });
    var refreshers = [];
    function set(k, v) { d[k] = v; markChanged(); drawPreview(); }

    // Vorschau
    var pv = el('div', { class: 'dz-preview' });
    function drawPreview() {
      var link = document.getElementById('dz-font');
      if (d.font !== 'Poppins') {
        var href = '/fonts/design/' + d.font.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.css'; // lokal, keine Verbindung zu Google
        if (!link) { link = el('link', { id: 'dz-font', rel: 'stylesheet', href: href }); document.head.appendChild(link); } else link.href = href;
      }
      var r = (parseInt(d.radius, 10) || 0) + 'px';
      pv.style.fontFamily = "'" + d.font + "', system-ui, sans-serif";
      pv.innerHTML = '';
      pv.appendChild(el('div', { class: 'dz-hero', style: 'background:linear-gradient(135deg,' + d.hero_color_1 + ',' + d.hero_color_2 + ');color:' + d.hero_text_color }, [
        el('strong', { text: 'Willkommen bei Newness of Life' }),
        el('span', { text: 'So sieht der obere Bereich der Startseite aus.' }),
        el('em', { class: 'dz-btn', style: 'background:' + d.primary_color + ';border-radius:' + r, text: 'Spenden' })
      ]));
      pv.appendChild(el('div', { class: 'dz-body', style: 'background:' + d.page_color + ';color:' + d.text_color }, [
        el('strong', { text: 'Überschrift' }),
        el('i', { class: 'dz-line', style: 'background:' + d.primary_color }),
        el('div', { class: 'dz-cards' }, [1, 2, 3].map(function () {
          return el('div', { class: 'dz-card', style: 'border-radius:' + r }, [el('i', { class: 'dz-ico', style: 'background:' + d.primary_color + ';border-radius:' + Math.min(parseInt(d.radius, 10) || 0, 14) + 'px' }), el('span', { text: 'Karte' })]);
        }))
      ]));
      pv.appendChild(el('div', { class: 'dz-banner', style: 'background:linear-gradient(135deg,' + d.banner_color_1 + ',' + d.banner_color_2 + ')' }, [el('strong', { text: 'Komm, wie du bist' })]));
      pv.appendChild(el('div', { class: 'dz-banner', style: 'background:linear-gradient(135deg,' + d.dark_banner_color_1 + ',' + d.dark_banner_color_2 + ')' }, [el('strong', { text: 'Du bist herzlich willkommen' })]));
      pv.appendChild(el('div', { class: 'dz-footer', style: 'background:' + d.footer_color }, [el('span', { text: '© Newness of Life · Impressum · Datenschutz' })]));
    }
    container.appendChild(el('section', { class: 'card' }, [el('h2', { text: 'Vorschau' }),
      el('p', { class: 'muted small', text: 'Ändert sich sofort mit. Auf der echten Website erscheint es nach „Speichern“ in ca. 1–2 Minuten.' }), pv]));

    // Farbschemata
    var presetRow = el('div', { class: 'dz-presets' });
    DESIGN_PRESETS.forEach(function (p) {
      var v = Object.assign({}, DESIGN_DEFAULTS, p.v);
      presetRow.appendChild(el('button', { type: 'button', class: 'dz-preset', onclick: function () {
        Object.keys(v).forEach(function (k) { if (k !== 'font' && k !== 'radius') d[k] = v[k]; });
        refreshers.forEach(function (f) { f(); }); markChanged(); drawPreview(); toast('Farbschema „' + p.name + '“ übernommen – noch speichern.');
      } }, [el('span', { class: 'dz-sw', style: 'background:linear-gradient(135deg,' + v.hero_color_1 + ' 0 50%,' + v.primary_color + ' 50% 100%)' }), el('span', { text: p.name })]));
    });
    container.appendChild(el('section', { class: 'card' }, [el('h2', { text: 'Fertige Farbschemata' }),
      el('p', { class: 'muted small', text: 'Ein Klick übernimmt alle Farben. Danach kannst du einzelne Farben noch anpassen.' }), presetRow]));

    // Farbgruppen
    DESIGN_GROUPS.forEach(function (g) {
      var fields = el('div', { class: 'fields dz-fields' });
      g.fields.forEach(function (f) {
        var k = f[0];
        var col = el('input', { type: 'color', value: d[k] });
        var hex = el('input', { type: 'text', class: 'dz-hex', value: d[k], maxlength: '7', spellcheck: 'false' });
        var reset = el('button', { type: 'button', class: 'dz-reset', title: 'Auf Original zurücksetzen', onclick: function () { d[k] = DESIGN_DEFAULTS[k]; refresh(); markChanged(); drawPreview(); } }, [el('i', { class: 'fa-solid fa-rotate-left', 'aria-hidden': 'true' })]);
        function refresh() { col.value = d[k]; hex.value = d[k]; reset.hidden = String(d[k]).toLowerCase() === DESIGN_DEFAULTS[k].toLowerCase(); }
        refreshers.push(refresh);
        col.addEventListener('input', function () { hex.value = col.value; set(k, col.value); reset.hidden = false; });
        hex.addEventListener('input', function () {
          var v = hex.value.trim(); if (v && v[0] !== '#') v = '#' + v;
          if (/^#[0-9a-f]{6}$/i.test(v)) { col.value = v; set(k, v); reset.hidden = false; }
        });
        refresh();
        fields.appendChild(el('div', { class: 'field dz-field' }, [el('label', { text: f[1] }), el('div', { class: 'dz-color' }, [col, hex, reset])]));
      });
      container.appendChild(el('section', { class: 'card' }, [el('h2', { text: g.title }), el('p', { class: 'muted small', text: g.text }), fields]));
    });

    // Schrift & Ecken
    var fontSel = el('select', {});
    DESIGN_FONTS.forEach(function (f) { fontSel.appendChild(el('option', { value: f, text: f + (f === 'Poppins' ? ' (Original)' : '') })); });
    fontSel.value = DESIGN_FONTS.indexOf(d.font) >= 0 ? d.font : 'Poppins';
    fontSel.addEventListener('change', function () { set('font', fontSel.value); });
    var rad = el('input', { type: 'range', min: '0', max: '32', step: '2', value: d.radius });
    var radOut = el('span', { class: 'dz-radval', text: d.radius + ' px' });
    rad.addEventListener('input', function () { radOut.textContent = rad.value + ' px'; set('radius', parseInt(rad.value, 10)); });
    refreshers.push(function () { fontSel.value = d.font; rad.value = d.radius; radOut.textContent = d.radius + ' px'; });
    container.appendChild(el('section', { class: 'card' }, [el('h2', { text: 'Schrift & Ecken' }),
      el('div', { class: 'fields dz-fields' }, [
        el('div', { class: 'field' }, [el('label', { text: 'Schriftart der ganzen Website' }), fontSel]),
        el('div', { class: 'field' }, [el('label', { text: 'Rundung der Ecken (Karten & Knöpfe)' }), el('div', { class: 'dz-range' }, [rad, radOut])])
      ])]));

    container.appendChild(el('section', { class: 'card' }, [el('h2', { text: 'Alles zurücksetzen' }),
      el('p', { class: 'muted small', text: 'Stellt alle Farben, die Schrift und die Ecken wieder auf das ursprüngliche Design.' }),
      el('button', { type: 'button', class: 'btn btn-light', onclick: function () {
        if (!confirm('Alle Design-Einstellungen auf das Original zurücksetzen?')) return;
        Object.keys(DESIGN_DEFAULTS).forEach(function (k) { d[k] = DESIGN_DEFAULTS[k]; });
        refreshers.forEach(function (f) { f(); }); markChanged(); drawPreview();
      } }, [el('i', { class: 'fa-solid fa-rotate-left', 'aria-hidden': 'true' }), el('span', { text: ' Original-Design wiederherstellen' })])]));
    drawPreview();
  }

  // ------------------------------------------------------------------
  // Formulare
  // ------------------------------------------------------------------
  function renderTopLevel(container, data, file, heading) {
    if (heading) container.appendChild(el('h2', { class: 'group-heading', text: heading }));
    var keys = Object.keys(data).filter(function (k) { return !/_en$/.test(k) && HIDDEN_KEYS.indexOf(k) < 0; });
    var simple = keys.filter(function (k) { return data[k] === null || typeof data[k] !== 'object'; });
    if (simple.length) {
      var loose = el('div', { class: 'fields' });
      simple.forEach(function (k) { loose.appendChild(renderField(data, k, file)); });
      container.appendChild(el('section', { class: 'card' }, [el('h2', { text: 'Allgemein' }), loose]));
    }
    keys.forEach(function (key) {
      var v = data[key];
      if (Array.isArray(v)) {
        var card = el('section', { class: 'card' }, [el('h2', { text: SECTION_LABELS[key] || labelFor(key) })]);
        card.appendChild(renderList(data, key, file));
        container.appendChild(card);
      } else if (v && typeof v === 'object') {
        container.appendChild(renderCard(SECTION_LABELS[key] || labelFor(key), v, file, key === 'seo'));
      }
    });
  }

  function renderCard(title, obj, file, isSeo) {
    var card = el('section', { class: 'card' + (isSeo ? ' card-seo' : '') }, [el('h2', { text: title })]);
    if (isSeo) card.appendChild(el('p', { class: 'muted small', text: 'So erscheint die Seite in den Google-Suchergebnissen. Titel bis ca. 60 Zeichen, Beschreibung bis ca. 155 Zeichen.' }));
    card.appendChild(renderObject(obj, file));
    return card;
  }

  function renderObject(obj, file) {
    var wrap = el('div', { class: 'fields' });
    Object.keys(obj).forEach(function (key) {
      if (/_en$/.test(key) || HIDDEN_KEYS.indexOf(key) >= 0) return;
      var v = obj[key];
      if (Array.isArray(v)) {
        wrap.appendChild(el('div', { class: 'sub-group' }, [el('h3', { text: SECTION_LABELS[key] || labelFor(key) }), renderList(obj, key, file)]));
      } else if (v && typeof v === 'object') {
        wrap.appendChild(el('div', { class: 'sub-group' }, [el('h3', { text: SECTION_LABELS[key] || labelFor(key) }), renderObject(v, file)]));
      } else {
        wrap.appendChild(renderField(obj, key, file));
      }
    });
    return wrap;
  }

  function fieldType(key, value) {
    if (typeof value === 'boolean') return 'bool';
    if (typeof value === 'number') return 'number';
    if (key === 'content_html') return 'rich';
    if (/(^|_)image$/.test(key) || key === 'background_image') return 'image';
    if (key === 'icon') return 'icon';
    if (key === 'color') return 'color';
    if (key === 'date' || key === 'end_date') return 'datetime';
    if (LONG_KEYS.indexOf(key) >= 0 || String(value || '').length > 90 || /\n/.test(String(value || ''))) return 'long';
    return 'text';
  }

  function renderField(obj, key, file) {
    var type = fieldType(key, obj[key]);
    var id = 'f' + Math.random().toString(36).slice(2, 9);
    var field = el('div', { class: 'field field-' + type });
    var label = el('label', { for: id, text: labelFor(key) });
    field.appendChild(label);
    var change = function (value) { obj[key] = value; markChanged(); };

    if (type === 'bool') {
      var cb = el('input', { type: 'checkbox', id: id });
      cb.checked = !!obj[key];
      cb.addEventListener('change', function () { change(cb.checked); });
      field.className += ' field-inline';
      field.insertBefore(cb, label);
      return field;
    }
    if (type === 'number') {
      var num = el('input', { type: 'number', id: id, min: '0', value: obj[key] });
      num.addEventListener('input', function () { change(parseInt(num.value, 10) || 0); });
      field.appendChild(num);
      return field;
    }
    if (type === 'image') { field.appendChild(imageInput(obj, key, id)); return field; }
    if (type === 'rich') {
      field.appendChild(richEditor(obj, key));
      if (obj[key + '_en'] !== undefined) {
        var enWrap = el('div', { class: 'en-field' }, [el('span', { class: 'en-badge', text: 'EN' }), richEditor(obj, key + '_en')]);
        field.appendChild(enWrap);
      }
      return field;
    }
    if (type === 'icon') {
      var sel = el('select', { id: id });
      var known = ICONS.some(function (i) { return i[0] === obj[key]; });
      if (!known && obj[key]) sel.appendChild(el('option', { value: obj[key], text: obj[key] }));
      ICONS.forEach(function (i) { sel.appendChild(el('option', { value: i[0], text: i[1] })); });
      sel.value = obj[key] || '';
      var prev = el('i', { class: 'fa-solid ' + (obj[key] || ''), 'aria-hidden': 'true' });
      sel.addEventListener('change', function () { prev.className = 'fa-solid ' + sel.value; change(sel.value); });
      field.appendChild(el('div', { class: 'icon-row' }, [prev, sel]));
      return field;
    }
    if (type === 'color') {
      var col = el('input', { type: 'color', id: id, value: obj[key] || '#2350B8' });
      col.addEventListener('input', function () { change(col.value); });
      field.appendChild(col);
      return field;
    }
    if (type === 'datetime') {
      var dt = el('input', { type: 'datetime-local', id: id, value: String(obj[key] || '').slice(0, 16) });
      dt.addEventListener('input', function () { change(dt.value ? dt.value + ':00' : ''); });
      field.appendChild(dt);
      return field;
    }

    var input = type === 'long' ? el('textarea', { id: id, rows: '3' }) : el('input', { type: 'text', id: id });
    input.value = obj[key] == null ? '' : obj[key];
    if (key === 'email') input.type = 'email';
    input.addEventListener('input', function () { change(input.value); autosize(input); updateCounter(); });
    field.appendChild(input);
    if (type === 'long') setTimeout(function () { autosize(input); }, 0);

    var counter = null;
    var limit = key === 'meta_title' ? 60 : key === 'meta_description' ? 155 : 0;
    function updateCounter() {
      if (!counter) return;
      var n = input.value.length;
      counter.textContent = n + ' / ' + limit + ' Zeichen';
      counter.classList.toggle('is-over', n > limit);
    }
    if (limit) { counter = el('span', { class: 'counter' }); field.appendChild(counter); updateCounter(); }

    if (NOT_TRANSLATED.indexOf(key) < 0 && typeof obj[key] === 'string') {
      var enId = id + 'en';
      var enInput = type === 'long' ? el('textarea', { id: enId, rows: '3' }) : el('input', { type: 'text', id: enId });
      enInput.value = obj[key + '_en'] || '';
      enInput.placeholder = 'Englische Version (optional)';
      enInput.addEventListener('input', function () { obj[key + '_en'] = enInput.value; markChanged(); autosize(enInput); });
      field.appendChild(el('div', { class: 'en-field' }, [el('label', { for: enId, class: 'en-badge', text: 'EN' }), enInput]));
      if (type === 'long') setTimeout(function () { autosize(enInput); }, 0);
    }
    return field;
  }

  function autosize(t) {
    if (t.tagName !== 'TEXTAREA') return;
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight + 2, 64) + 'px';
  }

  // ------------------------------------------------------------------
  // Listen
  // ------------------------------------------------------------------
  function itemTitle(item, i) {
    if (!item || typeof item !== 'object') return 'Eintrag ' + (i + 1);
    return item.title || item.label || item.name || item.question || 'Eintrag ' + (i + 1);
  }

  function blankFrom(template) {
    var out = {};
    Object.keys(template || {}).forEach(function (k) {
      var v = template[k];
      if (typeof v === 'boolean') out[k] = true;
      else if (typeof v === 'number') out[k] = v;
      else if (k === 'icon') out[k] = v;
      else if (Array.isArray(v)) out[k] = [];
      else if (v && typeof v === 'object') out[k] = blankFrom(v);
      else out[k] = '';
    });
    return out;
  }

  function renderList(parent, key, file, opts) {
    opts = opts || {};
    var arr = parent[key];
    var wrap = el('div', { class: 'list' });
    function redraw() {
      wrap.innerHTML = '';
      var order = arr.map(function (_, i) { return i; });
      if (opts.sort) order.sort(function (a, b) { return opts.sort(arr[a], arr[b]); });
      order.forEach(function (i, pos) {
        var item = arr[i];
        var details = el('details', { class: 'list-item' + (opts.itemClass ? ' ' + opts.itemClass(item) : '') });
        var summary = el('summary', {}, [
          el('span', { class: 'list-title', text: opts.summary ? opts.summary(item, i) : itemTitle(item, i) })
        ]);
        var tools = el('span', { class: 'list-tools' });
        if (!opts.sort) {
          tools.appendChild(el('button', { type: 'button', class: 'icon-btn', title: 'Nach oben', 'aria-label': 'Nach oben', disabled: pos === 0 ? 'disabled' : null,
            onclick: function (e) { e.preventDefault(); var t = arr[i - 1]; arr[i - 1] = arr[i]; arr[i] = t; markChanged(); redraw(); } },
            [el('i', { class: 'fa-solid fa-arrow-up' })]));
          tools.appendChild(el('button', { type: 'button', class: 'icon-btn', title: 'Nach unten', 'aria-label': 'Nach unten', disabled: pos === arr.length - 1 ? 'disabled' : null,
            onclick: function (e) { e.preventDefault(); var t = arr[i + 1]; arr[i + 1] = arr[i]; arr[i] = t; markChanged(); redraw(); } },
            [el('i', { class: 'fa-solid fa-arrow-down' })]));
        }
        tools.appendChild(el('button', { type: 'button', class: 'icon-btn danger', title: 'Löschen', 'aria-label': 'Löschen',
          onclick: function (e) {
            e.preventDefault();
            if (!confirm('„' + itemTitle(item, i) + '“ wirklich löschen?')) return;
            arr.splice(i, 1); markChanged(); redraw();
          } }, [el('i', { class: 'fa-regular fa-trash-can' })]));
        summary.appendChild(tools);
        details.appendChild(summary);
        var body = typeof item === 'object' ? renderObject(item, file) : el('div');
        body.addEventListener('input', function () {
          summary.querySelector('.list-title').textContent = opts.summary ? opts.summary(item, i) : itemTitle(item, i);
        });
        details.appendChild(body);
        if (opts.openIndex === i) details.open = true;
        wrap.appendChild(details);
      });
      wrap.appendChild(el('button', { type: 'button', class: 'btn btn-light add-btn', onclick: function () {
        var fresh = opts.create ? opts.create() : blankFrom(arr[0]);
        arr.push(fresh);
        opts.openIndex = arr.length - 1;
        markChanged(); redraw();
        var last = wrap.querySelector('details[open]');
        if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } }, [el('i', { class: 'fa-solid fa-plus' }), ' ' + (opts.addLabel || 'Eintrag hinzufügen')]));
    }
    redraw();
    return wrap;
  }

  // ------------------------------------------------------------------
  // Hilfen für Termine
  // ------------------------------------------------------------------
  var WEEKDAYS = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
  var MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function isPast(item) { return String(item.end_date || item.date || '').slice(0, 10) < todayKey(); }
  function niceDate(value) {
    var v = String(value || '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(v)) return 'Ohne Datum';
    var d = new Date(v.slice(0, 10) + 'T12:00:00');
    var out = WEEKDAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    if (v.length >= 16) out += ' · ' + v.slice(11, 16) + ' Uhr';
    return out;
  }
  function eventsData() { return state.files['data/events.json']; }
  function categoryOf(id) {
    return ((eventsData() || {}).categories || []).find(function (c) { return c.id === id; }) || null;
  }
  function newEvent() {
    var d = new Date(Date.now() + 7 * 864e5);
    var day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    var cats = eventsData().categories || [];
    var special = cats.find(function (c) { return c.id === 'special'; }) || cats[0] || {};
    return { id: String(Date.now()), title: '', title_en: '', date: day + 'T19:00:00', end_date: '',
      location: 'Hebbelstraße 56-60, 55127 Mainz', location_en: 'Hebbelstraße 56-60, 55127 Mainz', category: special.id || '',
      image: '', description: '', description_en: '', published: true };
  }

  function eventCard(item, onOpen) {
    var cat = categoryOf(item.category);
    var color = (cat && cat.color) || '#2350B8';
    var thumb = el('div', { class: 'ev-thumb' + (item.image ? ' has-img' : ''), style: item.image ? '' : 'background:' + color });
    if (item.image) thumb.appendChild(el('img', { src: imgSrc(item.image), alt: '', loading: 'lazy' }));
    else thumb.appendChild(el('i', { class: 'fa-regular fa-image', 'aria-hidden': 'true' }));
    var badges = el('div', { class: 'ev-badges' });
    if (item.published === false) badges.appendChild(el('span', { class: 'badge badge-muted', text: 'Versteckt' }));
    if (isPast(item)) badges.appendChild(el('span', { class: 'badge badge-muted', text: 'Vorbei' }));
    if (!item.image) badges.appendChild(el('span', { class: 'badge badge-warn', text: 'Kein Flyer' }));
    return el('button', { type: 'button', class: 'ev-card' + (isPast(item) ? ' is-past' : ''), onclick: onOpen }, [
      thumb,
      el('div', { class: 'ev-info' }, [
        cat ? el('span', { class: 'ev-cat', style: 'color:' + color, text: cat.name }) : null,
        el('strong', { class: 'ev-title', text: item.title || 'Ohne Titel' }),
        el('span', { class: 'ev-date' }, [el('i', { class: 'fa-regular fa-clock', 'aria-hidden': 'true' }), ' ' + niceDate(item.date)]),
        badges,
        el('span', { class: 'ev-edit' }, [el('i', { class: 'fa-solid fa-pen', 'aria-hidden': 'true' }), ' Bearbeiten'])
      ])
    ]);
  }

  // ------------------------------------------------------------------
  // Übersicht
  // ------------------------------------------------------------------
  function renderDashboard(container) {
    var data = eventsData();
    var first = (state.email || '').split('@')[0];
    container.appendChild(el('section', { class: 'hello' }, [
      el('h2', { text: 'Hallo' + (first ? ' ' + first : '') + ' 👋' }),
      el('p', { class: 'muted', text: 'Was möchtest du heute auf der Website ändern? Nach jeder Änderung oben rechts auf „Speichern“ klicken – nach ca. 1–2 Minuten ist alles online.' })
    ]));
    container.appendChild(el('div', { class: 'quick' }, [
      quickTile('fa-calendar-plus', 'Neue Veranstaltung', 'Termin mit Flyer anlegen', function () {
        openPage('events'); setTimeout(function () { addEvent(); }, 0);
      }, true),
      quickTile('fa-calendar-days', 'Alle Veranstaltungen', 'Ändern, Flyer tauschen, löschen', function () { openPage('events'); }),
      quickTile('fa-house', 'Startseite', 'Texte und Bilder ganz oben', function () { openPage('home'); }),
      quickTile('fa-bullhorn', 'Hinweisbalken', 'Kurze Info ganz oben auf jeder Seite', function () { openPage('global'); }),
      quickTile('fa-church', 'Gottesdienste', 'Zeiten und Ablauf', function () { openPage('gottesdienste'); }),
      quickTile('fa-address-card', 'Kontakt', 'Adresse, Telefon, Instagram', function () { openPage('settings'); })
    ]));

    var items = data ? (data.items || []) : [];
    var upcoming = items.filter(function (i) { return !isPast(i); })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var past = items.filter(isPast);
    var card = el('section', { class: 'card' }, [el('div', { class: 'card-head' }, [
      el('h2', { text: 'Nächste Veranstaltungen' }),
      el('button', { type: 'button', class: 'btn btn-light btn-sm', onclick: function () { openPage('events'); } }, ['Alle ansehen ', el('i', { class: 'fa-solid fa-arrow-right' })])
    ])]);
    if (!upcoming.length) card.appendChild(el('p', { class: 'muted', text: 'Zurzeit ist keine Veranstaltung geplant.' }));
    var grid = el('div', { class: 'ev-grid' });
    upcoming.slice(0, 4).forEach(function (item) {
      grid.appendChild(eventCard(item, function () { openPage('events'); setTimeout(function () { openEventDialog(item); }, 0); }));
    });
    card.appendChild(grid);
    if (past.length) {
      card.appendChild(el('p', { class: 'tip' }, [el('i', { class: 'fa-solid fa-broom', 'aria-hidden': 'true' }),
        ' ' + past.length + (past.length === 1 ? ' Veranstaltung ist' : ' Veranstaltungen sind') + ' schon vorbei. Auf der Website werden sie automatisch ausgeblendet – unter „Veranstaltungen“ kannst du sie mit einem Klick löschen.']));
    }
    container.appendChild(card);
  }

  function quickTile(icon, title, text, onclick, primary) {
    return el('button', { type: 'button', class: 'quick-tile' + (primary ? ' is-primary' : ''), onclick: onclick }, [
      el('i', { class: 'fa-solid ' + icon, 'aria-hidden': 'true' }),
      el('strong', { text: title }),
      el('span', { text: text })
    ]);
  }

  // ------------------------------------------------------------------
  // Veranstaltungen
  // ------------------------------------------------------------------
  var eventsContainer = null;

  function renderEvents(container, file) {
    eventsContainer = container;
    var data = state.files[file];
    data.items = data.items || [];
    var wrap = el('div', { class: 'events-wrap' });
    container.appendChild(wrap);
    drawEvents(wrap);

    var catCard = el('details', { class: 'card card-collapsible' }, [
      el('summary', {}, [el('h2', { text: 'Kategorien (Farben der Termine)' })]),
      el('p', { class: 'muted small', text: 'Kategorien färben die Termine ein, z. B. „Jugend“ oder „Special Event“.' })]);
    catCard.appendChild(renderList(data, 'categories', file, { addLabel: 'Kategorie hinzufügen', create: function () {
      return { id: 'kategorie-' + Date.now().toString(36), name: '', name_en: '', color: '#2350B8' };
    } }));
    container.appendChild(catCard);
  }

  function drawEvents(wrap) {
    wrap = wrap || (eventsContainer && eventsContainer.querySelector('.events-wrap'));
    if (!wrap) return;
    var data = eventsData();
    wrap.innerHTML = '';
    var upcoming = data.items.filter(function (i) { return !isPast(i); })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var past = data.items.filter(isPast).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    var card = el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { text: 'Kommende Veranstaltungen' }),
        el('button', { type: 'button', class: 'btn btn-primary', onclick: addEvent }, [el('i', { class: 'fa-solid fa-plus' }), ' Neue Veranstaltung'])
      ]),
      el('p', { class: 'muted small', text: 'Klicke auf eine Veranstaltung, um sie zu ändern oder einen Flyer hochzuladen. Sortiert nach Datum.' })
    ]);
    var grid = el('div', { class: 'ev-grid' });
    upcoming.forEach(function (item) { grid.appendChild(eventCard(item, function () { openEventDialog(item); })); });
    grid.appendChild(el('button', { type: 'button', class: 'ev-card ev-add', onclick: addEvent }, [
      el('i', { class: 'fa-solid fa-plus', 'aria-hidden': 'true' }), el('strong', { text: 'Neue Veranstaltung' })
    ]));
    card.appendChild(grid);
    wrap.appendChild(card);

    if (past.length) {
      var pastCard = el('details', { class: 'card card-collapsible' }, [
        el('summary', {}, [el('h2', { text: 'Vergangene Veranstaltungen (' + past.length + ')' })]),
        el('div', { class: 'past-tools' }, [
          el('p', { class: 'muted small', text: 'Diese Termine sind vorbei und werden auf der Website nicht mehr angezeigt.' }),
          el('button', { type: 'button', class: 'btn btn-light danger-text', onclick: function () {
            if (!confirm('Alle ' + past.length + ' vergangenen Veranstaltungen löschen?')) return;
            data.items = data.items.filter(function (i) { return !isPast(i); });
            markChanged(); drawEvents();
            toast('Vergangene Veranstaltungen gelöscht. Jetzt „Speichern“ klicken.');
          } }, [el('i', { class: 'fa-regular fa-trash-can' }), ' Alle vergangenen löschen'])
        ])
      ]);
      var pgrid = el('div', { class: 'ev-grid' });
      past.forEach(function (item) { pgrid.appendChild(eventCard(item, function () { openEventDialog(item); })); });
      pastCard.appendChild(pgrid);
      wrap.appendChild(pastCard);
    }
  }

  function addEvent() {
    var item = newEvent();
    item._isNew = true;
    openEventDialog(item);
  }

  // Bearbeiten-Fenster für eine Veranstaltung
  function openEventDialog(item) {
    var data = eventsData();
    var draft = clone(item);
    delete draft._isNew;
    var isNew = !!item._isNew;
    var dlg = $('#event-dialog');
    var body = $('#event-body');
    body.innerHTML = '';
    $('#event-dialog-title').textContent = isNew ? 'Neue Veranstaltung' : 'Veranstaltung bearbeiten';

    // Flyer
    body.appendChild(el('div', { class: 'field' }, [el('label', { text: 'Flyer / Bild' }), imageInput(draft, 'image', 'ev-image', { big: true })]));

    function textField(key, label, opts) {
      opts = opts || {};
      var id = 'ev-' + key;
      var input = opts.long ? el('textarea', { id: id, rows: '3' }) : el('input', { type: 'text', id: id });
      input.value = draft[key] || '';
      if (opts.placeholder) input.placeholder = opts.placeholder;
      if (opts.required) input.required = true;
      input.addEventListener('input', function () { draft[key] = input.value; if (opts.long) autosize(input); });
      if (opts.long) setTimeout(function () { autosize(input); }, 0);
      return el('div', { class: 'field' }, [el('label', { for: id, text: label }), input]);
    }

    body.appendChild(textField('title', 'Titel', { placeholder: 'z. B. A Night of Gospel', required: true }));

    // Datum + Uhrzeit getrennt – einfacher als ein kombiniertes Feld
    var d = String(draft.date || '');
    var dateIn = el('input', { type: 'date', id: 'ev-date', value: d.slice(0, 10), required: 'required' });
    var timeIn = el('input', { type: 'time', id: 'ev-time', value: d.slice(11, 16) || '19:00' });
    function syncDate() { draft.date = dateIn.value ? dateIn.value + 'T' + (timeIn.value || '00:00') + ':00' : ''; }
    dateIn.addEventListener('input', syncDate); timeIn.addEventListener('input', syncDate);
    body.appendChild(el('div', { class: 'field-row' }, [
      el('div', { class: 'field' }, [el('label', { for: 'ev-date', text: 'Datum' }), dateIn]),
      el('div', { class: 'field' }, [el('label', { for: 'ev-time', text: 'Uhrzeit' }), timeIn])
    ]));

    body.appendChild(textField('location', 'Ort'));

    var catSel = el('select', { id: 'ev-cat' });
    catSel.appendChild(el('option', { value: '', text: '– keine –' }));
    (data.categories || []).forEach(function (c) { catSel.appendChild(el('option', { value: c.id, text: c.name })); });
    catSel.value = draft.category || '';
    catSel.addEventListener('change', function () { draft.category = catSel.value; });
    body.appendChild(el('div', { class: 'field' }, [el('label', { for: 'ev-cat', text: 'Kategorie' }), catSel]));

    body.appendChild(textField('description', 'Beschreibung (optional)', { long: true, placeholder: 'Kurzer Text für Google und den Kalender-Eintrag' }));

    var pub = el('input', { type: 'checkbox', id: 'ev-pub' });
    pub.checked = draft.published !== false;
    pub.addEventListener('change', function () { draft.published = pub.checked; });
    body.appendChild(el('div', { class: 'field field-inline' }, [pub, el('label', { for: 'ev-pub', text: 'Auf der Website anzeigen' })]));

    // Weitere Angaben
    var more = el('details', { class: 'more' }, [el('summary', { text: 'Weitere Angaben (Ende, Englisch)' })]);
    var e = String(draft.end_date || '');
    var endIn = el('input', { type: 'datetime-local', id: 'ev-end', value: e.slice(0, 16) });
    endIn.addEventListener('input', function () { draft.end_date = endIn.value ? endIn.value + ':00' : ''; });
    more.appendChild(el('div', { class: 'field' }, [el('label', { for: 'ev-end', text: 'Ende (optional, z. B. bei mehrtägigen Events)' }), endIn]));
    more.appendChild(textField('title_en', 'Titel auf Englisch'));
    more.appendChild(textField('location_en', 'Ort auf Englisch'));
    more.appendChild(textField('description_en', 'Beschreibung auf Englisch', { long: true }));
    body.appendChild(more);

    var foot = $('#event-foot');
    foot.innerHTML = '';
    if (!isNew) {
      foot.appendChild(el('button', { type: 'button', class: 'btn btn-light danger-text', onclick: function () {
        if (!confirm('„' + (item.title || 'Diese Veranstaltung') + '“ wirklich löschen?')) return;
        data.items = data.items.filter(function (i) { return i !== item; });
        dlg.close(); markChanged(); drawEvents();
        toast('Gelöscht. Jetzt „Speichern“ klicken.');
      } }, [el('i', { class: 'fa-regular fa-trash-can' }), ' Löschen']));
    }
    foot.appendChild(el('span', { class: 'spacer' }));
    foot.appendChild(el('button', { type: 'button', class: 'btn btn-light', onclick: function () { dlg.close(); } }, ['Abbrechen']));
    foot.appendChild(el('button', { type: 'button', class: 'btn btn-primary', onclick: function () {
      if (!String(draft.title || '').trim()) { $('#ev-title').focus(); $('#ev-title').classList.add('is-invalid'); return; }
      if (!dateIn.value) { dateIn.focus(); dateIn.classList.add('is-invalid'); return; }
      if (isNew) data.items.push(draft);
      else Object.keys(draft).forEach(function (k) { item[k] = draft[k]; });
      data.items.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      dlg.close(); markChanged(); drawEvents();
      toast(isNew ? 'Veranstaltung angelegt. Jetzt oben „Speichern“ klicken.' : 'Übernommen. Jetzt oben „Speichern“ klicken.');
    } }, [el('i', { class: 'fa-solid fa-check' }), isNew ? ' Anlegen' : ' Übernehmen']));

    dlg.showModal();
    if (isNew) setTimeout(function () { $('#ev-title').focus(); }, 50);
  }

  var toastTimer = null;
  function toast(text) {
    var t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 4500);
  }

  // ------------------------------------------------------------------
  // Texteditor für Impressum/Datenschutz
  // ------------------------------------------------------------------
  function richEditor(obj, key) {
    var box = el('div', { class: 'rich' });
    var area = el('div', { class: 'rich-area', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true' });
    area.innerHTML = obj[key] || '';
    var bar = el('div', { class: 'rich-bar' });
    [['formatBlock', 'h2', 'Überschrift'], ['formatBlock', 'h3', 'Zwischenüberschrift'], ['formatBlock', 'p', 'Absatz'],
     ['bold', null, 'Fett'], ['insertUnorderedList', null, 'Liste'], ['createLink', null, 'Link'], ['removeFormat', null, 'Formatierung entfernen']]
      .forEach(function (b) {
        bar.appendChild(el('button', { type: 'button', class: 'btn btn-light btn-xs', text: b[2], onmousedown: function (e) {
          e.preventDefault();
          area.focus();
          if (b[0] === 'createLink') {
            var url = prompt('Link-Adresse (z. B. https://… oder mailto:…)');
            if (url) document.execCommand('createLink', false, url);
          } else {
            document.execCommand(b[0], false, b[1] ? '<' + b[1] + '>' : null);
          }
          obj[key] = area.innerHTML; markChanged();
        } }));
      });
    area.addEventListener('input', function () { obj[key] = area.innerHTML; markChanged(); });
    box.appendChild(bar);
    box.appendChild(area);
    return box;
  }

  // ------------------------------------------------------------------
  // Bilder
  // ------------------------------------------------------------------
  function imgSrc(path) { return state.localPreviews[path] || path; }

  function imageInput(obj, key, id, opts) {
    opts = opts || {};
    var wrap = el('div', { class: 'image-field' + (opts.big ? ' is-big' : '') });
    var preview = el('div', { class: 'image-preview drop-zone', title: 'Bild hierher ziehen' });
    var status = el('span', { class: 'upload-note muted small', role: 'status' });
    function draw() {
      preview.innerHTML = '';
      if (obj[key]) preview.appendChild(el('img', { src: imgSrc(obj[key]), alt: '' }));
      else preview.appendChild(el('span', { class: 'drop-hint' }, [el('i', { class: 'fa-solid fa-cloud-arrow-up', 'aria-hidden': 'true' }),
        el('span', { text: opts.big ? 'Flyer hierher ziehen oder „Hochladen“ klicken' : 'Kein Bild' })]));
    }
    function upload(file) {
      if (!file || !/^image\//.test(file.type)) { status.textContent = 'Bitte ein Bild (JPG, PNG, WebP) wählen.'; return; }
      status.textContent = 'Wird hochgeladen …';
      preview.classList.add('is-busy');
      uploadImageFile(file).then(function (path) {
        obj[key] = path; markChanged(); draw(); status.textContent = 'Hochgeladen ✓';
      }).catch(function (err) { status.textContent = err.message; })
        .finally(function () { preview.classList.remove('is-busy'); });
    }
    draw();
    ['dragenter', 'dragover'].forEach(function (ev) {
      preview.addEventListener(ev, function (e) { e.preventDefault(); preview.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      preview.addEventListener(ev, function (e) { e.preventDefault(); preview.classList.remove('is-over'); });
    });
    preview.addEventListener('drop', function (e) { upload(e.dataTransfer.files[0]); });

    var fileIn = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', hidden: 'hidden' });
    fileIn.addEventListener('change', function () { var f = fileIn.files[0]; fileIn.value = ''; upload(f); });
    var up = el('label', { class: 'btn btn-primary', id: id }, [el('i', { class: 'fa-solid fa-upload' }), ' Hochladen', fileIn]);
    var choose = el('button', { type: 'button', class: 'btn btn-light', onclick: function () {
      pickImage(function (path) { obj[key] = path; markChanged(); draw(); });
    } }, [el('i', { class: 'fa-regular fa-images' }), ' Vorhandenes wählen']);
    var remove = el('button', { type: 'button', class: 'btn btn-light', onclick: function () { obj[key] = ''; markChanged(); draw(); status.textContent = ''; } },
      [el('i', { class: 'fa-regular fa-trash-can' }), ' Entfernen']);
    wrap.appendChild(preview);
    wrap.appendChild(el('div', { class: 'image-actions' }, [up, choose, remove, status]));
    return wrap;
  }

  function uploadImageFile(file) {
    return resizeImage(file).then(function (img) {
      return api('upload', { name: file.name, type: img.type, data: img.data }).then(function (res) {
        state.localPreviews[res.path] = img.data;
        state.images.push({ path: res.path });
        return res.path;
      });
    });
  }

  var pickCallback = null;
  function pickImage(cb) {
    pickCallback = cb;
    var grid = $('#image-grid');
    grid.innerHTML = '';
    state.images.slice().reverse().forEach(function (img) {
      grid.appendChild(el('button', { type: 'button', class: 'image-choice', title: img.path.split('/').pop(), onclick: function () {
        $('#image-dialog').close(); if (pickCallback) pickCallback(img.path);
      } }, [el('img', { src: imgSrc(img.path), alt: '', loading: 'lazy' })]));
    });
    $('#upload-status').textContent = '';
    $('#image-dialog').showModal();
  }

  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Das Bild konnte nicht gelesen werden.')); };
        img.onload = function () {
          var max = 1920;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          if (scale === 1 && file.size < 900 * 1024) { resolve({ data: reader.result, type: file.type }); return; }
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          var keepPng = file.type === 'image/png' && file.size < 2.5 * 1024 * 1024;
          var type = keepPng ? 'image/png' : 'image/jpeg';
          resolve({ data: canvas.toDataURL(type, 0.85), type: type });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  $('#image-upload').addEventListener('change', function (e) {
    var file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    var status = $('#upload-status');
    status.textContent = 'Bild wird hochgeladen …';
    uploadImageFile(file).then(function (path) {
      status.textContent = '';
      $('#image-dialog').close();
      if (pickCallback) pickCallback(path);
    }).catch(function (err) { status.textContent = err.message; });
  });

  // ------------------------------------------------------------------
  // Speichern
  // ------------------------------------------------------------------
  $('#save-btn').addEventListener('click', function () {
    var files = {};
    dirtyFiles().forEach(function (f) { files[f] = state.files[f]; });
    var btn = $('#save-btn');
    btn.disabled = true;
    setSaveStatus('Wird gespeichert …', 'pending');
    api('save', { files: files }).then(function () {
      Object.keys(files).forEach(function (f) { state.original[f] = JSON.stringify(state.files[f]); });
      markChanged();
      setSaveStatus('✓ Gespeichert! In ca. 1–2 Minuten ist alles auf newnessoflife.de zu sehen.', 'ok');
      toast('Gespeichert ✓');
    }).catch(function (err) {
      setSaveStatus(err.message, 'error');
      btn.disabled = false;
    });
  });

  window.addEventListener('beforeunload', function (e) {
    if (state.session && dirtyFiles().length) { e.preventDefault(); e.returnValue = ''; }
  });

  window.addEventListener('hashchange', function () { if (/login=/.test(location.hash)) start(); });
  start();
})();
