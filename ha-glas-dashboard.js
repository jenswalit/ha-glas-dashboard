/*
 * Glas Dashboard für Home Assistant
 * Ein ganzes Dashboard als eine Karte im Glas-Stil, hell und dunkel, deutsche Oberfläche,
 * ohne fremde Pakete. https://github.com/jenswalit/ha-glas-dashboard
 * Installation über den Marketplace (Typ Dashboard) oder von Hand, siehe README.
 * Karte: "custom:glas-dashboard-card" in einer Panel-Ansicht. MIT-Lizenz.
 */

const VERSION = '2.11.0';

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------
const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
};
const domainOf = (id) => (id || '').split('.')[0];
const BAD = new Set(['unavailable', 'unknown', '', undefined, null]);
const ok = (s) => s && !BAD.has(s.state);
const num = (s) => (s && !BAD.has(s.state) && s.state !== '' && !isNaN(Number(s.state)) ? Number(s.state) : null);
const LS = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } },
};
let LOCALE = 'de-DE';
const fmtNum = (v, digits) => {
  if (v === null || v === undefined || isNaN(v)) return '–';
  const d = digits ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 1 ? 1 : 2);
  return Number(v).toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: d });
};
const fmtPower = (w) => {
  if (w === null) return '–';
  return Math.abs(w) >= 1000 ? `${fmtNum(w / 1000, 2)} kW` : `${fmtNum(w, 0)} W`;
};
const powerW = (s) => {
  const v = num(s);
  if (v === null) return null;
  const u = (s.attributes.unit_of_measurement || 'W').toLowerCase();
  return u === 'kw' ? v * 1000 : v;
};
const nameOf = (s, id) => (s && s.attributes.friendly_name) || id;
// Muster wie "sensor.*_akku" in einen regulären Ausdruck umwandeln
const MAINT_KIND = { problem: ['Störung', 'mdi:alert-circle-outline'], battery: ['Batterie schwach', 'mdi:battery-alert-variant-outline'], offline: ['Offline', 'mdi:lan-disconnect'], update: ['Updates verfügbar', 'mdi:package-up'] };
const globRe = (g) => new RegExp(`^${String(g).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
const COMPACT = '(max-height: 720px) and (min-width: 700px)';
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const throttle = (fn, ms) => {
  let last = 0, t;
  return (...a) => {
    const now = Date.now();
    clearTimeout(t);
    if (now - last >= ms) { last = now; fn(...a); } else t = setTimeout(() => { last = Date.now(); fn(...a); }, ms - (now - last));
  };
};

const COND = {
  'clear-night': ['Klar', 'mdi:weather-night'], cloudy: ['Bewölkt', 'mdi:weather-cloudy'],
  exceptional: ['Unwetter', 'mdi:alert-circle-outline'], fog: ['Nebel', 'mdi:weather-fog'],
  hail: ['Hagel', 'mdi:weather-hail'], lightning: ['Gewitter', 'mdi:weather-lightning'],
  'lightning-rainy': ['Gewitter, Regen', 'mdi:weather-lightning-rainy'],
  partlycloudy: ['Teils bewölkt', 'mdi:weather-partly-cloudy'], pouring: ['Starkregen', 'mdi:weather-pouring'],
  rainy: ['Regen', 'mdi:weather-rainy'], snowy: ['Schnee', 'mdi:weather-snowy'],
  'snowy-rainy': ['Schneeregen', 'mdi:weather-snowy-rainy'], sunny: ['Sonnig', 'mdi:weather-sunny'],
  windy: ['Windig', 'mdi:weather-windy'], 'windy-variant': ['Windig, bewölkt', 'mdi:weather-windy-variant'],
};

// Texte für Binärsensoren je Geräteklasse: [an, aus, Alarm wenn an?]
const BIN = {
  door: ['Offen', 'Zu', true], window: ['Offen', 'Zu', true], opening: ['Offen', 'Zu', true],
  garage_door: ['Offen', 'Zu', true], motion: ['Bewegung', 'Ruhig', false], occupancy: ['Belegt', 'Frei', false],
  presence: ['Da', 'Weg', false], smoke: ['RAUCH', 'OK', true], carbon_monoxide: ['CO-ALARM', 'OK', true],
  gas: ['GAS', 'OK', true], safety: ['Alarm', 'OK', true], moisture: ['Nass', 'Trocken', true],
  problem: ['Problem', 'OK', true], connectivity: ['Online', 'Offline', false], battery: ['Schwach', 'OK', true],
  heat: ['Heiß', 'OK', true], light: ['Hell', 'Dunkel', false], plug: ['Eingesteckt', 'Frei', false],
  running: ['Läuft', 'Aus', false], sound: ['Geräusch', 'Still', false], vibration: ['Vibration', 'Ruhig', false],
  lock: ['Offen', 'Verriegelt', true], tamper: ['Manipulation', 'OK', true],
};

// Rohwerte von Text-Sensoren (z. B. OPNsense, WireGuard), wenn HA selbst nichts übersetzt
const SENSOR_DE = { online: 'Online', offline: 'Offline', up: 'Aktiv', down: 'Ausgefallen', connected: 'Verbunden', disconnected: 'Getrennt', ok: 'OK', error: 'Fehler' };
const BAND = { ng: '2,4 GHz', na: '5 GHz', '6e': '6 GHz' };
// Herstellername aus der MAC-Kennung kürzen: "Amazon Technologies Inc." -> "Amazon"
const cleanOui = (o) => {
  let t = String(o || '').trim();
  for (let i = 0; i < 4; i++) t = t.replace(/[,.\s]*\b(inc|ltd|co|corp|corporation|gmbh|ag|llc|limited|technologies|technology|tech|electronics|international)\b\.?[,.\s]*$/i, '').trim();
  return t.replace(/[,.\s]+$/, '');
};
const hitState = (v, st) => v != null && [].concat(v).map(String).includes(String(st));
const STATE_DE = {
  on: 'An', off: 'Aus', open: 'Offen', closed: 'Zu', opening: 'Öffnet', closing: 'Schließt',
  playing: 'Spielt', paused: 'Pause', idle: 'Bereit', standby: 'Standby', buffering: 'Lädt',
  home: 'Zuhause', not_home: 'Unterwegs', locked: 'Verriegelt', unlocked: 'Offen', jammed: 'Blockiert',
  heat: 'Heizen', cool: 'Kühlen', auto: 'Automatik', heat_cool: 'Heizen/Kühlen', dry: 'Entfeuchten', fan_only: 'Lüften',
  disarmed: 'Unscharf', armed_home: 'Scharf (zu Hause)', armed_away: 'Scharf (abwesend)', armed_night: 'Scharf (Nacht)',
  triggered: 'AUSGELÖST', pending: 'Verzögert', arming: 'Wird scharf', cleaning: 'Saugt', docked: 'Station',
  returning: 'Fährt heim', unavailable: 'nicht erreichbar', unknown: 'unbekannt',
};
const HVAC_ACTION = { heating: 'heizt', cooling: 'kühlt', idle: 'bereit', off: 'aus', drying: 'entfeuchtet', fan: 'lüftet', preheating: 'heizt vor' };

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const CSS = `
:host { display:block; --r: 26px; --r-s: 18px; --gap: 14px; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
ha-icon, ha-state-icon { --mdc-icon-size: 22px; display:inline-flex; }

.page { position: relative; min-height: calc(100vh - var(--header-height, 56px)); color: var(--fg); isolation: isolate;
  --fg: #2b2118; --fg2: rgba(43,33,24,.62); --fg3: rgba(43,33,24,.40);
  --glass: rgba(255,255,255,.46); --glass-strong: rgba(255,255,255,.68); --edge: rgba(255,255,255,.75); --edge2: rgba(255,255,255,.18);
  --shadow: 0 10px 30px -12px rgba(70,45,20,.28), 0 2px 6px -2px rgba(70,45,20,.12);
  --well: rgba(60,40,20,.08); --amber: #f0a030; --amber-glow: rgba(255,170,60,.55); --teal: #2aa198; --violet: #8a62ff;
  --red: #e5484d; --green: #30a46c; --blue: #3b82f6; --heat: #ff7a3d; --cool: #3fa6ff;
  --bg0: #f1e6da; --bg1: #ffb57a; --bg2: #a6dcec; --bg3: #f5b0d2; --bg4: #cbb8f7; --bg5: #b8e8c4; --light: rgba(255,236,205,.95);
}
.page.dark { --fg: #f5ece2; --fg2: rgba(245,236,226,.64); --fg3: rgba(245,236,226,.38);
  --glass: rgba(60,44,34,.42); --glass-strong: rgba(78,58,45,.62); --edge: rgba(255,230,200,.22); --edge2: rgba(255,230,200,.06);
  --shadow: 0 14px 34px -14px rgba(0,0,0,.65), 0 2px 8px -2px rgba(0,0,0,.4);
  --well: rgba(255,240,220,.08); --amber-glow: rgba(255,160,50,.42);
  --bg0: #1a130f; --bg1: #5a2e14; --bg2: #123544; --bg3: #4a1d3c; --bg4: #2e2056; --bg5: #173d2a; --light: rgba(255,190,120,.32);
}
.page.bd-stein { --bg1: #e6dccd; --bg2: #d8dfe2; --bg3: #e4dcd2; --bg4: #dcdcd8; --bg5: #e2ddd2; }
.page.dark.bd-stein { --bg1: #2c241e; --bg2: #1d2428; --bg3: #2a2320; --bg4: #24221f; --bg5: #232724; }
.page.bd-nacht { --bg0:#dde4f2; --bg1:#b4c9f5; --bg2:#d2bff2; --bg3:#b8e6ea; --bg4:#c4b8f0; --bg5:#bcd9f7; }
.page.dark.bd-nacht { --bg0:#0b0f1e; --bg1:#1e2a5c; --bg2:#3a1d5a; --bg3:#0f3a42; --bg4:#2a1650; --bg5:#10304e; }
/* Bunt: kräftige Farbflecken (Wunsch Jens 05.12.2026) */
.page.bd-bunt { --bg0:#f3e8f3; --bg1:#ff9a6a; --bg2:#6fd0f2; --bg3:#ff86c2; --bg4:#a688ff; --bg5:#86eaa6; --light: rgba(255,245,200,.9); }
.page.dark.bd-bunt { --bg0:#120c1c; --bg1:#7a2e1a; --bg2:#0e4a66; --bg3:#6e1a52; --bg4:#3d2391; --bg5:#145a3a; --light: rgba(255,170,120,.34); }

/* Hintergrund und das eine wandernde Licht */
.bg { position:absolute; top:0; left:0; right:0; bottom:0; overflow:hidden; z-index:-2; pointer-events:none; }
/* Farbhimmel am Fenster festgemacht: Farbflecken immer im Bild, auch beim Scrollen langer Seiten */
.sky { position:fixed; top:0; left:0; width:100vw; height:100vh; z-index:-2; background:
  radial-gradient(60% 50% at 12% 8%, var(--bg1), transparent 70%),
  radial-gradient(55% 45% at 92% 18%, var(--bg3), transparent 70%),
  radial-gradient(50% 45% at 50% 48%, var(--bg4, transparent), transparent 70%),
  radial-gradient(55% 50% at 6% 92%, var(--bg5, transparent), transparent 70%),
  radial-gradient(70% 60% at 82% 100%, var(--bg2), transparent 70%), var(--bg0); }
.sun { position:absolute; z-index:-1; width:70vmax; height:70vmax; left:-20vmax; top:-30vmax; border-radius:50%;
  background: radial-gradient(circle, var(--light) 0%, transparent 62%); filter: blur(10px); opacity:.85;
  animation: drift 48s ease-in-out infinite alternate; will-change: transform; pointer-events:none; }
@keyframes drift { 0% { transform: translate3d(0,0,0); } 50% { transform: translate3d(55vw,18vh,0); } 100% { transform: translate3d(95vw,4vh,0); } }

.glass { position:relative; background: var(--glass); border-radius: var(--r);
  -webkit-backdrop-filter: blur(24px) saturate(170%); backdrop-filter: blur(24px) saturate(170%);
  box-shadow: var(--shadow), inset 0 1px 0 var(--edge), inset 0 0 0 1px var(--edge2); }
.glass::before { content:''; position:absolute; top:0; left:0; right:0; bottom:0; border-radius: inherit; pointer-events:none;
  background: radial-gradient(120% 80% at var(--mx,30%) var(--my,0%), rgba(255,255,255,.28), transparent 55%); opacity:.8; }
.page.dark .glass::before { background: radial-gradient(120% 80% at var(--mx,30%) var(--my,0%), rgba(255,220,180,.12), transparent 55%); }
.page.solid .glass { -webkit-backdrop-filter:none; backdrop-filter:none; background: var(--glass-strong); }
.page.solid .sun { display:none; }

.wrap { max-width: 1480px; margin: 0 auto; padding: 18px clamp(12px, 2.4vw, 32px) 48px; }

/* Kopf */
header { display:flex; align-items:flex-end; gap: 16px; flex-wrap: wrap; padding: 6px 4px 14px; }
.hello { flex: 1 1 320px; min-width: 0; }
.hello h1 { margin:0; font-size: clamp(26px, 3.4vw, 40px); font-weight: 700; letter-spacing: -.02em; line-height:1.08; }
.hello .sub { margin-top: 6px; color: var(--fg2); font-size: 15px; font-weight: 500; }
.hello .sub b { color: var(--fg); font-weight:600; font-variant-numeric: tabular-nums; }
.tools { display:flex; gap: 8px; align-items:center; flex-wrap: wrap; }
.people { display:flex; gap: 6px; padding: 5px; border-radius: 999px; }
.person { position:relative; width: 34px; height: 34px; border-radius:50%; background: var(--well); display:grid; place-items:center; font-size: 13px; font-weight:700; overflow:hidden; opacity:.45; }
.person.home { opacity:1; }
.person img { width:100%; height:100%; object-fit:cover; }
.person.home::after { content:''; position:absolute; right:1px; bottom:1px; width:9px; height:9px; border-radius:50%; background: var(--green); box-shadow: 0 0 0 2px var(--glass-strong); }
.roundbtn { width: 44px; height: 44px; border-radius: 50%; display:grid; place-items:center; }
.roundbtn:active { transform: scale(.94); }

/* Navigation */
nav { position: sticky; top: var(--nav-top, 8px); z-index: 5; display:flex; gap: 4px; padding: 5px; border-radius: 999px; margin: 0 0 18px; overflow-x:auto; scrollbar-width:none; }
nav::-webkit-scrollbar { display:none; }
nav.glass { position: sticky; position: -webkit-sticky; background: rgba(248,241,232,.9); }
.page.dark nav.glass { background: rgba(42,31,24,.92); }
.page.bd-nacht nav.glass { background: rgba(232,236,246,.9); }
.page.dark.bd-nacht nav.glass { background: rgba(20,24,40,.92); }
nav button { position:relative; z-index:1; flex: 0 0 auto; display:flex; align-items:center; gap:7px; padding: 9px 16px; border-radius: 999px; font-size: 14.5px; font-weight: 600; color: var(--fg2); white-space:nowrap; transition: color .25s; }
nav button ha-icon { --mdc-icon-size: 18px; }
nav button.sel { color: var(--fg); }
nav .pill { position:absolute; z-index:0; top:5px; bottom:5px; left:0; width:0; border-radius:999px; background: var(--glass-strong);
  box-shadow: 0 4px 14px -6px rgba(0,0,0,.25), inset 0 1px 0 var(--edge); transition: transform .5s cubic-bezier(.3,1.4,.5,1), width .5s cubic-bezier(.3,1.4,.5,1); }
nav .badge { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--red); color:#fff; font-size: 11px; display:grid; place-items:center; }

/* Abschnitte und Raster */
.section { margin: 0 0 26px; }
.sec-head { display:flex; align-items:center; gap: 10px; margin: 0 6px 10px; }
.sec-head ha-icon { color: var(--fg2); --mdc-icon-size: 20px; }
.sec-head h2 { margin:0; font-size: 19px; font-weight: 700; letter-spacing: -.01em; }
.sec-head .meta { color: var(--fg2); font-size: 13.5px; font-weight:500; }
.sec-head .spacer { flex:1; }
.chipbtn { padding: 7px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; display:inline-flex; align-items:center; gap:6px; background: var(--well); }
.chipbtn ha-icon { --mdc-icon-size: 16px; }
.chipbtn:active { transform: scale(.96); }
.grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: var(--gap); }
.w2 { grid-column: span 2; }
.w3 { grid-column: span 3; }
.wfull { grid-column: 1 / -1; }
@media (max-width: 520px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } .w3 { grid-column: span 2; } }

/* Kachel */
.tile { min-width: 0; min-height: 118px; padding: 14px 14px 13px; display:flex; flex-direction:column; gap: 6px; cursor:pointer; user-select:none; -webkit-user-select:none;
  transition: transform .35s cubic-bezier(.2,1.4,.4,1), box-shadow .3s, background .3s; touch-action: manipulation; }
.tile:active { transform: scale(.975); }
.tile .top { display:flex; align-items:flex-start; justify-content:space-between; gap: 8px; }
.ico { width: 52px; height: 52px; border-radius: 50%; display:grid; place-items:center; background: var(--well); color: var(--fg2); flex: 0 0 auto; transition: background .3s, color .3s, box-shadow .3s; }
.ico ha-icon, .ico ha-state-icon { --mdc-icon-size: 26px; }
.ico.logo { width: auto; min-width: 52px; max-width: 124px; padding: 6px 9px; border-radius: 15px; background: #fff; box-shadow: 0 4px 14px -6px rgba(0,0,0,.45); }
.ico.logo img { display: block; height: 40px; width: auto; max-width: 100%; object-fit: contain; pointer-events: none; }
.tile.on .ico.logo { background: #fff; box-shadow: 0 0 0 3px var(--tint, var(--amber)), 0 0 22px -2px var(--glow, var(--amber-glow)); }
.tile.alert .ico.logo { background: #fff; box-shadow: 0 0 0 3px var(--red); }
.tile .val { font-size: 13px; font-weight: 600; color: var(--fg2); text-align:right; font-variant-numeric: tabular-nums; padding-top: 2px; }
.tile .name { margin-top: auto; hyphens: auto; -webkit-hyphens: auto; font-size: 15px; font-weight: 650; line-height: 1.2; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient: vertical; }
.tile .state { font-size: 13px; color: var(--fg2); font-weight: 500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.tile.na { opacity: .5; }
.tile.on .ico { background: var(--tint, var(--amber)); color: #fff; box-shadow: 0 0 22px -2px var(--glow, var(--amber-glow)); }
.tile.light.on { background: color-mix(in srgb, var(--glass) 70%, var(--tint, var(--amber)) 14%); }
.tile.switch.on { --tint: var(--teal); --glow: rgba(42,161,152,.45); }
.tile.alert { --tint: var(--red); --glow: rgba(229,72,77,.5); }
.tile.alert .ico { background: var(--red); color:#fff; box-shadow: 0 0 22px -2px rgba(229,72,77,.55); }
.tile.alert .state { color: var(--red); font-weight: 700; }
.tile.flash .ico { animation: pop .6s; }
.tile.waste { --tint: var(--amber); }
.wrows { display:flex; flex-direction:column; gap: 5px; margin-top: 2px; }
.wrow { display:flex; align-items:center; gap: 9px; font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
.wrow i { width: 11px; height: 11px; border-radius: 50%; flex: 0 0 auto; box-shadow: inset 0 0 0 1px rgba(255,255,255,.35); }
.wrow .wn { flex: 1; min-width: 0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.wrow .wd { color: var(--fg2); font-weight: 600; }
.wrow.soon .wd { color: var(--amber); font-weight: 800; }
.tile.waste .name { display:none; }
.tile.vent { --tint: var(--teal); --glow: rgba(42,161,152,.45); }
.tile.vent .vbig { display:flex; align-items:baseline; gap: 8px; margin-top: auto; }
.tile.vent .vbig b { font-size: 26px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.tile.vent .vbig span { font-size: 14px; color: var(--fg2); font-weight: 600; font-variant-numeric: tabular-nums; }
.tile.vent .name { margin-top: 0; }
.tile.vent.warn .vbig b { color: var(--amber); }
.tile.vent.on .ico ha-icon, .tile.vent.on .ico ha-state-icon { animation: spin var(--spin, 3s) linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .tile.vent .ico ha-icon { animation: none !important; } }
.tile.ap { --tint: var(--teal); --glow: rgba(42,161,152,.45); }
.tile.ap .vbig { display:flex; align-items:baseline; gap: 8px; margin-top: auto; }
.tile.ap .vbig b { font-size: 26px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.tile.ap .vbig span { font-size: 14px; color: var(--fg2); font-weight: 600; }
.tile.ap .name { margin-top: 0; }
.tile.ap .state { display:flex; flex-wrap: wrap; gap: 3px 14px; white-space: normal; overflow: visible; color: var(--fg2); font-weight: 600; }
.tile.ap.alert .state { color: var(--fg2); font-weight: 600; }
.aprow > span { display:inline-flex; align-items:center; gap: 6px; white-space: nowrap; }
.aprow > span > i { width: 8px; height: 8px; border-radius: 50%; background: var(--fg3); flex: 0 0 auto; }
.aprow > span.good > i { background: var(--green); }
.aprow > span.warn { color: var(--amber); } .aprow > span.warn > i { background: var(--amber); }
.aprow > span.bad { color: var(--red); font-weight: 700; } .aprow > span.bad > i { background: var(--red); }
.tile.appliance .state, .tile.cover .state, .tile.vent .state { white-space: normal; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient: vertical; }
.tile.appliance.done .ico { background: var(--green); color:#fff; }
.tile.appliance.done .state { color: var(--green); font-weight: 650; }
@keyframes pop { 0% { transform: scale(1);} 40% { transform: scale(1.18);} 100% { transform: scale(1);} }

/* Kapsel-Regler */
.slider { position:relative; height: 34px; border-radius: 999px; background: var(--well); overflow:hidden; margin-top: 4px; touch-action: none; }
.slider .fill { position:absolute; top:0; bottom:0; left:0; width: 0; background: linear-gradient(90deg, color-mix(in srgb, var(--tint, var(--amber)) 70%, transparent), var(--tint, var(--amber))); border-radius: 999px; transition: width .25s; }
.slider.drag .fill { transition: none; }
.slider .lbl { position:absolute; top:0; left:0; right:0; bottom:0; display:flex; align-items:center; white-space: nowrap; padding: 0 12px; font-size: 12.5px; font-weight: 700; color: var(--fg); pointer-events:none; font-variant-numeric: tabular-nums; }
.slider .lbl ha-icon { --mdc-icon-size: 16px; margin-right: 6px; }

/* Knöpfe in Kacheln */
.btns { display:flex; gap: 8px; margin-top: 4px; }
.btns button { flex: 1; height: 46px; border-radius: 14px; background: var(--well); display:grid; place-items:center; font-size: 13px; font-weight: 650; transition: transform .2s, background .2s; }
.btns button:active { transform: scale(.93); background: var(--glass-strong); }
.btns button.act { background: var(--tint, var(--amber)); color:#fff; }
.btns ha-icon { --mdc-icon-size: 22px; }

/* Klima */
.tile.climate { min-height: 150px; }
.climate .temps { display:flex; align-items:flex-end; justify-content:space-between; gap: 8px; margin-top: auto; }
.climate .cur { font-size: 34px; font-weight: 700; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.climate .cur small { font-size: 16px; font-weight: 600; color: var(--fg2); }
.climate .set { display:flex; align-items:center; gap: 6px; }
.climate .set button { width: 46px; height: 46px; border-radius: 50%; background: var(--well); display:grid; place-items:center; }
.climate .set button:active { transform: scale(.9); }
.climate .set .t { min-width: 46px; text-align:center; font-weight: 700; font-size: 16px; font-variant-numeric: tabular-nums; }
.tile.climate.heating { --tint: var(--heat); --glow: rgba(255,122,61,.5); }
.tile.climate.cooling { --tint: var(--cool); --glow: rgba(63,166,255,.5); }

/* Medien */
.tile.media { min-height: 168px; overflow:hidden; }
.media .art { position:absolute; top:0; left:0; right:0; bottom:0; border-radius: inherit; background-size: cover; background-position:center; opacity: 0; transition: opacity .6s; filter: saturate(1.2); }
.media .art { filter: blur(18px) saturate(1.4); transform: scale(1.2); }
.media .art.show { opacity: .18; }
.media .row { position:relative; display:flex; gap: 12px; align-items:center; }
.media .cover { width: 64px; height: 64px; border-radius: 14px; background: var(--well) center/cover; flex: 0 0 auto; display:grid; place-items:center; color: var(--fg2); box-shadow: 0 6px 16px -8px rgba(0,0,0,.4); }
.media .txt { min-width:0; flex:1; }
.media .title { font-weight: 700; font-size: 15.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.media .artist { color: var(--fg2); font-size: 13.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.media .ctl { position:relative; display:flex; align-items:center; gap: 6px; margin-top: auto; }
.media .ctl button { width: 46px; height: 46px; border-radius: 50%; display:grid; place-items:center; background: var(--well); }
.media .ctl button.main { width: 54px; height: 54px; background: var(--fg); color: var(--bg0); }
.media .ctl .slider { flex:1; margin: 0 0 0 4px; height: 30px; --tint: var(--violet); }
.tile.media.on { --tint: var(--violet); --glow: rgba(138,98,255,.45); }

/* Kamera */
.tile.camera { padding: 0; min-height: 0; aspect-ratio: 16 / 10; overflow:hidden; align-self: start; }
.camera img { position:absolute; top:0; left:0; right:0; bottom:0; width:100%; height:100%; object-fit:cover; display:block; border-radius: inherit; }
.camera .cap { position:absolute; left: 10px; bottom: 10px; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 650; }

/* Wetter */
.weather { padding: 18px 20px; display:flex; flex-direction:column; gap: 14px; }
.weather .now { display:flex; align-items:center; gap: 14px; }
.weather .now ha-icon { --mdc-icon-size: 52px; color: var(--amber); }
.weather .big { font-size: 46px; font-weight: 700; letter-spacing: -.04em; line-height: 1; font-variant-numeric: tabular-nums; }
.weather .cond { font-weight: 650; font-size: 16px; }
.weather .det { color: var(--fg2); font-size: 13.5px; }
.hours { display:flex; gap: 4px; overflow-x:auto; scrollbar-width:none; }
.hours::-webkit-scrollbar { display:none; }
.hour { flex: 1 0 46px; display:flex; flex-direction:column; align-items:center; gap: 4px; font-size: 12.5px; color: var(--fg2); font-variant-numeric: tabular-nums; }
.hour b { color: var(--fg); font-size: 14px; }
.hour ha-icon { --mdc-icon-size: 22px; color: var(--fg); }
.days { display:flex; flex-direction:column; gap: 6px; }
.day { display:grid; grid-template-columns: 50px 24px 34px 1fr 34px; align-items:center; gap: 8px; font-size: 14px; font-variant-numeric: tabular-nums; }
.day .d { font-weight: 650; }
.day .lo { color: var(--fg2); text-align:right; }
.day .bar { position:relative; height: 6px; border-radius: 3px; background: var(--well); }
.day .bar i { position:absolute; top:0; bottom:0; border-radius: 3px; background: linear-gradient(90deg, #7cc4ff, #ffd36b, #ff8a4c); }
.day ha-icon { --mdc-icon-size: 20px; }

/* Jetzt-Kapseln */
.now-row { display:flex; gap: 10px; flex-wrap: wrap; margin: 0 0 22px; }
.cap { display:flex; align-items:center; gap: 10px; padding: 8px 8px 8px 10px; border-radius: 999px; min-height: 52px; max-width: 100%; animation: rise .6s cubic-bezier(.16,1,.3,1) backwards; cursor:pointer; }
.cap .ci { width: 36px; height: 36px; border-radius: 50%; display:grid; place-items:center; color:#fff; background: var(--tone, var(--amber)); flex: 0 0 auto; box-shadow: 0 0 18px -4px var(--tone, var(--amber)); background-size: cover; background-position: center; }
.cap .ct { min-width: 0; padding-right: 4px; }
.cap .t1 { font-size: 14px; font-weight: 700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 260px; }
.cap .t2 { font-size: 12.5px; color: var(--fg2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 260px; }
.cap .cb { width: 42px; height: 42px; border-radius: 50%; display:grid; place-items:center; background: var(--well); flex: 0 0 auto; }
.cap .cb ha-icon { --mdc-icon-size: 18px; }
.cap.alarm { --tone: var(--red); animation: rise .6s backwards, pulse 1.6s ease-in-out infinite; }
@keyframes pulse { 50% { box-shadow: var(--shadow), 0 0 0 6px rgba(229,72,77,.25); } }
@keyframes rise { from { opacity:0; transform: translate3d(0,14px,0) scale(.96); } }
.quiet { color: var(--fg2); font-size: 14px; padding: 12px 4px; }

/* Übersicht */
.ov { display:grid; grid-template-columns: minmax(0,5fr) minmax(0,7fr); gap: var(--gap); margin-bottom: 26px; align-items:start; }
.ov .col { display:flex; flex-direction:column; gap: var(--gap); min-width:0; }
@media (max-width: 1000px) { .ov { grid-template-columns: 1fr; } .ov .col:last-child { order: -1; } }
.ovtop { display: flex; flex-direction: column; }
.page.scroller { min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
.page.scroller .bg { position: fixed; }
@media (max-height: 720px) and (min-width: 700px) { .ovtop { padding-bottom: 28px; } .ovtop > .ov { margin-bottom: 0; } }
.panel { padding: 16px 18px; }
.panel h3 { margin: 0 0 12px; font-size: 15px; font-weight: 700; display:flex; align-items:center; gap: 8px; color: var(--fg2); }
.panel h3 ha-icon { --mdc-icon-size: 18px; }
.panel h3 .go { margin-left:auto; font-size: 13px; color: var(--fg2); display:flex; align-items:center; gap:2px; }
.estats { display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
@media (max-width: 560px) { .estats { grid-template-columns: repeat(2, 1fr); } }
.estat { padding: 12px; border-radius: var(--r-s); background: var(--well); display:flex; flex-direction:column; gap: 4px; cursor:pointer; }
.estat .k { font-size: 12.5px; color: var(--fg2); font-weight: 600; display:flex; align-items:center; gap: 5px; }
.estat .k ha-icon { --mdc-icon-size: 16px; }
.estat .v { font-size: 22px; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.estat .s { font-size: 12px; color: var(--fg2); font-variant-numeric: tabular-nums; }
.estat.pv .k ha-icon { color: var(--amber); } .estat.grid .k ha-icon { color: var(--blue); } .estat.bat .k ha-icon { color: var(--green); } .estat.home .k ha-icon { color: var(--violet); }
.ring { --p: 0; width: 100%; height: 6px; border-radius: 3px; background: var(--well); overflow:hidden; }
.ring i { display:block; height:100%; width: calc(var(--p) * 1%); background: var(--green); border-radius: 3px; transition: width .6s; }
.clist { display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.cl { padding: 10px 12px; border-radius: var(--r-s); background: var(--well); display:flex; flex-direction:column; gap: 2px; cursor:pointer; }
.cl .n { font-size: 13px; font-weight: 650; color: var(--fg2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.cl .v { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.cl .v small { font-size: 13px; color: var(--fg2); font-weight: 600; }
.cl.heating .v { color: var(--heat); }
.rollo-all { display:grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rollo-all button { height: 64px; border-radius: var(--r-s); background: var(--well); display:flex; align-items:center; justify-content:center; gap: 8px; font-weight: 700; font-size: 15px; }
.rollo-all button:active { transform: scale(.96); }
.rooms { display:grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: var(--gap); }
.floor-t { grid-column: 1 / -1; margin: 8px 6px 0; font-size: 13px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--fg3); }
.room { padding: 14px; min-height: 108px; display:flex; flex-direction:column; gap: 8px; cursor:pointer; }
.room .rt { display:flex; align-items:center; gap: 10px; }
.room .rt .ico { width: 46px; height: 46px; }
.room .rn { font-weight: 700; font-size: 15.5px; }
.room .rs { color: var(--fg2); font-size: 13px; display:flex; gap: 10px; flex-wrap:wrap; margin-top:auto; font-variant-numeric: tabular-nums; }
.room .rs span { display:inline-flex; align-items:center; gap: 3px; }
.room .rs ha-icon { --mdc-icon-size: 15px; }
.room.lit .rt .ico { background: var(--amber); color: #fff; box-shadow: 0 0 20px -4px var(--amber-glow); }
.room.alert .rt .ico { background: var(--red); color: #fff; }
.room .lbtn { margin-left: auto; width: 46px; height: 46px; border-radius: 50%; display:grid; place-items:center; background: var(--well); }
.room .lbtn ha-icon { --mdc-icon-size: 22px; }

.cardhost { padding: 8px; overflow:hidden;
  --ha-card-background: transparent; --card-background-color: transparent; --ha-card-box-shadow: none;
  --ha-card-border-width: 0px; --ha-card-border-color: transparent; --ha-card-backdrop-filter: none;
  --primary-text-color: var(--fg); --secondary-text-color: var(--fg2); --ha-card-header-color: var(--fg);
  --ha-card-header-font-size: 17px; --divider-color: var(--edge2); }
.cardhost > * { background: transparent; }
/* Kachel dreht sich zum Infofenster */
.sheet.wide { width: 920px; }
.sheet .grid { margin-top: 2px; }
.rollo-ctl .dbtn { flex: 1 1 120px; justify-content: center; }
.cardhost { cursor: pointer; }
.cardhost.big { padding: 0; cursor: default; overflow: visible; }
.tile.icontap .ico { cursor: pointer; transition: transform .15s ease, box-shadow .15s ease; }
.tile.icontap .ico:active { transform: scale(.9); }
@media (hover: hover) { .tile.icontap .ico:hover { box-shadow: 0 0 0 3px var(--edge2), 0 0 0 1px var(--edge); } }
.sheet-bg.flip { background: transparent; animation: none; }
.sheet-bg.flip > .flip-dim { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(20,12,6,.38); pointer-events: none; }
.sheet-bg.flip > .sheet { position: relative; z-index: 1; }
.flip-ghost { position: fixed !important; margin: 0 !important; z-index: 2; pointer-events: none; transform-origin: 50% 50%; }
.sheet-bg.flipping .glass, .sheet-bg.flipping .sheet, .flip-ghost { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
.sheet-bg.flipping .flip-ghost { background: var(--glass-strong); }
.sheet-bg.flipping .sheet, .flip-ghost { backface-visibility: hidden; -webkit-backface-visibility: hidden; will-change: transform; }
/* Bearbeiten */
.editing .now-row, .editing .room .lbtn, .editing .rollo-all { pointer-events: none; opacity: .55; }
.ed { outline: 2px dashed color-mix(in srgb, var(--fg) 30%, transparent); outline: 2px dashed rgba(127,127,127,.5); outline-offset: -2px; }
.edcover { position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 4; border-radius: inherit; cursor: pointer; }
.edbar { position: absolute; top: 6px; right: 6px; z-index: 5; display: flex; gap: 4px; }
.edbar button { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: rgba(250,244,236,.95); color: #2b2118; box-shadow: 0 2px 8px -2px rgba(0,0,0,.35); }
.edbar button ha-icon { --mdc-icon-size: 17px; }
.edbar button.del { background: var(--red); color: #fff; }
.addtile { min-height: 96px; border: 2px dashed rgba(127,127,127,.55); border-radius: var(--r); display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--fg2); font-weight: 700; cursor: pointer; }
.addsec { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 16px; margin: 6px 0 24px; border: 2px dashed rgba(127,127,127,.55); border-radius: var(--r); color: var(--fg2); font-weight: 700; font-size: 15px; }
.sectools { display: inline-flex; gap: 6px; margin-left: 8px; }
.sectools .del, .chipbtn.del { background: rgba(229,72,77,.15); color: var(--red); }
.editbar { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 40; display: flex; gap: 8px; align-items: center; padding: 8px 8px 8px 16px; border-radius: 999px; background: rgba(250,244,236,.97); box-shadow: 0 16px 40px -12px rgba(0,0,0,.45); max-width: calc(100% - 24px); flex-wrap: wrap; }
.page.dark .editbar { background: rgba(44,32,25,.97); }
.eb-l { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; margin-right: 6px; }
.dbtn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 999px; background: var(--well); font-weight: 700; font-size: 14px; }
.dbtn ha-icon { --mdc-icon-size: 18px; }
.dbtn.primary { background: var(--teal); color: #fff; }
.dlg .dbody { display: flex; flex-direction: column; gap: 12px; }
.dfoot { display: flex; justify-content: flex-end; gap: 8px; padding-top: 4px; }
.fld { display: flex; flex-direction: column; gap: 5px; }
.fl { font-size: 13px; font-weight: 700; color: var(--fg2); }
.fh { font-size: 12px; color: var(--fg3); }
.inp { height: 42px; border-radius: 12px; border: 1px solid rgba(127,127,127,.3); background: var(--well); color: var(--fg); font: inherit; font-size: 15px; padding: 0 12px; width: 100%; }
select.inp { appearance: auto; }
textarea.inp.code { height: 180px; padding: 10px 12px; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12.5px; line-height: 1.45; resize: vertical; }
textarea.inp.code.big { height: 340px; }
.irow { display: flex; gap: 10px; align-items: center; }
.irow ha-icon { --mdc-icon-size: 28px; color: var(--fg2); }
.cbrow { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer; }
.cbrow input { width: 20px; height: 20px; accent-color: var(--teal); }
.dsec { font-size: 13px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: var(--fg3); margin-top: 6px; }
.adv summary { cursor: pointer; font-size: 13.5px; font-weight: 700; color: var(--fg2); margin-bottom: 8px; }
.picker { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
.plist { max-height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; border-radius: 12px; }
.prow { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 12px; cursor: pointer; }
.prow:hover, .prow:active { background: var(--well); }
.prow ha-state-icon { color: var(--fg2); }
.pt { min-width: 0; }
.pn { font-weight: 650; font-size: 14px; }
.pi { font-size: 12px; color: var(--fg2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.entf { display: flex; flex-direction: column; gap: 6px; }
.entv { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 8px 10px; border-radius: 12px; background: var(--well); }
.entv .pn { flex: 1; min-width: 120px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.chip { display: inline-flex; align-items: center; gap: 4px; padding: 5px 5px 5px 12px; border-radius: 999px; background: var(--well); font-size: 13.5px; font-weight: 600; }
.chip button { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; }
.chip ha-icon { --mdc-icon-size: 15px; }
.sheet-bg { position: fixed; top: var(--hdr, 0px); left: 0; right: 0; bottom: 0; z-index: 50; background: rgba(20,12,6,.38); display: flex; align-items: center; justify-content: center; padding: 16px; animation: fade .2s; }
@keyframes fade { from { opacity: 0; } }
.sheet > * { flex-shrink: 0; }
.sheet { width: 640px; max-width: 100%; max-height: 100%; overflow-y: auto; overscroll-behavior: contain; padding: 16px 18px 18px; border-radius: var(--r); background: rgba(250,244,236,.97); box-shadow: 0 24px 60px -20px rgba(0,0,0,.5), inset 0 1px 0 var(--edge); display: flex; flex-direction: column; gap: 12px; }
.page.dark .sheet { background: rgba(44,32,25,.97); }
.sh-head { display: flex; align-items: center; gap: 12px; }
/* Kopf mit Schließen-Knopf bleibt beim Scrollen im Fenster sichtbar */
.sheet > .sh-head { position: sticky; top: -16px; z-index: 3; margin: -16px -18px 0; padding: 16px 18px 8px; background: inherit; border-radius: var(--r) var(--r) 0 0; }
.sh-head .ico { background: var(--teal); color: #fff; }
.sh-title { flex: 1; min-width: 0; }
.sh-name { font-size: 19px; font-weight: 700; }
.sh-sub { font-size: 13px; color: var(--fg2); }
.sh-head .roundbtn { background: var(--well); }
.sh-runs { display: flex; flex-direction: column; gap: 6px; font-size: 13.5px; color: var(--fg2); }
.sh-run { display: flex; gap: 10px; padding: 10px 12px; border-radius: var(--r-s); background: var(--well); flex-wrap: wrap; }
.sh-run b { color: var(--fg); min-width: 92px; }
.sh-ct { font-size: 13px; font-weight: 700; color: var(--fg2); margin-bottom: -4px; }
.bars { display: flex; align-items: flex-end; gap: 6px; height: 130px; padding: 4px 0 0; }
.bar { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 3px; min-width: 0; }
.bar i { width: 100%; border-radius: 6px 6px 3px 3px; background: color-mix(in srgb, var(--teal) 55%, transparent); background: rgba(42,161,152,.55); }
.bar.today i { background: var(--teal); }
.bar span { font-size: 10px; color: var(--fg2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.bar b { font-size: 11px; font-weight: 600; color: var(--fg2); }
.bar.today b { color: var(--fg); }
.bar .pair { flex: 1; width: 100%; display: flex; align-items: flex-end; gap: 2px; min-height: 0; }
.bar .pair i { flex: 1; width: auto; border-radius: 5px 5px 2px 2px; opacity: .75; }
.bar.today .pair i { opacity: 1; }
.sh-legend { display: flex; gap: 14px; font-size: 12.5px; color: var(--fg2); font-weight: 600; margin-bottom: -6px; }
.sh-legend:empty { display: none; }
.sh-set { display: flex; align-items: center; gap: 6px; }
.sh-set .roundbtn { width: 38px; height: 38px; background: var(--well); }
.sh-setv { min-width: 56px; text-align: center; font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
.sh-line { width: 100%; }
.sh-line svg { width: 100%; height: auto; display: block; overflow: visible; }
.sh-line .gl { stroke: var(--fg3); stroke-width: .5; opacity: .5; }
.sh-line .tl { fill: var(--fg2); font-size: 11px; font-family: inherit; }
.sh-line .lc { fill: none; stroke: var(--heat); stroke-width: 2.2; }
.sh-line .ls { fill: none; stroke: var(--fg2); stroke-width: 1.4; stroke-dasharray: 5 4; }
.sh-line .hz { fill: var(--heat); opacity: .13; }
.sh-line .la { opacity: .12; stroke: none; fill: var(--heat); }
.sh-line .tl-bg { fill: var(--well); }
.sh-line .tl-on { fill: var(--teal); }
.sh-line .tl-na { fill: var(--fg3); opacity: .35; }
.sh-ctl { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sh-ctl .dbtn.big { padding: 14px 22px; font-size: 15px; }
.sh-ctl .slider.wide { flex: 1 1 100%; height: 46px; margin: 0; }
.sh-ctl .slider.wide .lbl { font-size: 14px; }
.sh-ctl .chips { flex: 1 1 100%; }
.chipbtn.sel { background: var(--teal); color: #fff; }
.sh-art { width: 100%; aspect-ratio: 16 / 9; max-height: 260px; border-radius: var(--r-s); background: var(--well) center / contain no-repeat; display: grid; place-items: center; color: var(--fg2); font-weight: 700; }
.sh-media { display: flex; gap: 10px; align-items: center; justify-content: center; flex: 1 1 100%; }
.sh-media .roundbtn { width: 48px; height: 48px; background: var(--well); }
.sh-media .roundbtn.main { width: 58px; height: 58px; background: var(--fg); color: var(--bg0); }
.sh-cam { width: 100%; border-radius: var(--r-s); display: block; background: #000; min-height: 180px; }
.irow input.range { flex: 1; accent-color: var(--teal); }
.sh-legend .lg-c { background: var(--heat); }
.sh-legend .lg-s { background: transparent; border: 1.5px dashed var(--fg2); box-sizing: border-box; }
.sh-legend .lg-h { background: var(--heat); opacity: .3; }
.bars.short { height: 100px; }
.sh-legend span { display: inline-flex; align-items: center; gap: 6px; }
.sh-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.foot { text-align:center; color: var(--fg3); font-size: 12px; margin-top: 30px; }
.pagein > * { animation: rise .7s cubic-bezier(.16,1,.3,1) backwards; }
.pagein > *:nth-child(2) { animation-delay: .05s; } .pagein > *:nth-child(3) { animation-delay: .1s; } .pagein > *:nth-child(4) { animation-delay: .15s; } .pagein > *:nth-child(n+5) { animation-delay: .2s; }

/* Kompakt für flache Bildschirme (Wandtablet), damit die Übersicht ohne Scrollen passt */
@media (max-height: 720px) and (min-width: 700px) {
  .wrap { padding-top: 10px; padding-bottom: 24px; }
  header { padding: 0 2px 8px; gap: 10px; }
  .hello h1 { font-size: 24px; }
  .hello .sub { margin-top: 2px; font-size: 13px; }
  .roundbtn { width: 38px; height: 38px; }
  .person { width: 28px; height: 28px; font-size: 12px; }
  nav { margin-bottom: 10px; padding: 4px; }
  nav button { padding: 7px 12px; font-size: 13.5px; }
  nav .pill { top: 4px; bottom: 4px; }
  .now-row { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-bottom: 10px; gap: 8px; padding-bottom: 2px; }
  .now-row::-webkit-scrollbar { display: none; }
  .cap { min-height: 44px; flex: 0 0 auto; padding: 5px 6px 5px 7px; }
  .cap .ci, .cap .cb { width: 38px; height: 38px; }
  .cap .t1 { font-size: 13px; } .cap .t2 { font-size: 11.5px; }
  .section { margin-bottom: 12px; }
  .sec-head { margin-bottom: 6px; }
  .sec-head h2 { font-size: 16px; }
  .grid { grid-template-columns: repeat(auto-fill, minmax(116px, 1fr)); gap: 10px; }
  .tile { min-height: 96px; padding: 10px 11px; gap: 4px; }
  .ico { width: 46px; height: 46px; }
  .ico ha-icon, .ico ha-state-icon { --mdc-icon-size: 24px; }
  .ico.logo { padding: 5px 8px; border-radius: 13px; }
  .media .ctl { gap: 4px; }
  .media .ctl .slider .lbl { padding: 0 8px; }
  .ico.logo img { height: 36px; }
  .tile .name { font-size: 14px; }
  .tile .state { font-size: 12px; }
  .btns button { height: 42px; }
  .tile.waste .top { display: none; }
  .wrow { font-size: 13px; }
  .wrows { gap: 3px; }
  .ov { gap: 10px; margin-bottom: 14px; }
  .ov .col { gap: 10px; }
  .panel { padding: 12px 14px; }
  .panel h3 { margin-bottom: 8px; font-size: 14px; }
  .estat { padding: 9px 10px; }
  .estat .v { font-size: 19px; }
  .weather { padding: 14px 16px; gap: 10px; }
  .weather .big { font-size: 38px; }
  /* leicht für schwache Tablets: keine Unschärfe, kein wanderndes Licht */
  .glass { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--glass-strong); }
  .glass::before, .sun { display: none; }
  .tile, .cap, .pagein > * { animation: none !important; transition: none; }
  .ov { grid-template-columns: minmax(0,5fr) minmax(0,7fr); }
  .ov .col:last-child { order: 0; }
  .ov .c-climate, .ov .c-rollo { display: none; }
  .weather .days { display: none; }
  .estats { grid-template-columns: repeat(4, 1fr); gap: 8px; }
}
@media (prefers-reduced-motion: reduce) { .sun { animation: none; } .pagein > *, .cap { animation: none !important; } .tile { transition: none; } }
@media (prefers-reduced-transparency: reduce) { .glass { -webkit-backdrop-filter:none; backdrop-filter:none; background: var(--glass-strong); } }
`;

// ---------------------------------------------------------------------------
// Kacheln
// ---------------------------------------------------------------------------
class Tile {
  constructor(card, item) {
    this.card = card;
    this.item = typeof item === 'string' ? { entity: item } : { ...item };
    this.id = this.item.entity;
    this.last = undefined;
    this.el = mk('div', 'tile glass');
  }
  get hass() { return this.card._hass; }
  s() { return this.hass && this.hass.states[this.id]; }
  name(s) { return this.item.name || nameOf(s, this.id); }
  icon(el, s) {
    // Eigenes Bild (z. B. Senderlogo) statt Symbol
    if (this.item.image) {
      if (el._ic && el._ic.tagName !== 'IMG') { el._ic.remove(); el._ic = null; }
      if (!el._ic) { el._ic = mk('img'); el._ic.alt = ''; el._ic.draggable = false; el.appendChild(el._ic); }
      if (el._ic.getAttribute('src') !== this.item.image) el._ic.setAttribute('src', this.item.image);
      el.classList.add('logo');
      return;
    }
    el.classList.remove('logo');
    // Eigenes Symbol, sonst das zustandsabhängige Symbol von HA
    const own = this.item.icon || (domainOf(this.id) === 'light' && !(s && s.attributes.icon) ? (s && s.state === 'on' ? 'mdi:lightbulb' : 'mdi:lightbulb-outline') : null);
    if (own) {
      if (el._ic && el._ic.tagName !== 'HA-ICON') { el._ic.remove(); el._ic = null; }
      if (!el._ic) { el._ic = mk('ha-icon'); el.appendChild(el._ic); }
      el._ic.setAttribute('icon', own);
    } else {
      if (el._ic && el._ic.tagName !== 'HA-STATE-ICON') { el._ic.remove(); el._ic = null; }
      if (!el._ic) { el._ic = document.createElement('ha-state-icon'); el.appendChild(el._ic); }
      el._ic.hass = this.hass; el._ic.stateObj = s;
    }
  }
  bindPress(el, tap) {
    // Tippen = Aktion, lange drücken oder Rechtsklick = Detailfenster
    let timer, long = false, sx = 0, sy = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.noprop')) return;
      long = false; sx = e.clientX; sy = e.clientY;
      timer = setTimeout(() => {
        if (this.card.editing) return;
        if (Date.now() - (this.card._scrollAt || 0) < 700) return; // beim Scrollen kein Detailfenster
        long = true; this.card.markOrigin(this.el); this.card.moreInfo(this.id);
      }, 520);
    });
    const cancel = () => clearTimeout(timer);
    el.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) cancel(); });
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); if (!long) { this.card.markOrigin(this.el); this.card.moreInfo(this.id); } long = true; });
    if (this.iconTap) el.classList.add('icontap');
    el.addEventListener('click', (e) => {
      if (this.card.editing) return;
      if (e.target.closest('.noprop')) return;
      if (long) { long = false; return; }
      this.card.markOrigin(this.el);
      // Schaltbare Kacheln: Symbol schaltet, der Rest dreht die Kachel zum Infofenster
      if (this.iconTap && this.card.config.icon_tap !== false && !e.target.closest('.ico')) { this.card.moreInfo(this.id); return; }
      tap(e);
    });
  }
  flash() { this.el.classList.remove('flash'); void this.el.offsetWidth; this.el.classList.add('flash'); }
  call(domain, service, data = {}) {
    return this.hass.callService(domain, service, { entity_id: this.id, ...data }).catch((err) => this.card.toast(`Fehler: ${err.message || err}`));
  }
  update() {
    const s = this.s();
    if (s === this.last) return;
    this.last = s;
    this.render(s);
  }
  render() {}
}

class GenericTile extends Tile {
  constructor(card, item) {
    super(card, item);
    const top = mk('div', 'top');
    this.ico = mk('div', 'ico');
    this.val = mk('div', 'val');
    top.append(this.ico, this.val);
    this.nm = mk('div', 'name');
    this.st = mk('div', 'state');
    this.el.append(top, this.nm, this.st);
    this.bindPress(this.el, () => this.tap());
  }
  tap() { this.card.moreInfo(this.id); }
  stateText(s) {
    if (!s) return 'fehlt';
    const map = this.item.states;
    if (map && map[s.state] != null) return String(map[s.state]);
    const d = domainOf(this.id);
    if (d === 'update' && (s.state === 'on' || s.state === 'off')) {
      return s.state === 'on' ? ['Update verfügbar', s.attributes.latest_version].filter(Boolean).join(' · ') : 'Aktuell';
    }
    if (STATE_DE[s.state] && d !== 'sensor') return STATE_DE[s.state];
    if (s.attributes.device_class === 'timestamp' && ok(s)) {
      const at = new Date(s.state);
      if (!isNaN(at)) return this.card.when(at);
    }
    let t = null;
    if (this.hass.formatEntityState) { try { t = this.hass.formatEntityState(s); } catch { /* weiter */ } }
    if (t && t !== s.state) return t;
    return STATE_DE[s.state] || SENSOR_DE[String(s.state).toLowerCase()] || t || s.state;
  }
  isOn(s) {
    if (!s) return false;
    if (this.item.on_state != null) return hitState(this.item.on_state, s.state);
    return ['on', 'open', 'playing', 'home', 'unlocked', 'cleaning'].includes(s.state);
  }
  render(s) {
    this.icon(this.ico, s);
    this.nm.textContent = this.name(s);
    this.st.textContent = this.stateText(s);
    this.el.classList.toggle('na', !ok(s));
    const alert = !!(s && this.item.alert_state != null && hitState(this.item.alert_state, s.state));
    this.el.classList.toggle('alert', alert);
    this.el.classList.toggle('on', !alert && this.isOn(s));
  }
}

class ToggleTile extends GenericTile {
  get iconTap() { return true; }
  constructor(card, item) { super(card, item); this.el.classList.add('switch'); }
  tap() {
    const s = this.s(); if (!ok(s)) return;
    const d = domainOf(this.id);
    if (d === 'lock') {
      if (s.state === 'locked' && !this.card.confirm(this, 'Nochmal tippen zum Aufschließen')) return;
      return this.call('lock', s.state === 'locked' ? 'unlock' : 'lock');
    }
    this.flash();
    this.call('homeassistant', 'toggle');
  }
  render(s) {
    super.render(s);
    const d = domainOf(this.id);
    if (d === 'fan' && s && s.state === 'on' && s.attributes.percentage != null) this.val.textContent = `${s.attributes.percentage} %`;
    else this.val.textContent = '';
    const p = this.item.power && this.hass.states[this.item.power];
    if (p && ok(p)) this.val.textContent = fmtPower(powerW(p));
  }
}

class LightTile extends GenericTile {
  get iconTap() { return true; }
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('light');
    this.slider = new Slider((v, final) => this.setBri(v, final), 'mdi:brightness-6');
    this.el.appendChild(this.slider.el);
  }
  dimmable(s) {
    const m = (s && s.attributes.supported_color_modes) || [];
    return m.some((x) => x !== 'onoff');
  }
  tap() { const s = this.s(); if (!ok(s)) return; this.flash(); this.call('light', 'toggle'); }
  setBri(v, final) {
    if (v <= 0) { if (final) this.call('light', 'turn_off'); return; }
    this.call('light', 'turn_on', { brightness_pct: Math.max(1, Math.round(v)) });
  }
  render(s) {
    super.render(s);
    const on = s && s.state === 'on';
    const pct = on && s.attributes.brightness != null ? Math.round((s.attributes.brightness / 255) * 100) : on ? 100 : 0;
    this.slider.el.style.display = this.dimmable(s) && ok(s) ? '' : 'none';
    this.slider.set(pct, on ? `${pct} %` : 'Aus');
    this.val.textContent = '';
    const rgb = on && s.attributes.rgb_color;
    const lum = rgb ? (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 : 1;
    if (rgb && lum < 0.72) {
      this.el.style.setProperty('--tint', `rgb(${rgb.join(',')})`);
      this.el.style.setProperty('--glow', `rgba(${rgb.join(',')},.5)`);
    } else { this.el.style.removeProperty('--tint'); this.el.style.removeProperty('--glow'); }
    this.st.textContent = on ? (this.dimmable(s) ? `An · ${pct} %` : 'An') : this.stateText(s);
  }
}

class Slider {
  constructor(onChange, icon) {
    this.el = mk('div', 'slider noprop');
    this.fill = mk('div', 'fill');
    this.lbl = mk('div', 'lbl');
    if (icon) { const i = mk('ha-icon'); i.setAttribute('icon', icon); this.lbl.appendChild(i); }
    this.txt = mk('span');
    this.lbl.appendChild(this.txt);
    this.el.append(this.fill, this.lbl);
    this.drag = false;
    const send = throttle((v) => onChange(v, false), 350);
    const at = (e) => {
      const r = this.el.getBoundingClientRect();
      return Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    };
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.drag = true; this.el.classList.add('drag');
      this.el.setPointerCapture(e.pointerId);
      const v = at(e); this.show(v); send(v);
    });
    this.el.addEventListener('pointermove', (e) => { if (!this.drag) return; const v = at(e); this.show(v); send(v); });
    const end = (e) => {
      if (!this.drag) return;
      this.drag = false; this.el.classList.remove('drag');
      const v = at(e); this.show(v); onChange(v, true);
      this.hold = Date.now() + 1500; // kurz keine Rückmeldung aus HA übernehmen
    };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', () => { this.drag = false; this.el.classList.remove('drag'); });
    this.el.addEventListener('click', (e) => e.stopPropagation());
  }
  show(v) { this.fill.style.width = `${v}%`; this.txt.textContent = `${Math.round(v)} %`; }
  set(v, label) {
    if (this.drag || (this.hold && Date.now() < this.hold)) return;
    this.fill.style.width = `${v}%`; this.txt.textContent = label;
  }
}

class SensorTile extends GenericTile {
  tap() {
    if (this.item.clients) return this.card.clientsSheet(this.item, this.id);
    const kind = this.item.sheet;
    const e = this.card.config.overview && this.card.config.overview.energy;
    if (kind && e) this.card.energySheet(kind, e, this.id);
    else this.card.moreInfo(this.id);
  }
  render(s) {
    super.render(s);
    const n = num(s);
    const unit = this.item.unit || (s && s.attributes.unit_of_measurement);
    if (this.item.on_state == null) this.el.classList.remove('on');
    if (n !== null && unit) {
      // Geldbeträge immer mit 2 Nachkommastellen
      const dp = this.item.digits ?? s.attributes.display_precision ?? (['€', 'EUR', '$', 'CHF'].includes(unit) ? 2 : undefined);
      let txt;
      if (unit === 'W' || unit === 'kW') txt = fmtPower(unit === 'kW' ? n * 1000 : n);
      else txt = `${fmtNum(n, dp)} ${unit}`;
      this.st.textContent = '';
      this.val.textContent = '';
      this.st.innerHTML = '';
      const b = mk('span', null, txt);
      b.style.cssText = 'font-size:22px;font-weight:700;color:var(--fg);letter-spacing:-.02em';
      this.st.appendChild(b);
    }
    if (this.item.alert_above != null && n !== null) this.el.classList.toggle('alert', n > this.item.alert_above);
  }
}

class BinaryTile extends GenericTile {
  render(s) {
    super.render(s);
    const dc = this.item.device_class || (s && s.attributes.device_class) || '';
    const t = BIN[dc];
    const on = s && s.state === 'on';
    if (ok(s) && t) this.st.textContent = on ? t[0] : t[1];
    else if (ok(s)) this.st.textContent = on ? 'An' : 'Aus';
    const alarm = on && (t ? t[2] : false) && !this.item.no_alert;
    this.el.classList.toggle('alert', !!alarm);
    this.el.classList.toggle('on', on && !alarm);
  }
}

class ActionTile extends GenericTile {
  get iconTap() { return true; }
  tap() {
    const d = domainOf(this.id);
    this.flash();
    const svc = { script: ['script', 'turn_on'], scene: ['scene', 'turn_on'], button: ['button', 'press'], input_button: ['input_button', 'press'], automation: ['automation', 'trigger'] }[d];
    if (svc) this.call(svc[0], svc[1]);
    this.st.textContent = 'Ausgelöst ✓';
    setTimeout(() => { this.last = undefined; this.update(); }, 1600);
  }
  render(s) {
    super.render(s);
    const d = domainOf(this.id);
    this.st.textContent = d === 'script' && s && s.state === 'on' ? 'Läuft …' : this.item.hint || (this.card.config.icon_tap !== false ? 'Symbol tippen zum Starten' : 'Tippen zum Starten');
    this.el.classList.toggle('on', d === 'script' && s && s.state === 'on');
  }
}

// Rollos über Skripte: auf / halb / zu
class RolloTile extends Tile {
  constructor(card, item) {
    super(card, item);
    this.id = item.up || item.down;
    this.el.classList.add('rollo');
    const top = mk('div', 'top');
    this.ico = mk('div', 'ico');
    const i = mk('ha-icon'); i.setAttribute('icon', item.icon || 'mdi:roller-shade'); this.ico.appendChild(i);
    this.val = mk('div', 'val');
    top.append(this.ico, this.val);
    this.nm = mk('div', 'name', item.name || 'Rollo');
    const btns = mk('div', 'btns noprop');
    const b = (icon, ent, label) => {
      if (!ent) return;
      const x = mk('button'); x.title = label; x.setAttribute('aria-label', label);
      const ic = mk('ha-icon'); ic.setAttribute('icon', icon); x.appendChild(ic);
      x.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hass.callService('script', 'turn_on', { entity_id: ent }).catch((err) => this.card.toast(`Fehler: ${err.message || err}`));
        this.flash();
        this.val.textContent = label;
        setTimeout(() => { this.last = undefined; this.update(); }, 2500);
      });
      btns.appendChild(x);
    };
    b('mdi:arrow-up', item.up, 'Auf'); b('mdi:arrow-collapse-vertical', item.half, 'Halb'); b('mdi:arrow-down', item.down, 'Zu');
    this.el.append(top, this.nm, btns);
    this.bindPress(this.el, () => this.card.rolloSheet(item));
    this.ents = [item.up, item.half, item.down].filter(Boolean);
  }
  update() {
    const sig = this.ents.map((e) => this.hass.states[e]).join();
    const st = this.ents.map((e) => this.hass.states[e]);
    if (this.lastSt && st.every((x, i) => x === this.lastSt[i])) return;
    this.lastSt = st;
    const running = st.some((x) => x && x.state === 'on');
    this.el.classList.toggle('on', running);
    this.val.textContent = running ? 'fährt …' : '';
    void sig;
  }
}

class CoverTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('cover');
    const btns = mk('div', 'btns noprop');
    const b = (icon, svc, label) => {
      const x = mk('button'); x.title = label;
      const ic = mk('ha-icon'); ic.setAttribute('icon', icon); x.appendChild(ic);
      x.addEventListener('click', (e) => { e.stopPropagation(); this.flash(); this.call('cover', svc); });
      btns.appendChild(x); return x;
    };
    this.bUp = b('mdi:arrow-up', 'open_cover', 'Öffnen'); this.bStop = b('mdi:stop', 'stop_cover', 'Stopp'); this.bDown = b('mdi:arrow-down', 'close_cover', 'Schließen');
    this.el.appendChild(btns);
  }
  update() {
    const st = [this.s(), this.item.status && this.hass.states[this.item.status]];
    if (this.lastSt && st[0] === this.lastSt[0] && st[1] === this.lastSt[1] && this.last !== undefined) return;
    this.lastSt = st; this.last = st[0];
    this.render(st[0]);
  }
  render(s) {
    super.render(s);
    const pos = s && s.attributes.current_position;
    this.val.textContent = pos != null ? `${pos} %` : '';
    const sf = (s && s.attributes.supported_features) || 0;
    this.bStop.style.display = sf & 4 ? '' : 'none';
    const stat = this.item.status && this.hass.states[this.item.status];
    if (!ok(s)) this.st.textContent = `Tor offline${stat && ok(stat) ? ` · ${stat.state}` : ''}`;
    else if (stat && ok(stat)) this.st.textContent = `${STATE_DE[s.state] || s.state} · ${stat.state}`;
    this.el.querySelectorAll('.btns button').forEach((b) => { b.disabled = !ok(s); b.style.opacity = ok(s) ? '' : '.4'; });
    const open = s && ['open', 'opening'].includes(s.state);
    const dc = s && s.attributes.device_class;
    this.el.classList.toggle('on', false);
    this.el.classList.toggle('alert', !!(open && dc === 'garage' && !this.item.no_alert));
    this.bUp.classList.toggle('act', s && s.state === 'opening');
    this.bDown.classList.toggle('act', s && s.state === 'closing');
  }
}

class ClimateTile extends GenericTile {
  tap() { this.card.climateSheet(this.id, this.item.name); }
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('climate', 'w2');
    this.st.remove();
    this.temps = mk('div', 'temps');
    this.cur = mk('div', 'cur');
    const set = mk('div', 'set noprop');
    const minus = mk('button'); const mi = mk('ha-icon'); mi.setAttribute('icon', 'mdi:minus'); minus.appendChild(mi);
    const plus = mk('button'); const pi = mk('ha-icon'); pi.setAttribute('icon', 'mdi:plus'); plus.appendChild(pi);
    this.t = mk('div', 't');
    set.append(minus, this.t, plus);
    this.temps.append(this.cur, set);
    this.el.appendChild(this.temps);
    this.nm.style.marginTop = '8px';
    this.pending = null;
    const send = debounce(() => {
      if (this.pending == null) return;
      this.call('climate', 'set_temperature', { temperature: this.pending });
      this.hold = Date.now() + 4000;
    }, 900);
    const step = (dir) => (e) => {
      e.stopPropagation();
      const s = this.s(); if (!ok(s)) return;
      const stp = s.attributes.target_temp_step || (s.attributes.temperature_unit === '°F' ? 1 : 0.5);
      const base = this.pending ?? s.attributes.temperature;
      if (base == null) return;
      const v = Math.min(s.attributes.max_temp ?? 35, Math.max(s.attributes.min_temp ?? 5, Math.round((base + dir * stp) * 10) / 10));
      this.pending = v; this.t.textContent = `${fmtNum(v, 1)}°`;
      send();
    };
    minus.addEventListener('click', step(-1));
    plus.addEventListener('click', step(1));
  }
  render(s) {
    this.icon(this.ico, s);
    this.nm.textContent = this.name(s);
    this.el.classList.toggle('na', !ok(s));
    const a = s ? s.attributes : {};
    const cur = a.current_temperature;
    this.cur.innerHTML = '';
    this.cur.append(cur != null ? fmtNum(cur, 1) : '–', mk('small', null, '°C'));
    if (!(this.hold && Date.now() < this.hold)) this.pending = null;
    const target = this.pending ?? a.temperature;
    this.t.textContent = target != null ? `${fmtNum(target, 1)}°` : '–';
    const act = a.hvac_action;
    this.val.textContent = !ok(s) ? STATE_DE[s ? s.state : 'unknown'] : act ? HVAC_ACTION[act] || act : STATE_DE[s.state] || s.state;
    this.el.classList.toggle('heating', act === 'heating' || act === 'preheating');
    this.el.classList.toggle('cooling', act === 'cooling');
    this.el.classList.toggle('on', act === 'heating' || act === 'cooling' || act === 'preheating');
  }
}

class MediaTile extends Tile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('media', 'w2');
    this.art = mk('div', 'art');
    const row = mk('div', 'row');
    this.cover = mk('div', 'cover');
    this.coverIcon = mk('div');
    this.cover.appendChild(this.coverIcon);
    const txt = mk('div', 'txt');
    this.title = mk('div', 'title'); this.artist = mk('div', 'artist');
    txt.append(this.title, this.artist);
    this.pwr = mk('button', 'roundbtn noprop');
    const pi = mk('ha-icon'); pi.setAttribute('icon', 'mdi:power'); this.pwr.appendChild(pi);
    this.pwr.style.cssText = 'width:46px;height:46px;background:var(--well)';
    row.append(this.cover, txt, this.pwr);
    const ctl = mk('div', 'ctl noprop');
    this.ctl = ctl;
    const b = (icon, svc, cls) => {
      const x = mk('button', cls); const ic = mk('ha-icon'); ic.setAttribute('icon', icon); x.appendChild(ic);
      x.addEventListener('click', (e) => { e.stopPropagation(); this.call('media_player', svc); });
      ctl.appendChild(x); return x;
    };
    this.bPrev = b('mdi:skip-previous', 'media_previous_track');
    this.bPlay = b('mdi:play', 'media_play_pause', 'main');
    this.bNext = b('mdi:skip-next', 'media_next_track');
    this.vol = new Slider((v) => this.call('media_player', 'volume_set', { volume_level: Math.round(v) / 100 }), 'mdi:volume-high');
    ctl.appendChild(this.vol.el);
    this.pwr.addEventListener('click', (e) => { e.stopPropagation(); const s = this.s(); this.call('media_player', s && s.state === 'off' ? 'turn_on' : 'turn_off'); });
    this.el.append(this.art, row, ctl);
    this.bindPress(this.el, () => this.card.moreInfo(this.id));
  }
  render(s) {
    const a = s ? s.attributes : {};
    const on = s && !['off', 'unavailable', 'unknown', 'standby'].includes(s.state);
    // Fernseher (webOS u. a.) sind im Standby oft "nicht erreichbar": als "Aus" zeigen
    const tvOff = !!s && s.state === 'unavailable' && (this.item.unavailable_off ?? a.device_class === 'tv');
    this.el.classList.toggle('na', !ok(s) && !tvOff);
    this.el.classList.toggle('on', s && s.state === 'playing');
    this.title.textContent = on && a.media_title ? a.media_title : this.item.name || nameOf(s, this.id);
    this.artist.textContent = on ? [a.media_artist || a.app_name || a.source, a.media_title ? this.item.name || nameOf(s, this.id) : STATE_DE[s.state] || s.state].filter(Boolean).join(' · ') : tvOff ? 'Aus' : STATE_DE[s ? s.state : 'unknown'];
    const pic = on && a.entity_picture;
    this.cover.style.backgroundImage = pic ? `url("${pic}")` : '';
    this.art.style.backgroundImage = pic ? `url("${pic}")` : '';
    this.art.classList.toggle('show', !!pic);
    this.coverIcon.innerHTML = '';
    if (!pic) { const i = mk('ha-icon'); i.setAttribute('icon', this.item.icon || (a.device_class === 'tv' ? 'mdi:television' : 'mdi:speaker')); this.coverIcon.appendChild(i); }
    this.ctl.style.visibility = on ? 'visible' : 'hidden';
    this.bPlay.querySelector('ha-icon').setAttribute('icon', s && s.state === 'playing' ? 'mdi:pause' : 'mdi:play');
    const sup = a.supported_features || 0;
    this.bPrev.style.display = sup & 16 ? '' : 'none';
    this.bNext.style.display = sup & 32 ? '' : 'none';
    this.bPlay.style.display = sup & (1 | 16384) ? '' : 'none';
    this.vol.el.style.display = sup & 4 && on ? '' : 'none';
    if (a.volume_level != null) this.vol.set(a.volume_level * 100, `${Math.round(a.volume_level * 100)} %`);
    this.pwr.style.display = sup & (128 | 256) && !tvOff ? '' : 'none';
  }
}

class CameraTile extends Tile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('camera', item.wide === false ? 'x' : 'w2');
    this.img = mk('img'); this.img.alt = '';
    this.cap = mk('div', 'cap glass');
    this.el.append(this.img, this.cap);
    this.bindPress(this.el, () => this.card.moreInfo(this.id));
  }
  refresh() {
    const s = this.s();
    if (!s || !s.attributes.access_token) return;
    this.img.src = `/api/camera_proxy/${this.id}?token=${s.attributes.access_token}&t=${Date.now()}`;
  }
  render(s) { this.cap.textContent = this.item.name || nameOf(s, this.id); this.el.classList.toggle('na', !ok(s)); if (!this.img.src) this.refresh(); }
}

// Haushaltsgerät: läuft seit … / fertig seit … / aus, dazu Leistung und Energie heute
class ApplianceTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('appliance');
    this.extra = [item.power, item.done, item.energy].filter(Boolean);
    this.timer = setInterval(() => { if (this.el.isConnected) { this.last = undefined; this.update(); } }, 30000);
  }
  tap() {
    if (this.item.energy || this.item.power) this.card.applianceSheet(this.item);
    else this.card.moreInfo(this.id);
  }
  update() {
    const st = [this.s(), ...this.extra.map((e) => this.hass.states[e])];
    if (this.lastSt && st.every((x, i) => x === this.lastSt[i]) && this.last !== undefined) return;
    this.lastSt = st; this.last = st[0];
    this.render(st[0]);
  }
  render(s) {
    const H = this.hass; const it = this.item;
    this.icon(this.ico, s);
    this.nm.textContent = this.name(s);
    this.el.classList.toggle('na', !ok(s));
    const run = s && ['on', 'running', 'run'].includes(String(s.state).toLowerCase());
    const done = it.done && H.states[it.done] && H.states[it.done].state === 'on';
    const p = it.power && H.states[it.power];
    const e = it.energy && H.states[it.energy];
    const pw = p ? powerW(p) : null;
    let txt;
    if (!ok(s)) txt = STATE_DE[s ? s.state : 'unknown'];
    const doneAt = done ? this.card.changedAt(it.done) : null;
    const fresh = done && doneAt && Date.now() - doneAt.getTime() < (it.done_hours ?? 12) * 3600000;
    if (!ok(s)) txt = STATE_DE[s ? s.state : 'unknown'];
    else if (run) txt = `Läuft seit ${this.card.since(s)}`;
    else if (fresh) txt = `Fertig seit ${this.card.since(H.states[it.done])}`;
    else if (done && doneAt) txt = `Aus · fertig ${this.card.when(doneAt)}`;
    else if (s.state === 'off') {
      const at = this.card.changedAt(this.id);
      txt = at && Date.now() - at.getTime() < 7 * 86400000 ? `Aus seit ${this.card.when(at)}` : 'Aus';
    } else txt = STATE_DE[s.state] || s.state;
    this.st.textContent = txt;
    this.val.textContent = run && pw !== null && pw > 1 ? fmtPower(pw) : num(e) !== null && num(e) >= 0.01 ? `${fmtNum(num(e), 2)} kWh heute` : '';
    this.el.classList.toggle('on', !!run);
    this.el.classList.toggle('done', !run && !!fresh);
    this.el.style.setProperty('--tint', run ? 'var(--teal)' : 'var(--green)');
    this.el.style.setProperty('--glow', run ? 'rgba(42,161,152,.45)' : 'rgba(48,164,108,.45)');
  }
}

// Tage bis zur nächsten Abholung: Datums-Attribute (Waste Collection Schedule), daysTo oder Text
function wasteDays(s) {
  if (!s) return null;
  const a = s.attributes || {};
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dates = Object.keys(a).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .map((k) => { const [y, m, d] = k.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - today) / 86400000); })
    .filter((d) => d >= 0);
  if (dates.length) return Math.min(...dates);
  if (a.daysTo !== undefined && !isNaN(Number(a.daysTo))) return Number(a.daysTo);
  const t = String(s.state).toLowerCase();
  if (t.includes('heute')) return 0;
  if (t.includes('morgen')) return 1;
  const m = t.match(/in (\d+) tag/);
  return m ? Number(m[1]) : null;
}
const wasteText = (d) => (d === null ? '–' : d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`);
const wasteColor = (name) => {
  const n = name.toLowerCase();
  if (n.includes('bio')) return '#8a5a2b';
  if (n.includes('papier') || n.includes('blau')) return '#2f6fd6';
  if (n.includes('gelb') || n.includes('wertstoff')) return '#e8b500';
  return '#6b6f76';
};

class WasteTile extends Tile {
  constructor(card, item) {
    super(card, item);
    this.list = (item.entities || []).map((x) => (typeof x === 'string' ? { entity: x } : x));
    this.id = this.list.length ? this.list[0].entity : undefined;
    this.el.classList.add('waste', 'w2');
    const top = mk('div', 'top');
    this.ico = mk('div', 'ico');
    const i = mk('ha-icon'); i.setAttribute('icon', item.icon || 'mdi:trash-can-outline'); this.ico.appendChild(i);
    this.val = mk('div', 'val');
    top.append(this.ico, this.val);
    this.rows = mk('div', 'wrows');
    this.nm = mk('div', 'name', item.name || 'Müll');
    this.el.append(top, this.rows, this.nm);
    this.bindPress(this.el, () => this.card.moreInfo(this.id));
  }
  update() {
    const st = this.list.map((x) => this.hass.states[x.entity]);
    if (this.lastSt && st.every((x, i) => x === this.lastSt[i]) && this.day === new Date().getDate()) return;
    this.lastSt = st; this.day = new Date().getDate();
    const maxD = this.item.show_days;
    const rows = this.list.map((x, i) => ({ ...x, s: st[i], d: wasteDays(st[i]) }))
      .filter((r) => maxD == null || (r.d !== null && r.d <= maxD))
      .sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
    this.el.style.display = rows.length || this.item.hide_empty === false || this.card.editing ? '' : 'none';
    if (!rows.length && this.item.hide_empty === false) { this.rows.innerHTML = ''; this.rows.appendChild(mk('div', 'wrow', 'Keine Abholung in Sicht')); }
    this.rows.innerHTML = '';
    for (const r of rows) {
      const name = r.name || nameOf(r.s, r.entity);
      const row = mk('div', `wrow${r.d !== null && r.d <= 1 ? ' soon' : ''}`);
      const dot = mk('i'); dot.style.background = r.color || wasteColor(name);
      row.append(dot, mk('span', 'wn', name), mk('span', 'wd', wasteText(r.d)));
      row.addEventListener('click', (e) => { e.stopPropagation(); this.card.moreInfo(r.entity); });
      this.rows.appendChild(row);
    }
    const soon = rows.filter((r) => r.d !== null && r.d <= 1);
    this.el.classList.toggle('on', soon.length > 0);
    this.val.textContent = soon.length ? (soon[0].d === 0 ? 'Heute raus!' : 'Heute Abend raus') : '';
  }
}

class SelectTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.sel = mk('select', 'noprop');
    this.sel.style.cssText = 'margin-top:4px;height:36px;border-radius:12px;border:0;background:var(--well);color:var(--fg);font:inherit;font-weight:600;padding:0 10px';
    this.sel.addEventListener('change', () => {
      const d = domainOf(this.id);
      this.call(d, 'select_option', { option: this.sel.value });
    });
    this.sel.addEventListener('click', (e) => e.stopPropagation());
    this.el.appendChild(this.sel);
  }
  render(s) {
    super.render(s);
    this.el.classList.remove('on');
    const opts = (s && s.attributes.options) || [];
    if (this.sel._opts !== opts.join('|')) {
      this.sel.innerHTML = '';
      opts.forEach((o) => { const x = mk('option', null, o); x.value = o; this.sel.appendChild(x); });
      this.sel._opts = opts.join('|');
    }
    if (s) this.sel.value = s.state;
  }
}

// Zahl (number / input_number), z. B. Sollwerte der Zentralheizung: Wert groß, −/+ in Schritten von `step`
class NumberTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('climate', 'number', 'w2');
    this.st.remove();
    this.temps = mk('div', 'temps');
    this.cur = mk('div', 'cur');
    const set = mk('div', 'set noprop');
    const minus = mk('button'); const mi = mk('ha-icon'); mi.setAttribute('icon', 'mdi:minus'); minus.appendChild(mi);
    const plus = mk('button'); const pi = mk('ha-icon'); pi.setAttribute('icon', 'mdi:plus'); plus.appendChild(pi);
    set.append(minus, plus);
    this.temps.append(this.cur, set);
    this.el.appendChild(this.temps);
    this.nm.style.marginTop = '8px';
    this.pending = null;
    const send = debounce(() => {
      if (this.pending == null) return;
      this.call(domainOf(this.id), 'set_value', { value: this.pending });
      this.hold = Date.now() + 4000;
    }, 900);
    const step = (dir) => (e) => {
      e.stopPropagation();
      const s = this.s(); if (!ok(s)) return;
      const a = s.attributes;
      const stp = Number(this.item.step ?? a.step ?? 1) || 1;
      const base = this.pending ?? num(s);
      if (base == null) return;
      const v = Math.min(a.max ?? 100, Math.max(a.min ?? 0, Math.round((base + dir * stp) * 100) / 100));
      this.pending = v; this.show(v, s);
      send();
    };
    minus.addEventListener('click', step(-1));
    plus.addEventListener('click', step(1));
  }
  show(v, s) {
    const unit = this.item.unit || (s && s.attributes.unit_of_measurement) || '';
    const dp = String((s && s.attributes.step) ?? 1).includes('.') ? 1 : 0;
    this.cur.innerHTML = '';
    this.cur.append(v != null ? fmtNum(v, dp) : '–', mk('small', null, unit));
  }
  render(s) {
    this.icon(this.ico, s);
    this.nm.textContent = this.name(s);
    this.el.classList.toggle('na', !ok(s));
    if (!(this.hold && Date.now() < this.hold)) this.pending = null;
    this.show(this.pending ?? num(s), s);
    this.val.textContent = ok(s) ? '' : STATE_DE[s ? s.state : 'unknown'];
  }
}

// Fremde Lovelace-Karte im Glasrahmen
// Themes (z. B. über card-mod) legen oft eigene Unschärfe, Muster oder Animation auf ha-card.
// Im Glasrahmen wirkt das wie eine aufgelegte Scheibe, deshalb dort abschalten.
const glassifyCard = (inner) => {
  const fix = () => {
    const sr = inner && inner.shadowRoot;
    if (!sr || sr.querySelector('style[data-glas]')) return;
    const st = document.createElement('style'); st.setAttribute('data-glas', '');
    st.textContent = 'ha-card { background: transparent !important; background-image: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; box-shadow: none !important; border: 0 !important; animation: none !important; filter: none !important; }';
    sr.appendChild(st);
  };
  [0, 300, 1500, 5000].forEach((t) => setTimeout(fix, t));
};

class CardHost extends Tile {
  constructor(card, item) {
    super(card, item);
    this.el = mk('div', `glass cardhost ${item.wide === false ? '' : 'wfull'}`);
    this.inner = null;
    this.bindFlip();
    this.ready = (async () => {
      try {
        const helpers = await window.loadCardHelpers();
        this.inner = helpers.createCardElement(item.card);
        if (this.hass) this.inner.hass = this.hass;
        this.el.appendChild(this.inner);
        // Themes (z. B. über card-mod) legen oft eigene Unschärfe, Muster oder Animation auf ha-card.
        // Im Glasrahmen wirkt das wie eine aufgelegte Scheibe, deshalb hier abschalten.
        glassifyCard(this.inner);
      } catch (e) { this.el.textContent = `Karte konnte nicht geladen werden: ${e.message || e}`; }
    })();
  }
  update() { if (this.inner && this.inner.hass !== this.hass) this.inner.hass = this.hass; }
  bindFlip() {
    this.el.addEventListener('click', (e) => {
      if (this.card.editing || this.card.config.card_tap === false) return;
      // Bedienelemente der Karte selbst (Legende, Links, Knöpfe) behalten ihre Funktion
      const own = e.composedPath().some((n) => n === this.el ? false : n.nodeType === 1 && (
        /^(A|BUTTON|INPUT|SELECT|TEXTAREA|HA-ICON-BUTTON|HA-BUTTON|MWC-BUTTON|HA-SWITCH|HA-SLIDER)$/.test(n.tagName)
        || (n.getAttribute && n.getAttribute('role') === 'button')
        || (n.classList && [...n.classList].some((c) => /legend/i.test(c)))));
      if (own) return;
      this.card.markOrigin(this.el);
      this.card.cardSheet(this.item);
    });
  }
}

// Lüftung / Luftentfeuchter (z. B. Bayernlüfter): Raumfeuchte groß, Stufe, Entfeuchtung pro Tag
// device: '<id>' füllt die Sensoren eines Bayernlüfters automatisch (sensor.<id>_humidity_out_rel …)
const ventKeys = (it) => {
  const dv = it.device ? String(it.device).toLowerCase() : null;
  const sn = (k) => (dv ? `sensor.${dv}_${k}` : null);
  return {
    fan: it.entity || (dv ? `fan.${dv}_fan` : null),
    humidity: it.humidity || sn('humidity_out_rel'), temperature: it.temperature || sn('temp_out'),
    abs: it.abs || sn('humidity_out_abs'), supply_abs: it.supply_abs || sn('humidity_in_abs'),
    outdoor: it.outdoor || sn('temp_fresh'), transport: it.transport || sn('humidity_transport'),
    efficiency: it.efficiency || sn('efficiency'), mode: it.mode || sn('systemmode'),
    frost: it.frost || (dv ? `binary_sensor.${dv}_frostschutzaktiv` : null), defrost: it.defrost || (dv ? `binary_sensor.${dv}_abtaumode` : null),
  };
};
const fmtLitres = (g) => (Math.abs(g) >= 1000 ? `${fmtNum(g / 1000, 1)} l` : `${fmtNum(g / 1000, 2)} l`);
const fanStep = (s) => {
  if (!s || s.attributes.percentage == null) return null;
  const st = s.attributes.percentage_step || 10;
  return Math.round(s.attributes.percentage / st);
};

class VentTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('vent', 'w2');
    this.k = ventKeys(this.item);
    this.id = this.k.fan;
    this.big = mk('div', 'vbig'); this.bigV = mk('b'); this.bigS = mk('span'); this.big.append(this.bigV, this.bigS);
    this.el.insertBefore(this.big, this.nm);
    this.watch = Object.values(this.k).filter(Boolean);
  }
  tap() { this.card.ventSheet(this.item); }
  update() {
    const st = this.watch.map((e) => this.hass.states[e]);
    if (this.lastSt && st.every((x, i) => x === this.lastSt[i])) return;
    this.lastSt = st; this.last = this.s();
    this.render(this.last);
  }
  render(s) {
    const H = this.hass; const k = this.k; const it = this.item;
    const g = (e) => (e ? H.states[e] : null);
    if (it.icon) this.icon(this.ico, s); else { this.item.icon = 'mdi:fan'; this.icon(this.ico, s); delete this.item.icon; }
    this.nm.textContent = this.name(s);
    const on = s && s.state === 'on';
    this.el.classList.toggle('on', !!on);
    this.el.classList.toggle('na', !ok(s));
    const step = fanStep(s);
    this.el.style.setProperty('--spin', `${Math.max(0.6, 4 - (step || 1) * 0.33).toFixed(2)}s`);
    const preset = s && s.attributes.preset_mode;
    this.val.textContent = !ok(s) ? '' : on ? [preset, step != null ? `Stufe ${step}` : null].filter(Boolean).join(' · ') : 'Aus';
    const h = num(g(k.humidity)); const t = num(g(k.temperature));
    this.bigV.textContent = h != null ? `${fmtNum(h, 0)} %` : '–';
    this.bigS.textContent = [t != null ? `${fmtNum(t, 1)} °C` : null, num(g(k.abs)) != null ? `${fmtNum(num(g(k.abs)), 1)} g/m³` : null].filter(Boolean).join(' · ');
    this.el.classList.toggle('warn', h != null && h > (it.warn_above ?? 65));
    this.el.classList.toggle('alert', h != null && h > (it.alert_above ?? 75));
    const parts = [];
    const tr = num(g(k.transport));
    if (tr != null && on) parts.push(tr < 0 ? `trocknet ≈ ${fmtLitres(-tr)}/Tag` : tr > 0 ? `bringt Feuchte ≈ ${fmtLitres(tr)}/Tag` : 'Feuchte ausgeglichen');
    const out = num(g(k.outdoor)); if (out != null) parts.push(`außen ${fmtNum(out, 1)} °C`);
    if (g(k.frost) && g(k.frost).state === 'on') parts.push('Frostschutz');
    if (g(k.defrost) && g(k.defrost).state === 'on') parts.push('taut ab');
    this.st.textContent = parts.join(' · ') || (ok(s) ? '' : STATE_DE[s ? s.state : 'unknown']);
  }
}

// WLAN-Access-Point (z. B. UniFi): Geräte groß, dazu Zustand und Firmware auf einer Kachel.
// entity ist der Zähl-Sensor (sensor.<ap>_clients). Zustand, Firmware, Laufzeit, CPU, Speicher und Tracker
// findet die Karte über das Gerät in HA (Entitätsregister), sonst über die üblichen Namen. Einzeln überschreibbar.
const AP_STATE_DE = {
  connected: 'Verbunden', disconnected: 'Getrennt', upgrading: 'Update läuft', provisioning: 'Wird eingerichtet',
  adopting: 'Wird übernommen', pending: 'Wartet', heartbeat_missed: 'Keine Rückmeldung', inform_error: 'Fehler',
  isolated: 'Isoliert', adoption_failed: 'Übernahme fehlgeschlagen', firmware_mismatch: 'Firmware passt nicht', deleting: 'Wird entfernt',
};
const AP_BAD = ['disconnected', 'heartbeat_missed', 'inform_error', 'isolated', 'adoption_failed'];
const AP_BUSY = ['upgrading', 'provisioning', 'adopting', 'pending', 'firmware_mismatch', 'deleting'];
const apKeys = (H, it) => {
  const states = (H && H.states) || {}; const reg = (H && H.entities) || {};
  const clients = it.entity || (it.device ? `sensor.${String(it.device).toLowerCase()}_clients` : null);
  const base = clients ? clients.replace(/^sensor\./, '').replace(/_clients$/, '') : '';
  const dev = clients && reg[clients] && reg[clients].device_id;
  const sib = dev ? Object.keys(reg).filter((e) => e !== clients && reg[e].device_id === dev) : [];
  const pick = (own, test, names) => own || sib.find((e) => test(e, reg[e], states[e])) || names.find((n) => states[n]) || null;
  const tk = (k) => (e, r) => r.translation_key === k;
  return {
    clients,
    state: pick(it.state, tk('device_state'), [`sensor.${base}_zustand`, `sensor.${base}_state`]),
    firmware: pick(it.firmware, (e) => e.startsWith('update.'), [`update.${base}_firmware`]),
    uptime: pick(it.uptime, (e, r, s) => e.startsWith('sensor.') && s && ['uptime', 'timestamp'].includes(s.attributes.device_class), [`sensor.${base}_betriebszeit`, `sensor.${base}_uptime`]),
    cpu: pick(it.cpu, tk('device_cpu_utilization'), [`sensor.${base}_cpu_auslastung`, `sensor.${base}_cpu_utilization`]),
    memory: pick(it.memory, tk('device_memory_utilization'), [`sensor.${base}_speicherauslastung`, `sensor.${base}_memory_utilization`]),
    tracker: pick(it.tracker, (e) => e.startsWith('device_tracker.'), [`device_tracker.${base}`]),
  };
};
// Zustand des AP als Text und Stufe (good, warn, bad)
const apStateInfo = (H, s) => {
  if (!s) return null;
  if (!ok(s)) return { text: STATE_DE[s.state] || 'Nicht erreichbar', tone: 'bad', raw: s.state };
  const raw = String(s.state).toLowerCase();
  let text = AP_STATE_DE[raw];
  if (!text && H.formatEntityState) { try { text = H.formatEntityState(s); } catch { /* weiter */ } }
  return { text: text || s.state, tone: AP_BAD.includes(raw) ? 'bad' : AP_BUSY.includes(raw) ? 'warn' : raw === 'connected' ? 'good' : '', raw };
};
// Firmware als Text: aktuell, Update verfügbar oder Update läuft
const apFirmwareInfo = (s, long) => {
  if (!s || !ok(s)) return null;
  const a = s.attributes;
  const short = (v) => (v && !long ? String(v).split('.').slice(0, 3).join('.') : v);
  if (a.in_progress) return { text: 'Firmware-Update läuft', tone: 'warn' };
  if (s.state === 'on') return { text: a.latest_version ? `Update auf ${short(a.latest_version)}` : 'Update verfügbar', tone: 'warn' };
  return { text: a.installed_version ? `Firmware ${short(a.installed_version)} aktuell` : 'Firmware aktuell', tone: 'good' };
};

class ApTile extends GenericTile {
  constructor(card, item) {
    super(card, item);
    this.el.classList.add('ap', 'w2');
    this.big = mk('div', 'vbig'); this.bigV = mk('b'); this.bigS = mk('span'); this.big.append(this.bigV, this.bigS);
    this.el.insertBefore(this.big, this.nm);
    this.st.classList.add('aprow');
  }
  tap() { this.card.apSheet(this.item); }
  update() {
    this.k = apKeys(this.hass, this.item);
    this.id = this.k.clients;
    const st = [this.k.clients, this.k.state, this.k.firmware].map((e) => (e ? this.hass.states[e] : null));
    if (this.lastSt && st.every((x, i) => x === this.lastSt[i])) return;
    this.lastSt = st; this.last = st[0];
    this.render(st[0]);
  }
  render(s) {
    const H = this.hass; const k = this.k || apKeys(H, this.item);
    if (this.item.icon) this.icon(this.ico, s); else { this.item.icon = 'mdi:access-point'; this.icon(this.ico, s); delete this.item.icon; }
    this.nm.textContent = this.name(s);
    const n = num(s);
    this.bigV.textContent = n != null ? fmtNum(n, 0) : '–';
    this.bigS.textContent = n === 1 ? 'Gerät' : 'Geräte';
    const sState = k.state ? H.states[k.state] : null;
    const si = apStateInfo(H, sState);
    const fi = apFirmwareInfo(k.firmware ? H.states[k.firmware] : null);
    this.st.innerHTML = '';
    const part = (info, extra) => { if (!info) return; const x = mk('span', info.tone || null); x.append(mk('i'), extra ? `${info.text} ${extra}` : info.text); this.st.appendChild(x); };
    part(si, si && si.tone === 'bad' && sState ? `seit ${this.card.when(new Date(sState.last_changed))}` : '');
    part(fi);
    const down = !!(si && si.tone === 'bad');
    this.el.classList.toggle('alert', down);
    this.el.classList.toggle('on', !down && !!(si && si.tone === 'good'));
    this.el.classList.toggle('na', !ok(s) && !down);
  }
}

const TILE_FOR = (item) => {
  const it = typeof item === 'string' ? { entity: item } : item;
  if (it.type === 'ap') return ApTile;
  if (it.type === 'rollo') return RolloTile;
  if (it.type === 'card') return CardHost;
  if (it.type === 'appliance') return ApplianceTile;
  if (it.type === 'waste') return WasteTile;
  if (it.type === 'vent') return VentTile;
  const d = domainOf(it.entity);
  return {
    light: LightTile, switch: ToggleTile, input_boolean: ToggleTile, fan: ToggleTile, siren: ToggleTile, lock: ToggleTile, humidifier: ToggleTile,
    sensor: SensorTile, binary_sensor: BinaryTile, script: ActionTile, scene: ActionTile, button: ActionTile, input_button: ActionTile,
    cover: CoverTile, climate: ClimateTile, water_heater: GenericTile, media_player: MediaTile, camera: CameraTile,
    select: SelectTile, input_select: SelectTile, number: NumberTile, input_number: NumberTile,
  }[d] || GenericTile;
};


// ---------------------------------------------------------------------------
// Automatischer Aufbau: ohne "pages" entstehen Seiten aus Etagen und Bereichen von HA
// ---------------------------------------------------------------------------
const AUTO_DOMAINS = ['light', 'switch', 'fan', 'cover', 'climate', 'water_heater', 'humidifier', 'media_player', 'vacuum', 'lock', 'valve', 'siren', 'camera', 'scene', 'alarm_control_panel', 'input_boolean'];
const AUTO_BIN = ['door', 'window', 'garage_door', 'opening', 'smoke', 'carbon_monoxide', 'gas', 'moisture'];
const SEC_BIN = { door: 'openings', window: 'openings', garage_door: 'openings', opening: 'openings', smoke: 'alarms', carbon_monoxide: 'alarms', gas: 'alarms', moisture: 'alarms' };
const autoSig = (h) => [h.entities, h.areas, h.floors, h.devices].map((o) => Object.keys(o || {}).length).join('|') + `|${Object.keys(h.states || {}).length}`;

function autoConfig(h, user) {
  const ents = h.entities || {}; const devs = h.devices || {}; const areas = h.areas || {}; const floors = h.floors || {};
  const areaOf = (id) => { const e = ents[id]; if (!e) return null; return e.area_id || (e.device_id && devs[e.device_id] && devs[e.device_id].area_id) || null; };
  const usable = (id) => { const e = ents[id]; return !(e && (e.hidden || e.entity_category || e.platform === 'mobile_app')); };
  const strip = (name, area) => (area && name && name.toLowerCase().startsWith(`${area.toLowerCase()} `) && name.length > area.length + 1 ? name.slice(area.length + 1) : null);
  const order = (id) => { const d = domainOf(id); const i = AUTO_DOMAINS.indexOf(d); return i < 0 ? 50 : i; };
  const byArea = {}; const sec = { openings: [], alarms: [], locks: [], cameras: [] };
  const people = []; const climates = []; let weather = null;
  for (const [id, s] of Object.entries(h.states || {})) {
    const d = domainOf(id);
    if (d === 'weather' && !weather) weather = id;
    if (d === 'person' && (s.attributes.device_trackers || []).length) people.push(id);
    if (!usable(id)) continue;
    const dc = s.attributes.device_class;
    let take = AUTO_DOMAINS.includes(d) || (d === 'binary_sensor' && AUTO_BIN.includes(dc));
    if (d === 'climate' && ok(s)) climates.push(id);
    if (d === 'binary_sensor' && SEC_BIN[dc]) sec[SEC_BIN[dc]].push(id);
    if (d === 'lock' || d === 'alarm_control_panel') sec.locks.push(id);
    if (d === 'camera') sec.cameras.push(id);
    const a = areaOf(id);
    if (!a || !areas[a]) continue;
    const box = (byArea[a] = byArea[a] || { items: [], temp: null, hum: null });
    if (d === 'sensor' && dc === 'temperature' && !box.temp) { box.temp = id; take = true; }
    if (d === 'sensor' && dc === 'humidity' && !box.hum) { box.hum = id; take = true; }
    if (take) box.items.push(id);
  }
  const mkItem = (id, areaName) => { const n = strip(nameOf(h.states[id], id), areaName); return n ? { entity: id, name: n } : id; };
  const sectionFor = (a) => {
    const box = byArea[a]; const area = areas[a];
    if (!box || !box.items.length) return null;
    const items = box.items.sort((x, y) => order(x) - order(y) || nameOf(h.states[x], x).localeCompare(nameOf(h.states[y], y), 'de')).slice(0, 30).map((id) => mkItem(id, area.name));
    const sct = { id: `a-${a}`, title: area.name, icon: area.icon || 'mdi:texture-box', items };
    const climate = box.items.find((id) => domainOf(id) === 'climate');
    if (box.temp && !climate) sct.temp = box.temp;
    return sct;
  };
  const pages = [];
  // Ebene aus HA, sonst aus dem Namen geraten (Keller = -1, EG = 0, 1.OG = 1, Dach = 9)
  const lvl = (f) => {
    if (f.level != null) return f.level;
    const n = f.name.toLowerCase();
    if (/keller|untergeschoss|\bug\b|basement|cellar/.test(n)) return -1;
    if (/dach|attic|loft/.test(n)) return 9;
    const m = n.match(/(\d+)\s*\.?\s*(og|obergeschoss|etage|stock|floor)/);
    if (m) return Number(m[1]);
    if (/\bog\b|obergeschoss|upstairs/.test(n)) return 1;
    if (/\beg\b|erdgeschoss|parterre|ground/.test(n)) return 0;
    return 5;
  };
  // Reihenfolge: Erdgeschoss, darüber aufwärts, dann Keller
  const fl = Object.values(floors).sort((x, y) => { const lx = lvl(x); const ly = lvl(y); return (lx < 0) - (ly < 0) || (lx < 0 ? ly - lx : lx - ly); });
  const floorIcon = (f) => { const l = lvl(f); return f.icon || (l === 9 ? 'mdi:home-roof' : l >= -1 && l <= 3 ? `mdi:home-floor-${l < 0 ? 'negative-1' : l}` : 'mdi:home-outline'); };
  for (const f of fl) {
    const sections = Object.values(areas).filter((a) => a.floor_id === f.floor_id).sort((x, y) => x.name.localeCompare(y.name, 'de')).map((a) => sectionFor(a.area_id)).filter(Boolean);
    if (sections.length) pages.push({ id: `f-${f.floor_id}`, name: f.name, icon: floorIcon(f), sections });
  }
  const loose = Object.values(areas).filter((a) => !a.floor_id || !floors[a.floor_id]).sort((x, y) => x.name.localeCompare(y.name, 'de')).map((a) => sectionFor(a.area_id)).filter(Boolean);
  if (loose.length) pages.push({ id: 'raeume', name: fl.length ? 'Weitere Räume' : 'Räume', icon: 'mdi:sofa-outline', sections: loose });
  const secSections = [
    ['openings', 'Türen & Fenster', 'mdi:door'], ['alarms', 'Melder', 'mdi:smoke-detector-variant'], ['locks', 'Schlösser & Alarmanlage', 'mdi:shield-home-outline'], ['cameras', 'Kameras', 'mdi:cctv'],
  ].filter(([k]) => sec[k].length).map(([k, title, icon]) => ({ id: `s-${k}`, title, icon, room: false, items: sec[k].slice(0, 40) }));
  if (secSections.length) pages.push({ id: 'sicherheit', name: 'Sicherheit', icon: 'mdi:shield-home-outline', rooms: false, sections: secSections });
  const overview = { ...(weather ? { weather } : {}), ...(climates.length ? { climate: climates.slice(0, 8) } : {}), ...(user.overview || {}) };
  return { ...user, people: user.people || people, overview, pages, _auto: true };
}

// ---------------------------------------------------------------------------
// Die Karte
// ---------------------------------------------------------------------------
class GlasDashboardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.page = LS.get('gd-page', 'home');
    this.tiles = [];
    this.confirmState = new Map();
  }

  setConfig(config) {
    if (!config) throw new Error('glas-dashboard-card: Konfiguration fehlt');
    // Ohne "pages" baut die Karte ihre Seiten selbst aus Etagen und Bereichen auf
    this._userCfg = config;
    this._auto = !Array.isArray(config.pages);
    this._autoSig = null;
    this.config = this._auto ? { ...config, overview: config.overview || {}, pages: [], _auto: true } : config;
    this.built = false;
    this.dcMap = null;
    this._demo = null;
    if (this._real) { this.hass = this._real; }
  }

  set hass(real) {
    const first = !this._hass;
    this._real = real;
    const h = this.config && this.config.demo_states ? this.demoHass(real) : real;
    this._hass = h;
    LOCALE = (h.locale && h.locale.language) || 'de-DE';
    if (!this.config) return;
    if (this._auto && !this.editing && !this.config.demo_states) {
      const sig = autoSig(real);
      if (sig !== this._autoSig) { this._autoSig = sig; this.config = autoConfig(real, this._userCfg); this.built = false; this.dcMap = null; this._devTile = null; }
    }
    if (first || !this.built) this.build();
    this.updateAll();
  }
  get hass() { return this._hass; }

  // --- Demo-Modus: erfundene Zustände aus "demo_states", Aktionen wirken nur lokal ----------
  demoHass(real) {
    if (!this._demo) {
      const now = Date.now(); const states = {};
      for (const [id, v] of Object.entries(this.config.demo_states)) {
        const o = v !== null && typeof v === 'object' ? v : { state: v };
        const t = new Date(now - (o.since_min ?? 7) * 60000).toISOString();
        states[id] = { entity_id: id, state: String(o.state), attributes: { ...(o.attributes || {}) }, last_changed: t, last_updated: t, context: {} };
      }
      this._demo = { states };
    }
    return {
      states: this._demo.states, locale: real.locale, language: real.language, themes: real.themes, connection: real.connection,
      user: { name: this.config.name || 'Demo' }, config: real.config,
      callService: async (d, s, data) => this.demoCall(d, s, data || {}),
      callWS: async (m) => (m.type === 'call_service' && m.service === 'get_forecasts' ? this.demoForecast(m) : real.callWS(m)),
    };
  }

  demoCall(domain, service, data) {
    const S = this._demo.states;
    for (const id of [].concat(data.entity_id || [])) {
      const old = S[id]; if (!old) continue;
      const n = { ...old, attributes: { ...old.attributes }, last_changed: new Date().toISOString() };
      const d = domainOf(id);
      const flip = (on) => { n.state = on ? 'on' : 'off'; if (d === 'light') n.attributes.brightness = on ? (n.attributes.brightness || 255) : null; };
      if (service === 'toggle') flip(old.state !== 'on');
      else if (service === 'turn_on' && d === 'script') continue;
      else if (service === 'turn_on') { flip(true); if (data.brightness_pct) n.attributes.brightness = Math.round(data.brightness_pct * 2.55); }
      else if (service === 'turn_off') flip(false);
      else if (service === 'set_temperature') n.attributes.temperature = data.temperature;
      else if (service === 'media_play_pause') n.state = old.state === 'playing' ? 'paused' : 'playing';
      else if (service === 'media_pause') n.state = 'paused';
      else if (service === 'volume_set') n.attributes.volume_level = data.volume_level;
      else if (service === 'open_cover') n.state = 'open';
      else if (service === 'close_cover') n.state = 'closed';
      else if (service === 'select_option') n.state = data.option;
      else continue;
      S[id] = n;
    }
    this.updateAll();
  }

  demoForecast(m) {
    const id = m.target.entity_id; const s = this._demo.states[id];
    const t0 = s ? Number(s.attributes.temperature) || 10 : 10;
    const conds = ['partlycloudy', 'sunny', 'cloudy', 'rainy', 'partlycloudy', 'sunny'];
    const now = new Date(); now.setMinutes(0, 0, 0);
    const forecast = m.service_data.type === 'hourly'
      ? Array.from({ length: 10 }, (_, i) => ({ datetime: new Date(now.getTime() + (i + 1) * 3600000).toISOString(), temperature: Math.round(t0 + 2 * Math.sin(i / 3)), condition: i < 4 ? 'partlycloudy' : 'cloudy' }))
      : Array.from({ length: 6 }, (_, i) => ({ datetime: new Date(now.getTime() + i * 86400000).toISOString(), temperature: Math.round(t0 + 3 - (i % 3) * 2), templow: Math.round(t0 - 4 - (i % 2) * 2), condition: conds[i] }));
    return { response: { [id]: { forecast } } };
  }
  getCardSize() { return 20; }

  connectedCallback() {
    this._onScroll = this._onScroll || (() => { this._scrollAt = Date.now(); });
    window.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
    window.addEventListener('touchmove', this._onScroll, { capture: true, passive: true });
    this._onResize = this._onResize || (() => { this.setScroller(); this.fitTop(); });
    window.addEventListener('resize', this._onResize);
    this.clock = setInterval(() => this.updateHeader(), 20000);
    this.camTimer = setInterval(() => this.tiles.forEach((t) => t instanceof CameraTile && t.refresh()), 10000);
    this.wxTimer = setInterval(() => this.loadForecast(true), 30 * 60 * 1000);
  }
  disconnectedCallback() {
    window.removeEventListener('scroll', this._onScroll, { capture: true });
    window.removeEventListener('touchmove', this._onScroll, { capture: true });
    window.removeEventListener('resize', this._onResize); clearInterval(this.clock); clearInterval(this.camTimer); clearInterval(this.wxTimer); }

  // --- Helfer ----------------------------------------------------------------
  // Detailfenster: eigenes Glas-Fenster je nach Art, das HA-Fenster nur über "Mehr in Home Assistant"
  moreInfo(entityId) {
    if (!entityId) return;
    if (this.config && this.config.native_details) return this.haMoreInfo(entityId);
    const d = domainOf(entityId);
    let item = null;
    for (const { it } of this.allItems()) if (it.entity === entityId || (it.type === 'vent' && ventKeys(it).fan === entityId)) { item = it; break; }
    if (d === 'climate') return this.climateSheet(entityId, item && item.name);
    if (item && item.type === 'appliance' && (item.energy || item.power)) return this.applianceSheet(item);
    if (item && item.type === 'vent') return this.ventSheet(item);
    if (item && item.type === 'ap') return this.apSheet(item);
    return this.entitySheet(entityId, item || {});
  }
  haMoreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }
  toast(message) {
    this.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true }));
  }
  confirm(key, text) {
    // Zweimal tippen für heikle Aktionen
    const t = this.confirmState.get(key);
    if (t && Date.now() - t < 4000) { this.confirmState.delete(key); return true; }
    this.confirmState.set(key, Date.now());
    this.toast(text);
    return false;
  }
  st(id) { return this._hass && id ? this._hass.states[id] : undefined; }
  dcOf(id) {
    if (!this.dcMap) { this.dcMap = {}; for (const { it } of this.allItems()) if (it.entity && it.device_class) this.dcMap[it.entity] = it.device_class; }
    const s = this.st(id);
    return this.dcMap[id] || (s && s.attributes.device_class);
  }
  theme() {
    const m = LS.get('gd-theme', 'auto');
    if (m === 'dark') return true;
    if (m === 'light') return false;
    return !!(this._hass && this._hass.themes && this._hass.themes.darkMode);
  }

  allItems(pageFilter) {
    const out = [];
    for (const p of this.config.pages) {
      if (pageFilter && !pageFilter(p)) continue;
      for (const sec of p.sections || []) for (const it of sec.items || []) out.push({ page: p, sec, it: typeof it === 'string' ? { entity: it } : it });
    }
    return out;
  }

  // --- Aufbau ------------------------------------------------------------------
  build() {
    this.built = true;
    const root = this.shadowRoot;
    root.innerHTML = '';
    const style = mk('style'); style.textContent = CSS;
    // Kapseln, die auf dem Wandtablet (kompakte Ansicht) wegfallen sollen
    const hide = ((this.config.overview && this.config.overview.compact_hide) || []).filter((k) => /^[a-z]+$/.test(k));
    if (hide.length) style.textContent += `@media (max-height: 720px) and (min-width: 700px) { ${hide.map((k) => `.cap.k-${k}`).join(', ')} { display: none !important; } .quiet { display: none; } }`;
    this.pageEl = mk('div', 'page');
    this.pageEl.lang = 'de';
    this.pageEl.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest || t.closest('.sheet-bg')) return;
      const o = t.closest('.tile, .cap, .room, .estat, .person, .glass');
      if (o) this.markOrigin(o);
    }, true);
    const bg = mk('div', 'bg'); bg.append(mk('div', 'sky'), mk('div', 'sun'));
    this.pageEl.appendChild(bg);
    const wrap = mk('div', 'wrap');

    // Kopf
    const header = mk('header');
    const hello = mk('div', 'hello');
    this.h1 = mk('h1'); this.sub = mk('div', 'sub');
    hello.append(this.h1, this.sub);
    const tools = mk('div', 'tools');
    this.people = mk('div', 'people glass');
    if (!(this.config.people || []).length) this.people.style.display = 'none';
    this.themeBtn = mk('button', 'roundbtn glass');
    this.themeIcon = mk('ha-icon'); this.themeBtn.appendChild(this.themeIcon);
    this.themeBtn.addEventListener('click', () => {
      const order = ['auto', 'light', 'dark'];
      const m = LS.get('gd-theme', 'auto');
      const next = order[(order.indexOf(m) + 1) % 3];
      LS.set('gd-theme', next);
      this.toast({ auto: 'Darstellung: wie Home Assistant', light: 'Darstellung: hell', dark: 'Darstellung: dunkel' }[next]);
      this.applyTheme();
    });
    this.bdBtn = mk('button', 'roundbtn glass');
    const bdi = mk('ha-icon'); bdi.setAttribute('icon', 'mdi:palette-outline'); this.bdBtn.appendChild(bdi);
    this.bdBtn.title = 'Hintergrund wechseln';
    this.bdBtn.addEventListener('click', () => {
      const order = ['warm', 'bunt', 'stein', 'nacht'];
      const next = order[(order.indexOf(LS.get('gd-bd', 'warm')) + 1) % order.length];
      LS.set('gd-bd', next); this.applyTheme();
    });
    this.editBtn = mk('button', 'roundbtn glass');
    const edi = mk('ha-icon'); edi.setAttribute('icon', 'mdi:pencil-outline'); this.editBtn.appendChild(edi);
    this.editBtn.title = 'Dashboard bearbeiten';
    this.editBtn.style.display = this.canEdit() ? '' : 'none';
    this.editBtn.addEventListener('click', () => (this.editing ? this.cancelEdit() : this.startEdit()));
    tools.append(this.people, this.editBtn, this.bdBtn, this.themeBtn);
    header.append(hello, tools);

    // Navigation
    this.nav = mk('nav', 'glass');
    this.pill = mk('div', 'pill');
    this.nav.appendChild(this.pill);
    this.navBtns = {};
    const pages = [{ id: 'home', name: 'Übersicht', icon: 'mdi:home-variant-outline' }, ...this.config.pages];
    for (const p of pages) {
      const b = mk('button');
      if (p.icon) { const i = mk('ha-icon'); i.setAttribute('icon', p.icon); b.appendChild(i); }
      b.appendChild(mk('span', null, p.name));
      b._badge = mk('span', 'badge'); b._badge.style.display = 'none'; b.appendChild(b._badge);
      b.addEventListener('click', () => this.go(p.id));
      this.nav.appendChild(b);
      this.navBtns[p.id] = b;
    }

    this.body = mk('div');
    this.foot = mk('div', 'foot', `Glas Dashboard ${VERSION}`);
    wrap.append(header, this.nav, this.body, this.foot);
    this.pageEl.appendChild(wrap);
    root.append(style, this.pageEl);

    // Glanzlicht folgt dem Zeiger (nur mit Maus)
    this.pageEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const g = e.target.closest && e.target.closest('.glass');
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      g.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });

    this.applyTheme();
    requestAnimationFrame(() => { this.setScroller(); this.fitTop(); });
    // HA baut Kopfzeile und Ansicht oft erst nach dem ersten Bild fertig auf: Abstand später noch einmal messen
    setTimeout(() => { if (this.pageEl && this.pageEl.isConnected) this.setScroller(); }, 1500);
    if (!pages.some((p) => p.id === this.page)) this.page = 'home';
    this.renderPage(false);
    this.updateHeader();
  }

  applyTheme() {
    const dark = this.theme();
    const m = LS.get('gd-theme', 'auto');
    this.pageEl.classList.toggle('dark', dark);
    this.pageEl.style.colorScheme = dark ? 'dark' : 'light';
    for (const b of ['warm', 'bunt', 'stein', 'nacht']) this.pageEl.classList.toggle(`bd-${b}`, LS.get('gd-bd', 'warm') === b);
    this.pageEl.classList.toggle('solid', this.config.blur === false);
    this.themeIcon.setAttribute('icon', m === 'auto' ? 'mdi:theme-light-dark' : m === 'dark' ? 'mdi:weather-night' : 'mdi:white-balance-sunny');
    this.themeBtn.title = { auto: 'Darstellung: wie Home Assistant', light: 'Darstellung: hell', dark: 'Darstellung: dunkel' }[m];
    this._dark = dark;
  }

  go(id, anchor) {
    if (this.page !== id) {
      this.page = id;
      LS.set('gd-page', id);
      this.renderPage(true);
    }
    if (anchor) {
      requestAnimationFrame(() => {
        const t = this.body.querySelector(`[data-sec="${anchor}"]`);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else this.scrollIntoViewTop();
  }
  scrollIntoViewTop() { this.nav.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }

  movePill() {
    const b = this.navBtns[this.page];
    if (!b) return;
    for (const k in this.navBtns) this.navBtns[k].classList.toggle('sel', k === this.page);
    requestAnimationFrame(() => {
      this.pill.style.width = `${b.offsetWidth}px`;
      this.pill.style.transform = `translateX(${b.offsetLeft}px)`;
      const n = this.nav;
      if (b.offsetLeft < n.scrollLeft || b.offsetLeft + b.offsetWidth > n.scrollLeft + n.clientWidth) n.scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' });
    });
  }

  rerender() {
    const sc = this.pageEl.classList.contains('scroller');
    const pos = sc ? this.pageEl.scrollTop : window.scrollY;
    this.renderPage(false, true);
    requestAnimationFrame(() => { if (sc) this.pageEl.scrollTop = pos; else window.scrollTo(0, pos); });
  }

  renderPage(animate, keepScroll) {
    this.closeSheet();
    if (!keepScroll && this.pageEl && this.pageEl.classList.contains('scroller')) this.pageEl.scrollTop = 0;
    this.tiles = [];
    this.body.innerHTML = '';
    this.body.className = animate ? 'pagein' : '';
    this.ov = null;
    if (this.page === 'home') this.renderOverview();
    else {
      const p = this.config.pages.find((x) => x.id === this.page);
      if (this.editing && !p.sections) p.sections = [];
      (p.sections || []).forEach((sec, i) => this.body.appendChild(this.renderSection(sec, { list: p.sections, idx: i })));
      if (this.editing) {
        const add = mk('button', 'addsec'); const ai = mk('ha-icon'); ai.setAttribute('icon', 'mdi:plus'); add.append(ai, 'Abschnitt / Raum hinzufügen');
        add.addEventListener('click', () => this.editSection(null, p.sections));
        this.body.appendChild(add);
      }
    }
    this.movePill();
    if (this._hass) this.updateAll(true);
    setTimeout(() => this.movePill(), 300);
  }

  renderSection(sec, opt = {}) {
    const box = mk('div', 'section');
    if (sec.id) box.dataset.sec = sec.id;
    if (sec.title || this.editing) {
      const h = mk('div', 'sec-head');
      if (sec.icon) { const i = mk('ha-icon'); i.setAttribute('icon', sec.icon); h.appendChild(i); }
      h.appendChild(mk('h2', null, sec.title));
      const meta = mk('span', 'meta'); h.appendChild(meta);
      h.appendChild(mk('span', 'spacer'));
      const lights = this.roomLights(sec);
      if (this.editing) this.sectionTools(h, sec, opt);
      else if (lights.length > 1) {
        const b = mk('button', 'chipbtn');
        const i = mk('ha-icon'); i.setAttribute('icon', 'mdi:lightbulb-group-off-outline'); b.append(i, 'Alle aus');
        b.addEventListener('click', () => this._hass.callService('light', 'turn_off', { entity_id: lights }));
        h.appendChild(b);
        this.tiles.push({ update: () => {
          const n = lights.filter((e) => this.st(e) && this.st(e).state === 'on').length;
          b.style.visibility = n ? 'visible' : 'hidden';
          meta.textContent = n ? `${n} ${n === 1 ? 'Licht' : 'Lichter'} an` : '';
        } });
      }
      box.appendChild(h);
    }
    const grid = mk('div', 'grid');
    if (this.editing && !sec.items) sec.items = [];
    (sec.items || []).forEach((it, idx) => {
      const T = TILE_FOR(it);
      const t = new T(this, it);
      const o = typeof it === 'string' ? {} : it;
      if (o.size === 2) t.el.classList.add('w2');
      if (o.size === 1) t.el.classList.remove('w2');
      if (o.size === 'full') t.el.classList.add('wfull');
      if (this.editing) this.tileTools(t.el, sec, idx);
      grid.appendChild(t.el);
      this.tiles.push(t);
    });
    if (this.editing) {
      const add = mk('div', 'addtile'); const ai = mk('ha-icon'); ai.setAttribute('icon', 'mdi:plus'); add.append(ai, 'Kachel');
      add.addEventListener('click', () => this.addItem(sec));
      grid.appendChild(add);
    }
    box.appendChild(grid);
    return box;
  }

  // ===========================================================================
  // Bearbeiten-Modus (nur Admins)
  // ===========================================================================
  // Bearbeiten: nur Admins, und wenn "editors" gesetzt ist, nur diese Benutzer (IDs)
  canEdit() {
    // Gerätesperre über die Adresse, z. B. fürs Wandtablet: …?kiosk=1&noedit=1
    try { if (new URLSearchParams(location.search).has('noedit')) return false; } catch { /* egal */ }
    const u = this._hass && this._hass.user;
    if (!u || !u.is_admin) return false;
    const list = this.config && this.config.editors;
    return !Array.isArray(list) || !list.length || list.includes(u.id);
  }

  startEdit() {
    if (!this.canEdit()) return;
    this._origRaw = JSON.stringify(this.config);
    this.config = JSON.parse(this._origRaw);
    this.dcMap = null;
    this.editing = true;
    this.pageEl.classList.add('editing');
    if (!this.editBar) {
      const bar = mk('div', 'editbar');
      const lbl = mk('span', 'eb-l'); const li = mk('ha-icon'); li.setAttribute('icon', 'mdi:pencil'); lbl.append(li, 'Bearbeiten');
      const b = (text, icon, cls, fn) => { const x = mk('button', `dbtn ${cls || ''}`); const i = mk('ha-icon'); i.setAttribute('icon', icon); x.append(i, text); x.addEventListener('click', fn); return x; };
      bar.append(lbl, b('Einstellungen', 'mdi:cog-outline', '', () => this.editSettings()), b('Abbrechen', 'mdi:close', '', () => this.cancelEdit()), b('Speichern', 'mdi:content-save-outline', 'primary', () => this.saveEdit()));
      this.editBar = bar;
    }
    this.pageEl.appendChild(this.editBar);
    this.toast(this.config._auto ? 'Automatisch aus den Bereichen erzeugt. „Speichern“ macht daraus eine feste Konfiguration, die du frei anpassen kannst.' : 'Bearbeiten: Änderungen werden erst mit „Speichern“ übernommen.');
    this.rerender();
  }

  cancelEdit() {
    if (!this.editing) return;
    this.config = JSON.parse(this._origRaw);
    this.endEdit();
  }

  endEdit() {
    this.editing = false;
    this.dcMap = null;
    this.pageEl.classList.remove('editing');
    if (this.editBar) this.editBar.remove();
    this.closeSheet();
    this.build();
    this.updateAll(true);
  }

  dirty() { this.dcMap = null; this.rerender(); }

  async saveEdit() {
    const real = this._real || this._hass;
    const seg = (location.pathname.split('/')[1] || 'lovelace');
    const url_path = seg === 'lovelace' ? null : seg;
    try {
      const cur = await real.callWS({ type: 'lovelace/config', url_path });
      const backup = JSON.stringify(cur);
      let hit = null;
      const walk = (cards) => {
        for (let i = 0; i < (cards || []).length; i++) {
          const c = cards[i];
          if (!c) continue;
          if (c.type === 'custom:glas-dashboard-card' && (hit === null || JSON.stringify(c) === this._origRaw)) hit = { cards, i };
          if (c.cards) walk(c.cards);
        }
      };
      for (const v of cur.views || []) { walk(v.cards); for (const sct of v.sections || []) walk(sct.cards); }
      const clean = JSON.parse(JSON.stringify(this.config));
      delete clean._auto;
      if (!hit && cur.strategy && cur.strategy.type === 'custom:glas-dashboard') {
        // Dashboard aus der Strategie: ab jetzt eine feste Panel-Ansicht mit der Karte
        delete cur.strategy;
        cur.views = [{ title: 'Glas', path: 'glas', type: 'panel', cards: [clean] }];
      } else {
        if (!hit) throw new Error('Karte im Dashboard nicht gefunden');
        hit.cards[hit.i] = clean;
      }
      const key = `gd-backups-${url_path || 'lovelace'}`;
      let list = []; try { list = JSON.parse(LS.get(key, '[]')); } catch { list = []; }
      list.unshift({ at: Date.now(), config: backup }); list = list.slice(0, 5);
      LS.set(key, JSON.stringify(list));
      await real.callWS({ type: 'lovelace/config/save', url_path, config: cur });
      this._origRaw = JSON.stringify(clean);
      this.toast('Gespeichert. Die vorherige Fassung ist als Sicherung auf diesem Gerät abgelegt.');
      this.endEdit();
    } catch (e) {
      this.toast(`Speichern fehlgeschlagen: ${e.message || e}`);
    }
  }

  async restoreBackup() {
    const real = this._real || this._hass;
    const seg = (location.pathname.split('/')[1] || 'lovelace');
    const url_path = seg === 'lovelace' ? null : seg;
    const key = `gd-backups-${url_path || 'lovelace'}`;
    let list = []; try { list = JSON.parse(LS.get(key, '[]')); } catch { list = []; }
    if (!list.length) { this.toast('Keine Sicherung auf diesem Gerät.'); return; }
    if (!this.confirm('restore', 'Nochmal tippen: letzte Sicherung wiederherstellen')) return;
    try {
      await real.callWS({ type: 'lovelace/config/save', url_path, config: JSON.parse(list[0].config) });
      list.shift(); LS.set(key, JSON.stringify(list));
      this.toast('Sicherung wiederhergestellt.');
      this.editing = false; this.pageEl.classList.remove('editing'); if (this.editBar) this.editBar.remove(); this.closeSheet();
    } catch (e) { this.toast(`Wiederherstellen fehlgeschlagen: ${e.message || e}`); }
  }

  // --- Werkzeuge an Kacheln und Abschnitten -------------------------------------
  tileTools(el, sec, idx) {
    el.classList.add('ed');
    const cover = mk('div', 'edcover');
    cover.addEventListener('click', (e) => { e.stopPropagation(); this.editItem(sec, idx); });
    const bar = mk('div', 'edbar');
    const b = (icon, title, fn, cls) => { const x = mk('button', cls || ''); x.title = title; const i = mk('ha-icon'); i.setAttribute('icon', icon); x.appendChild(i); x.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); bar.appendChild(x); };
    if (idx > 0) b('mdi:chevron-left', 'Nach vorne', () => { const a = sec.items; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; this.dirty(); });
    if (idx < sec.items.length - 1) b('mdi:chevron-right', 'Nach hinten', () => { const a = sec.items; [a[idx + 1], a[idx]] = [a[idx], a[idx + 1]]; this.dirty(); });
    b('mdi:pencil', 'Bearbeiten', () => this.editItem(sec, idx));
    b('mdi:close', 'Entfernen', () => { sec.items.splice(idx, 1); this.dirty(); }, 'del');
    el.append(cover, bar);
  }

  sectionTools(h, sec, opt) {
    const wrap = mk('span', 'sectools');
    const b = (icon, title, fn, cls) => { const x = mk('button', `chipbtn ${cls || ''}`); x.title = title; const i = mk('ha-icon'); i.setAttribute('icon', icon); x.appendChild(i); x.addEventListener('click', fn); wrap.appendChild(x); };
    b('mdi:pencil', 'Abschnitt bearbeiten', () => this.editSection(sec, opt.list, opt));
    if (opt.list) {
      if (opt.idx > 0) b('mdi:arrow-up', 'Nach oben', () => { const a = opt.list; [a[opt.idx - 1], a[opt.idx]] = [a[opt.idx], a[opt.idx - 1]]; this.dirty(); });
      if (opt.idx < opt.list.length - 1) b('mdi:arrow-down', 'Nach unten', () => { const a = opt.list; [a[opt.idx + 1], a[opt.idx]] = [a[opt.idx], a[opt.idx + 1]]; this.dirty(); });
      b('mdi:delete-outline', 'Abschnitt löschen', () => { if (this.confirm(`delsec-${sec.id}`, `Nochmal tippen: „${sec.title || 'Abschnitt'}“ mit ${(sec.items || []).length} Kacheln löschen`)) { opt.list.splice(opt.idx, 1); this.dirty(); } }, 'del');
    }
    h.appendChild(wrap);
  }

  // --- Dialoge -------------------------------------------------------------------
  dialog(title, icon) {
    this.closeSheet();
    const bg = mk('div', 'sheet-bg'); const box = mk('div', 'sheet dlg'); bg.appendChild(box);
    bg.addEventListener('click', (ev) => { if (ev.target === bg) this.closeSheet(); });
    this._escKey = (ev) => { if (ev.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico'); ic.style.background = 'var(--fg2)'; const i = mk('ha-icon'); i.setAttribute('icon', icon || 'mdi:pencil'); ic.appendChild(i);
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); ttl.appendChild(mk('div', 'sh-name', title));
    head.append(ic, ttl, close);
    const body = mk('div', 'dbody'); const foot = mk('div', 'dfoot');
    box.append(head, body, foot);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    this.sheet = { el: bg };
    const btn = (text, cls, fn) => { const x = mk('button', `dbtn ${cls || ''}`, text); x.addEventListener('click', fn); foot.appendChild(x); return x; };
    return { body, foot, btn, close: () => this.closeSheet() };
  }

  field(label, el, hint) {
    const f = mk('label', 'fld'); f.appendChild(mk('span', 'fl', label)); f.appendChild(el);
    if (hint) f.appendChild(mk('span', 'fh', hint));
    return f;
  }

  input(value, ph) { const x = mk('input', 'inp'); x.type = 'text'; x.value = value ?? ''; if (ph) x.placeholder = ph; return x; }

  // Suchliste über alle Entitäten
  picker(onPick, domains) {
    const box = mk('div', 'picker');
    const q = this.input('', 'Suchen: Name oder Entitäts-ID …');
    const list = mk('div', 'plist');
    box.append(q, list);
    const H = this._hass;
    const all = Object.values(H.states).filter((s) => !domains || domains.includes(domainOf(s.entity_id)));
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const hits = all.filter((s) => !t || s.entity_id.toLowerCase().includes(t) || String(s.attributes.friendly_name || '').toLowerCase().includes(t))
        .sort((a, b) => String(a.attributes.friendly_name || a.entity_id).localeCompare(String(b.attributes.friendly_name || b.entity_id), 'de')).slice(0, 60);
      list.innerHTML = '';
      for (const s of hits) {
        const row = mk('div', 'prow');
        const ic = document.createElement('ha-state-icon'); ic.hass = H; ic.stateObj = s;
        const tx = mk('div', 'pt'); tx.append(mk('div', 'pn', s.attributes.friendly_name || s.entity_id), mk('div', 'pi', `${s.entity_id} · ${STATE_DE[s.state] || s.state}`));
        row.append(ic, tx);
        row.addEventListener('click', (e) => { e.preventDefault(); onPick(s.entity_id); });
        list.appendChild(row);
      }
      if (!hits.length) list.appendChild(mk('div', 'pi', 'Nichts gefunden.'));
    };
    q.addEventListener('input', draw);
    draw();
    setTimeout(() => q.focus(), 50);
    return box;
  }

  // Feld für eine einzelne Entität (anzeigen + ändern)
  entField(value, onChange, domains) {
    const box = mk('div', 'entf');
    const show = mk('div', 'entv');
    const draw = (v) => {
      show.innerHTML = '';
      const s = v && this._hass.states[v];
      show.append(mk('span', 'pn', v ? (s ? s.attributes.friendly_name || v : v) : '– keine –'), mk('span', 'pi', v || ''));
      const ch = mk('button', 'chipbtn', 'ändern');
      ch.addEventListener('click', (e) => { e.preventDefault(); if (box.querySelector('.picker')) return; box.appendChild(this.picker((id) => { box.querySelector('.picker').remove(); onChange(id); draw(id); }, domains)); });
      show.appendChild(ch);
      if (v) { const rm = mk('button', 'chipbtn', 'leeren'); rm.addEventListener('click', (e) => { e.preventDefault(); onChange(undefined); draw(undefined); }); show.appendChild(rm); }
    };
    draw(value);
    box.appendChild(show);
    return box;
  }

  // Liste von Entitäten als Chips
  chipList(values, onChange, domains) {
    const box = mk('div', 'entf');
    let vals = [...(values || [])];
    const chips = mk('div', 'chips');
    const draw = () => {
      chips.innerHTML = '';
      vals.forEach((v, i) => {
        const id = typeof v === 'string' ? v : v.entity;
        const s = this._hass.states[id];
        const c = mk('span', 'chip', (typeof v === 'object' && v.name) || (s && s.attributes.friendly_name) || id);
        const x = mk('button'); const xi = mk('ha-icon'); xi.setAttribute('icon', 'mdi:close'); x.appendChild(xi);
        x.addEventListener('click', (e) => { e.preventDefault(); vals.splice(i, 1); onChange(vals); draw(); });
        c.appendChild(x); chips.appendChild(c);
      });
      const add = mk('button', 'chipbtn', '+ hinzufügen');
      add.addEventListener('click', (e) => { e.preventDefault(); if (box.querySelector('.picker')) return; box.appendChild(this.picker((id) => { box.querySelector('.picker').remove(); vals.push(id); onChange(vals); draw(); }, domains)); });
      chips.appendChild(add);
    };
    draw();
    box.appendChild(chips);
    return box;
  }

  // --- Kachel bearbeiten / hinzufügen ---------------------------------------------
  editItem(sec, idx) {
    let it = sec.items[idx];
    if (typeof it === 'string') it = { entity: it };
    const work = JSON.parse(JSON.stringify(it));
    const s = work.entity && this._hass.states[work.entity];
    const d = this.dialog(work.name || (s && s.attributes.friendly_name) || work.entity || work.type || 'Kachel', 'mdi:pencil');
    const special = work.type && !['appliance', 'ap'].includes(work.type);
    if (!special) d.body.appendChild(this.field('Entität', this.entField(work.entity, (v) => { work.entity = v; json.value = JSON.stringify(work, null, 2); })));
    const name = this.input(work.name, s ? s.attributes.friendly_name : 'Name');
    name.addEventListener('input', () => { work.name = name.value || undefined; json.value = JSON.stringify(work, null, 2); });
    d.body.appendChild(this.field('Name', name));
    const icon = this.input(work.icon, 'z. B. mdi:lamp – leer = automatisch');
    const prev = mk('ha-icon'); prev.setAttribute('icon', work.icon || 'mdi:help-circle-outline');
    const row = mk('div', 'irow'); row.append(icon, prev);
    icon.addEventListener('input', () => { work.icon = icon.value || undefined; prev.setAttribute('icon', icon.value || 'mdi:help-circle-outline'); json.value = JSON.stringify(work, null, 2); });
    d.body.appendChild(this.field('Symbol', row, 'Namen von https://pictogrammers.com/library/mdi/ mit „mdi:“ davor'));
    const size = mk('select', 'inp');
    for (const [v, t] of [['', 'automatisch'], ['1', '1 Spalte'], ['2', '2 Spalten'], ['full', 'ganze Breite']]) { const o = mk('option', null, t); o.value = v; size.appendChild(o); }
    size.value = work.size == null ? '' : String(work.size);
    size.addEventListener('change', () => { work.size = size.value === '' ? undefined : size.value === 'full' ? 'full' : Number(size.value); json.value = JSON.stringify(work, null, 2); });
    d.body.appendChild(this.field('Breite', size));
    if (domainOf(work.entity) === 'light') {
      const cb = mk('input'); cb.type = 'checkbox'; cb.checked = !!work.ambient;
      cb.addEventListener('change', () => { work.ambient = cb.checked || undefined; json.value = JSON.stringify(work, null, 2); });
      const l = mk('label', 'cbrow'); l.append(cb, mk('span', null, 'Dauerlicht (zählt nicht als „Licht an“, wird nicht mitgeschaltet)'));
      d.body.appendChild(l);
    }
    const json = mk('textarea', 'inp code'); json.value = JSON.stringify(work, null, 2); json.spellcheck = false;
    const det = mk('details', 'adv'); det.appendChild(mk('summary', null, 'Erweitert (alle Optionen als JSON)')); det.appendChild(json);
    if (special) det.open = true;
    d.body.appendChild(det);
    d.btn('Abbrechen', '', () => d.close());
    d.btn('Übernehmen', 'primary', () => {
      let out;
      try { out = JSON.parse(json.value); } catch (e) { this.toast(`JSON fehlerhaft: ${e.message}`); return; }
      Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
      sec.items[idx] = out;
      d.close(); this.dirty();
    });
  }

  addItem(sec) {
    const d = this.dialog('Kachel hinzufügen', 'mdi:plus');
    const tpl = mk('select', 'inp');
    const TPL = {
      '': 'Entität auswählen (Kachelart automatisch)',
      rollo: 'Rollo aus drei Skripten (auf / halb / zu)',
      appliance: 'Haushaltsgerät (läuft seit …, Verbrauch)',
      waste: 'Müll (Tonnen mit Tagen bis zur Abholung)',
      ap: 'WLAN-Access-Point (Geräte, Zustand, Firmware)',
      card: 'Andere Lovelace-Karte (JSON)',
    };
    for (const [k, v] of Object.entries(TPL)) { const o = mk('option', null, v); o.value = k; tpl.appendChild(o); }
    d.body.appendChild(this.field('Art', tpl));
    const area = mk('div');
    d.body.appendChild(area);
    const SKEL = {
      rollo: { type: 'rollo', name: 'Rollo', up: 'script.…', half: 'script.…', down: 'script.…' },
      appliance: { type: 'appliance', entity: 'input_boolean.…', name: 'Gerät', icon: 'mdi:washing-machine', power: 'sensor.…_power', energy: 'sensor.…_energy' },
      waste: { type: 'waste', name: 'Müll', show_days: 1, entities: [{ entity: 'sensor.…', name: 'Restmüll' }] },
      ap: { type: 'ap', entity: 'sensor.…_clients', name: 'Access Point' },
      card: { type: 'card', card: { type: 'entities', entities: [] } },
    };
    let json = null;
    const draw = () => {
      area.innerHTML = '';
      json = null;
      if (!tpl.value) {
        area.appendChild(this.picker((id) => {
          const s = this._hass.states[id];
          sec.items.push({ entity: id, name: (s && s.attributes.friendly_name) || undefined });
          d.close(); this.dirty();
        }));
      } else {
        json = mk('textarea', 'inp code'); json.spellcheck = false; json.value = JSON.stringify(SKEL[tpl.value], null, 2);
        area.appendChild(this.field('Vorlage anpassen (Entitäten eintragen)', json, 'Entitäts-IDs findest du über die Suche bei einer normalen Kachel oder in HA unter Entitäten.'));
      }
    };
    tpl.addEventListener('change', draw);
    draw();
    d.btn('Abbrechen', '', () => d.close());
    d.btn('Hinzufügen', 'primary', () => {
      if (!json) { this.toast('Bitte oben eine Entität antippen.'); return; }
      let out; try { out = JSON.parse(json.value); } catch (e) { this.toast(`JSON fehlerhaft: ${e.message}`); return; }
      sec.items.push(out); d.close(); this.dirty();
    });
  }

  editSection(sec, list, opt = {}) {
    const isNew = !sec;
    const work = sec ? { ...sec } : { id: `sec-${Date.now().toString(36)}`, title: '', icon: 'mdi:door', items: [] };
    const glance = !!opt.glance;
    const d = this.dialog(isNew ? 'Abschnitt hinzufügen' : `Abschnitt „${work.title || ''}“`, 'mdi:view-grid-plus-outline');
    const title = this.input(work.title, 'z. B. Wohnzimmer');
    d.body.appendChild(this.field('Titel', title));
    let icon;
    if (!glance) {
      icon = this.input(work.icon, 'z. B. mdi:sofa-outline');
      const prev = mk('ha-icon'); prev.setAttribute('icon', work.icon || 'mdi:door');
      const row = mk('div', 'irow'); row.append(icon, prev);
      icon.addEventListener('input', () => prev.setAttribute('icon', icon.value || 'mdi:door'));
      d.body.appendChild(this.field('Symbol', row));
      const cb = mk('input'); cb.type = 'checkbox'; cb.checked = work.room !== false;
      cb.addEventListener('change', () => { work.room = cb.checked ? undefined : false; });
      const l = mk('label', 'cbrow'); l.append(cb, mk('span', null, 'Als Raum in der Übersicht zeigen'));
      d.body.appendChild(l);
      d.body.appendChild(this.field('Temperatur für die Raumübersicht', this.entField(work.temp, (v) => { work.temp = v; }, ['sensor', 'climate'])));
    }
    d.btn('Abbrechen', '', () => d.close());
    d.btn(isNew ? 'Hinzufügen' : 'Übernehmen', 'primary', () => {
      if (glance) { this.config.overview.glance_title = title.value || undefined; d.close(); this.dirty(); return; }
      work.title = title.value || 'Ohne Titel';
      work.icon = icon.value || undefined;
      if (work.temp === undefined) delete work.temp;
      if (work.room === undefined) delete work.room;
      if (isNew) list.push(work); else { Object.keys(sec).forEach((k) => delete sec[k]); Object.assign(sec, work); }
      d.close(); this.dirty();
    });
  }

  // --- Einstellungen ----------------------------------------------------------------
  editSettings() {
    const c = this.config;
    c.overview = c.overview || {};
    const ov = c.overview;
    const d = this.dialog('Einstellungen', 'mdi:cog-outline');
    const B = d.body;
    const name = this.input(c.name, 'leer = Vorname des HA-Benutzers');
    name.addEventListener('input', () => { c.name = name.value || undefined; });
    B.appendChild(this.field('Begrüßung', name));
    B.appendChild(this.field('Personen oben rechts', this.chipList(c.people, (v) => { c.people = v; }, ['person'])));
    B.appendChild(this.field('Wetter', this.entField(ov.weather, (v) => { ov.weather = v; }, ['weather'])));
    // Wer darf bearbeiten (nur Admins zur Auswahl)
    const edBox = mk('div', 'chips'); edBox.textContent = 'lädt …';
    B.appendChild(this.field('Bearbeiten erlaubt für', edBox, 'Nur Admins. Ohne Häkchen dürfen alle Admins bearbeiten.'));
    (this._real || this._hass).callWS({ type: 'config/auth/list' }).then((users) => {
      edBox.textContent = '';
      const sel = new Set(c.editors || []);
      for (const u of users.filter((x) => !x.system_generated && x.is_active && (x.group_ids || []).includes('system-admin'))) {
        const cb = mk('input'); cb.type = 'checkbox'; cb.checked = sel.has(u.id);
        cb.addEventListener('change', () => { if (cb.checked) sel.add(u.id); else sel.delete(u.id); c.editors = sel.size ? [...sel] : undefined; });
        const l = mk('label', 'cbrow'); l.append(cb, mk('span', null, u.name + (u.id === this._hass.user.id ? ' (du)' : ''))); edBox.appendChild(l);
      }
    }).catch(() => { edBox.textContent = 'Benutzerliste nicht verfügbar'; });
    B.appendChild(this.field('Heizungen in der Übersicht', this.chipList(ov.climate, (v) => { ov.climate = v; }, ['climate'])));
    const blur = mk('input'); blur.type = 'checkbox'; blur.checked = c.blur !== false;
    blur.addEventListener('change', () => { c.blur = blur.checked ? undefined : false; });
    const lb = mk('label', 'cbrow'); lb.append(blur, mk('span', null, 'Glas-Unschärfe (aus = matte Flächen, schneller auf schwachen Geräten)'));
    B.appendChild(lb);
    B.appendChild(mk('div', 'dsec', 'Am Tablet ausblenden'));
    const hide = new Set(ov.compact_hide || []);
    for (const [k, t] of [['lights', 'Hinweis „Lichter an“'], ['heat', 'Hinweis „Heizungen heizen“'], ['media', 'Hinweis „Musik/TV läuft“'], ['open', 'Hinweis „offen“'], ['waste', 'Hinweis „Müll“'], ['notice', 'Eigene Hinweise (Post, Alarmanlage …)'], ['maint', 'Hinweis „Wartung“ (Batterien, Störungen, Updates)']]) {
      const cb = mk('input'); cb.type = 'checkbox'; cb.checked = hide.has(k);
      cb.addEventListener('change', () => { if (cb.checked) hide.add(k); else hide.delete(k); ov.compact_hide = [...hide]; });
      const l = mk('label', 'cbrow'); l.append(cb, mk('span', null, t)); B.appendChild(l);
    }
    B.appendChild(mk('div', 'dsec', 'Energie jetzt'));
    ov.energy = ov.energy || {};
    for (const [k, t] of [['pv', 'Sonne (Leistung)'], ['pv_today', 'Sonne heute (kWh)'], ['home', 'Hausverbrauch (Leistung)'], ['grid', 'Netz (Leistung, + = Bezug)'], ['grid_import_today', 'Netzbezug heute (kWh)'], ['grid_export_today', 'Einspeisung heute (kWh)'], ['battery_soc', 'Akku Ladestand (%)'], ['battery_power', 'Akku Leistung (+ = laden)']]) {
      B.appendChild(this.field(t, this.entField(ov.energy[k], (v) => { ov.energy[k] = v; }, ['sensor'])));
    }
    B.appendChild(mk('div', 'dsec', 'Fortgeschritten'));
    const all = mk('textarea', 'inp code big'); all.spellcheck = false; all.value = JSON.stringify(c, null, 2);
    const det = mk('details', 'adv'); det.appendChild(mk('summary', null, 'Gesamte Konfiguration als JSON')); det.appendChild(all);
    let allDirty = false; all.addEventListener('input', () => { allDirty = true; });
    B.appendChild(det);
    const rb = mk('button', 'chipbtn'); const ri = mk('ha-icon'); ri.setAttribute('icon', 'mdi:backup-restore'); rb.append(ri, 'Letzte gespeicherte Fassung wiederherstellen');
    rb.addEventListener('click', (e) => { e.preventDefault(); this.restoreBackup(); });
    B.appendChild(rb);
    d.btn('Schließen', 'primary', () => {
      if (allDirty) {
        try { const n = JSON.parse(all.value); if (!Array.isArray(n.pages)) throw new Error('"pages" fehlt'); this.config = n; } catch (e) { this.toast(`JSON fehlerhaft: ${e.message}`); return; }
      }
      d.close(); this.dirty(); this.applyTheme(); this.peopleSig = null; this.updateHeader();
    });
  }

  // --- Übersicht ---------------------------------------------------------------
  renderOverview() {
    const c = this.config.overview || {};
    this.nowRow = mk('div', 'now-row');
    this.ovTop = mk('div', 'ovtop');
    this.body.appendChild(this.ovTop);
    this.ovTop.appendChild(this.nowRow);
    this.nowSig = null;
    if (c.glance && (c.glance.length || this.editing)) this.ovTop.appendChild(this.renderSection({ title: c.glance_title || 'Auf einen Blick', icon: 'mdi:eye-outline', items: c.glance }, { glance: true }));
    else if (this.editing) {
      const add = mk('button', 'addsec'); const ai = mk('ha-icon'); ai.setAttribute('icon', 'mdi:plus'); add.append(ai, 'Block „Auf einen Blick“ anlegen');
      add.addEventListener('click', () => { this.config.overview = this.config.overview || {}; this.config.overview.glance = []; this.dirty(); });
      this.ovTop.appendChild(add);
    }
    const ov = mk('div', 'ov');
    const colL = mk('div', 'col'); const colR = mk('div', 'col');
    ov.append(colL, colR);

    if (c.weather) {
      const w = mk('div', 'glass weather c-weather');
      this.wx = { el: w, last: null };
      w.addEventListener('click', () => this.moreInfo(c.weather));
      colL.appendChild(w);
      this.loadForecast(false);
    }
    if (c.energy) colR.appendChild(this.buildEnergy(c.energy));
    if (c.climate && c.climate.length) {
      const p = mk('div', 'glass panel c-climate');
      const h = mk('h3'); const i = mk('ha-icon'); i.setAttribute('icon', 'mdi:thermostat'); h.append(i, 'Heizung');
      p.appendChild(h);
      const list = mk('div', 'clist');
      const rows = c.climate.map((x) => {
        const it = typeof x === 'string' ? { entity: x } : x;
        const el = mk('div', 'cl'); const n = mk('div', 'n'); const v = mk('div', 'v');
        el.append(n, v); el.addEventListener('click', () => this.climateSheet(it.entity, it.name)); list.appendChild(el);
        return { it, el, n, v };
      });
      p.appendChild(list);
      this.tiles.push({ update: () => rows.forEach((r) => {
        const s = this.st(r.it.entity);
        r.n.textContent = r.it.name || nameOf(s, r.it.entity);
        const a = s ? s.attributes : {};
        r.v.innerHTML = '';
        r.v.append(a.current_temperature != null ? `${fmtNum(a.current_temperature, 1)}°` : '–', mk('small', null, a.temperature != null ? `  → ${fmtNum(a.temperature, 1)}°` : ok(s) ? '' : ' nicht erreichbar'));
        r.el.classList.toggle('heating', a.hvac_action === 'heating');
      }) });
      colR.appendChild(p);
    }
    if (c.rollos) {
      const p = mk('div', 'glass panel c-rollo');
      const h = mk('h3'); const i = mk('ha-icon'); i.setAttribute('icon', 'mdi:roller-shade'); h.append(i, 'Alle Rollos');
      p.appendChild(h);
      const g = mk('div', 'rollo-all');
      const b = (icon, label, ent) => {
        const x = mk('button', null); const ic = mk('ha-icon'); ic.setAttribute('icon', icon); x.append(ic, label);
        x.addEventListener('click', () => {
          if (!this.confirm(`rollo-${ent}`, `Nochmal tippen: Alle Rollos ${label.toLowerCase()}`)) return;
          this._hass.callService('script', 'turn_on', { entity_id: ent });
          this.toast(`Alle Rollos ${label.toLowerCase()}`);
        });
        g.appendChild(x);
      };
      if (c.rollos.up) b('mdi:arrow-up', 'Auf', c.rollos.up);
      if (c.rollos.down) b('mdi:arrow-down', 'Zu', c.rollos.down);
      p.appendChild(g);
      colL.appendChild(p);
    }
    this.ovTop.appendChild(ov);
    requestAnimationFrame(() => this.fitTop());
    setTimeout(() => this.fitTop(), 900);

    // Räume
    const sec = mk('div', 'section');
    const h = mk('div', 'sec-head');
    const hi = mk('ha-icon'); hi.setAttribute('icon', 'mdi:floor-plan'); h.append(hi, mk('h2', null, 'Räume'));
    sec.appendChild(h);
    const grid = mk('div', 'rooms');
    for (const p of this.config.pages) {
      const rooms = (p.sections || []).filter((s) => s.room !== false && p.rooms !== false && s.id);
      if (!rooms.length) continue;
      grid.appendChild(mk('div', 'floor-t', p.name));
      for (const r of rooms) grid.appendChild(this.buildRoom(p, r));
    }
    sec.appendChild(grid);
    this.body.appendChild(sec);
  }

  // --- Verbrauchsfenster für Haushaltsgeräte ------------------------------------
  closeSheet() {
    if (this.sheet) {
      const old = this.sheet; this.sheet = null;
      const f = this._flip; this._flip = null;
      if (f && f.bg === old.el) {
        // Öffnet gleich danach ein neues Fenster (z. B. „Verlauf“), ohne Rückdrehung schließen
        queueMicrotask(() => { if (this.sheet) { old.el.remove(); f.restore(); } else this.flipOut(f); });
      } else old.el.remove();
    }
    if (this._escKey) { window.removeEventListener('keydown', this._escKey); this._escKey = null; }
  }

  // --- Fenster mit Kacheln (Raum, Lichter), Rollo und großer Karte ------------------
  itemFor(id) {
    for (const { it } of this.allItems()) if (it && it.entity === id) return it;
    return null;
  }

  tilesSheet(title, icon, items, extra) {
    const dlg = this.dialog(title, icon);
    const box = dlg.body.parentNode; box.classList.add('wide');
    const grid = mk('div', 'grid');
    const tiles = [];
    for (const it of items) {
      const T = TILE_FOR(it); const t = new T(this, it);
      const o = typeof it === 'string' ? {} : it;
      if (o.size === 2) t.el.classList.add('w2');
      if (o.size === 'full') t.el.classList.add('wfull');
      grid.appendChild(t.el); tiles.push(t);
    }
    if (!items.length) grid.appendChild(mk('div', 'quiet', 'Nichts eingetragen.'));
    dlg.body.appendChild(grid);
    const live = () => tiles.forEach((t) => { try { t.update(); } catch (e) { /* egal */ } });
    live();
    if (this.sheet) this.sheet.update = live;
    if (extra) dlg.btn(extra[0], '', extra[1]);
    dlg.btn('Schließen', '', () => dlg.close());
  }

  roomSheet(page, sec) {
    this.tilesSheet(sec.title || 'Raum', sec.icon || 'mdi:door', sec.items || [], ['Zum Raum', () => { this.closeSheet(); this.go(page.id, sec.id); }]);
  }

  rolloSheet(it) {
    const dlg = this.dialog(it.name || 'Rollo', it.icon || 'mdi:roller-shade');
    const ctl = mk('div', 'sh-ctl rollo-ctl');
    const b = (label, icon, ent) => {
      if (!ent) return;
      const x = mk('button', 'dbtn big'); const i = mk('ha-icon'); i.setAttribute('icon', icon); x.append(i, label);
      x.addEventListener('click', () => { this._hass.callService('script', 'turn_on', { entity_id: ent }).catch((err) => this.toast(`Fehler: ${err.message || err}`)); this.toast(`${it.name || 'Rollo'}: ${label}`); });
      ctl.appendChild(x);
    };
    b('Auf', 'mdi:arrow-up', it.up); b('Halb', 'mdi:arrow-collapse-vertical', it.half); b('Zu', 'mdi:arrow-down', it.down);
    dlg.body.appendChild(ctl);
    const last = [it.up, it.half, it.down].filter(Boolean).map((e) => this._hass.states[e]).filter((x) => x && x.attributes.last_triggered)
      .sort((a, c) => new Date(c.attributes.last_triggered) - new Date(a.attributes.last_triggered))[0];
    if (last) dlg.body.appendChild(mk('div', 'quiet', `Zuletzt: ${nameOf(last, last.entity_id)} · ${this.when(new Date(last.attributes.last_triggered))}`));
    dlg.btn('Schließen', '', () => dlg.close());
  }

  cardSheet(item) {
    const c = item.card || {};
    const dlg = this.dialog(c.title || item.name || 'Karte', item.icon || (/graph|statistic|history/.test(c.type || '') ? 'mdi:chart-line' : 'mdi:card-text-outline'));
    const box = dlg.body.parentNode; box.classList.add('wide');
    const host = mk('div', 'cardhost big');
    dlg.body.appendChild(host);
    let inner = null;
    (async () => {
      try {
        const helpers = await window.loadCardHelpers();
        const cfg = { ...c }; delete cfg.title;
        inner = helpers.createCardElement(cfg);
        inner.hass = this._hass;
        host.appendChild(inner);
        glassifyCard(inner);
      } catch (e) { host.textContent = `Karte konnte nicht geladen werden: ${e.message || e}`; }
    })();
    if (this.sheet) this.sheet.update = () => { if (inner && inner.hass !== this._hass) inner.hass = this._hass; };
    dlg.btn('Schließen', '', () => dlg.close());
  }

  // --- Drehen: Kachel dreht sich um und wird zum Infofenster ---------------------
  // Nur transform und opacity werden animiert (läuft auf der Grafikkarte), Unschärfe ist währenddessen aus.
  // Bei genau ±90° steht die Fläche hochkant und wird sonst als senkrechter Strich gezeichnet, deshalb dort opacity 0.
  markOrigin(el) { this._origin = { el, t: performance.now() }; }

  flipGeo(R, T, rot) {
    const dx = (T.left + T.width / 2) - (R.left + R.width / 2);
    const dy = (T.top + T.height / 2) - (R.top + R.height / 2);
    return `perspective(1600px) translate3d(${dx}px, ${dy}px, 0) scale(${T.width / R.width}, ${T.height / R.height}) rotateY(${rot}deg)`;
  }

  flipGhost(tile, R) {
    const g = tile.cloneNode(true);
    const src = tile.querySelectorAll('ha-state-icon');
    g.querySelectorAll('ha-state-icon').forEach((x, i) => { if (src[i]) { x.hass = src[i].hass; x.stateObj = src[i].stateObj; } });
    g.classList.add('flip-ghost');
    g.style.left = `${R.left}px`; g.style.top = `${R.top}px`; g.style.width = `${R.width}px`; g.style.height = `${R.height}px`;
    g.style.animation = 'none'; g.style.transition = 'none';
    return g;
  }

  flipIn(bg) {
    const o = this._origin; this._origin = null;
    const box = bg.querySelector('.sheet');
    if (!o || performance.now() - o.t > 800 || !o.el.isConnected || !box || !box.animate) return;
    if (this.config.flip === false || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const O = o.el.getBoundingClientRect(); const F = box.getBoundingClientRect();
    if (!O.width || !O.height || !F.width || !F.height) return;
    const M = { left: (O.left + F.left) / 2, top: (O.top + F.top) / 2, width: (O.width + F.width) / 2, height: (O.height + F.height) / 2 };
    const D = this.config.flip_ms || 560;
    const dim = mk('div', 'flip-dim');
    bg.classList.add('flip', 'flipping'); bg.insertBefore(dim, bg.firstChild);
    const ghost = this.flipGhost(o.el, O); bg.appendChild(ghost);
    const tile = o.el; tile.style.visibility = 'hidden';
    const restore = () => { tile.style.visibility = ''; };
    const f = { bg, box, dim, tile, restore };
    this._flip = f;
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D, easing: 'ease-out' });
    const a1 = ghost.animate([{ transform: this.flipGeo(O, O, 0), opacity: 1 }, { opacity: 1, offset: 0.94 }, { transform: this.flipGeo(O, M, 90), opacity: 0 }], { duration: D / 2, easing: 'cubic-bezier(.45,0,.9,.6)', fill: 'forwards' });
    const a2 = box.animate([{ transform: this.flipGeo(F, M, -90), opacity: 0 }, { opacity: 1, offset: 0.06 }, { transform: this.flipGeo(F, F, 0), opacity: 1 }], { duration: D / 2, delay: D / 2, easing: 'cubic-bezier(.1,.4,.55,1)', fill: 'backwards' });
    a1.onfinish = () => ghost.remove();
    a2.onfinish = () => { if (this._flip === f) bg.classList.remove('flipping'); };
  }

  flipOut(f) {
    const { bg, box, dim, tile, restore } = f;
    if (!tile.isConnected || !box.animate) { bg.remove(); restore(); return; }
    const O = tile.getBoundingClientRect(); const F = box.getBoundingClientRect();
    if (!O.width || !F.width) { bg.remove(); restore(); return; }
    const M = { left: (O.left + F.left) / 2, top: (O.top + F.top) / 2, width: (O.width + F.width) / 2, height: (O.height + F.height) / 2 };
    const D = (this.config.flip_ms || 560) * 0.85;
    bg.classList.add('flipping'); bg.style.pointerEvents = 'none';
    tile.style.visibility = '';
    const ghost = this.flipGhost(tile, O); bg.appendChild(ghost);
    tile.style.visibility = 'hidden';
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: D, easing: 'ease-in', fill: 'forwards' });
    box.animate([{ transform: this.flipGeo(F, F, 0), opacity: 1 }, { opacity: 1, offset: 0.94 }, { transform: this.flipGeo(F, M, -90), opacity: 0 }], { duration: D / 2, easing: 'cubic-bezier(.45,0,.9,.6)', fill: 'forwards' });
    const a = ghost.animate([{ transform: this.flipGeo(O, M, 90), opacity: 0 }, { opacity: 1, offset: 0.06 }, { transform: this.flipGeo(O, O, 0), opacity: 1 }], { duration: D / 2, delay: D / 2, easing: 'cubic-bezier(.1,.4,.55,1)', fill: 'both' });
    a.onfinish = () => { restore(); bg.remove(); };
    setTimeout(() => { if (bg.isConnected) { restore(); bg.remove(); } }, D + 400);
  }

  applianceSheet(it) {
    this.closeSheet();
    const real = this._real || this._hass;
    const bg = mk('div', 'sheet-bg');
    const box = mk('div', 'sheet');
    bg.appendChild(box);
    bg.addEventListener('click', (e) => { if (e.target === bg) this.closeSheet(); });
    this._escKey = (e) => { if (e.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico'); const i = mk('ha-icon'); i.setAttribute('icon', it.icon || 'mdi:power-plug-outline'); ic.appendChild(i);
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); const tn = mk('div', 'sh-name', it.name || nameOf(this.st(it.entity), it.entity)); const tsub = mk('div', 'sh-sub');
    ttl.append(tn, tsub);
    head.append(ic, ttl, close);
    const grid = mk('div', 'estats');
    const stat = (label, icon) => {
      const x = mk('div', 'estat'); const k = mk('div', 'k'); const kk = mk('ha-icon'); kk.setAttribute('icon', icon); k.append(kk, label);
      const v = mk('div', 'v', '…'); const sub = mk('div', 's'); x.append(k, v, sub); grid.appendChild(x); return { v, s: sub };
    };
    const sNow = stat('Jetzt', 'mdi:flash-outline');
    const sDay = stat('Heute', 'mdi:calendar-today');
    const sWeek = stat('7 Tage', 'mdi:calendar-week');
    const sMonth = stat('30 Tage', 'mdi:calendar-month');
    const runs = mk('div', 'sh-runs', 'Läufe werden geladen …');
    const chartT = mk('div', 'sh-ct', 'Verbrauch pro Tag');
    const chart = mk('div', 'bars');
    const more = mk('button', 'chipbtn'); const mi = mk('ha-icon'); mi.setAttribute('icon', 'mdi:chart-line'); more.append(mi, 'Verlauf in Home Assistant');
    more.addEventListener('click', () => { const id = it.energy || it.power; this.closeSheet(); this.haMoreInfo(id); });
    box.append(head, grid, runs, chartT, chart, more);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    const kwh = (v, d = 2) => (v === null || v === undefined ? '–' : `${fmtNum(v, d)} kWh`);
    const live = () => {
      const s = this.st(it.entity);
      const run = s && ['on', 'running', 'run'].includes(String(s.state).toLowerCase());
      tsub.textContent = !s ? '' : run ? `Läuft seit ${this.since(s)}` : s.state === 'off' ? `Aus seit ${this.when(this.changedAt(it.entity) || new Date(s.last_changed))}` : (STATE_DE[s.state] || s.state);
      const pw = it.power ? powerW(this.st(it.power)) : null;
      sNow.v.textContent = pw === null ? '–' : fmtPower(pw);
      sNow.s.textContent = run ? 'läuft' : 'Standby';
      const today = it.energy ? num(this.st(it.energy)) : null;
      sDay.v.textContent = kwh(today);
      this._sheetToday = today;
    };
    this.sheet = { el: bg, update: live };
    live();
    if (!it.energy || !real.callWS) { sWeek.v.textContent = '–'; sMonth.v.textContent = '–'; runs.textContent = ''; return; }
    const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const now = new Date(); const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
    real.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(midnight.getTime() - 30 * 86400000).toISOString(), period: 'day', types: ['change'], statistic_ids: [it.energy], units: { energy: 'kWh' } })
      .then((r) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const byDay = {};
        for (const x of (r && r[it.energy]) || []) { const d = new Date(x.start); if (d < midnight) byDay[dayKey(d)] = (byDay[dayKey(d)] || 0) + (x.change || 0); }
        const today = this._sheetToday ?? 0;
        byDay[dayKey(midnight)] = today;
        const sumDays = (n) => { let t = 0; for (let i = 0; i < n; i++) t += byDay[dayKey(new Date(midnight.getTime() - i * 86400000))] || 0; return t; };
        sWeek.v.textContent = kwh(sumDays(7), 1); sWeek.s.textContent = `Ø ${fmtNum(sumDays(7) / 7, 2)} kWh/Tag`;
        sMonth.v.textContent = kwh(sumDays(30), 1); sMonth.s.textContent = `Ø ${fmtNum(sumDays(30) / 30, 2)} kWh/Tag`;
        const days = Array.from({ length: 14 }, (_, i) => new Date(midnight.getTime() - (13 - i) * 86400000));
        const vals = days.map((d) => byDay[dayKey(d)] || 0);
        const max = Math.max(0.1, ...vals);
        chart.innerHTML = '';
        days.forEach((d, i) => {
          const b = mk('div', `bar${i === 13 ? ' today' : ''}`);
          const v = vals[i];
          b.append(mk('span', null, v >= 0.05 ? fmtNum(v, 1) : ''), (() => { const x = mk('i'); x.style.height = `${Math.max(v > 0 ? 3 : 1, (v / max) * 100)}%`; return x; })(), mk('b', null, i === 13 ? 'heute' : d.toLocaleDateString(LOCALE, { weekday: 'short' }).slice(0, 2)));
          b.title = `${d.toLocaleDateString(LOCALE)}: ${fmtNum(v, 2)} kWh`;
          chart.appendChild(b);
        });
      }).catch(() => { chart.textContent = 'Statistik nicht verfügbar'; });
    // Läufe aus dem Verlauf des Laufstatus, Verbrauch je Lauf aus der 5-Minuten-Statistik
    const from = new Date(now.getTime() - 10 * 86400000);
    Promise.all([
      real.callWS({ type: 'history/history_during_period', start_time: from.toISOString(), end_time: now.toISOString(), entity_ids: [it.entity], minimal_response: true, no_attributes: true, significant_changes_only: false }),
      real.callWS({ type: 'recorder/statistics_during_period', start_time: from.toISOString(), period: '5minute', types: ['change'], statistic_ids: [it.energy], units: { energy: 'kWh' } }),
    ]).then(([h, st5]) => {
      if (!this.sheet || this.sheet.el !== bg) return;
      const arr = (h && h[it.entity]) || [];
      const list = []; let start = null;
      for (const x of arr) {
        if (BAD.has(x.s)) continue;
        const t = new Date((x.lc ?? x.lu) * 1000);
        if (x.s === 'on' && !start) start = t;
        else if (x.s !== 'on' && start) { list.push([start, t]); start = null; }
      }
      if (start) list.push([start, null]);
      const five = ((st5 && st5[it.energy]) || []).map((x) => [x.start, x.change || 0]);
      const energyOf = (a, b) => five.filter(([t]) => t >= a.getTime() - 300000 && t < (b ? b.getTime() : Date.now())).reduce((acc, [, c]) => acc + c, 0);
      const done = list.filter(([, b]) => b);
      if (!list.length) { runs.textContent = 'Keine Läufe in den letzten 10 Tagen.'; return; }
      const [a, b] = list[list.length - 1];
      const dur = Math.round(((b || new Date()) - a) / 60000);
      const durT = dur >= 60 ? `${Math.floor(dur / 60)} h ${dur % 60} min` : `${dur} min`;
      runs.innerHTML = '';
      const l1 = mk('div', 'sh-run');
      l1.append(mk('b', null, b ? 'Letzter Lauf' : 'Aktueller Lauf'), mk('span', null, `${this.when(a)}${b ? ` – ${b.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}` : ''} · ${durT} · ${fmtNum(energyOf(a, b), 2)} kWh`));
      runs.appendChild(l1);
      if (done.length) {
        const tot = done.reduce((acc, [x, y]) => acc + energyOf(x, y), 0);
        const avgMin = Math.round(done.reduce((acc, [x, y]) => acc + (y - x), 0) / done.length / 60000);
        const l2 = mk('div', 'sh-run');
        l2.append(mk('b', null, '10 Tage'), mk('span', null, `${done.length} ${done.length === 1 ? 'Lauf' : 'Läufe'} · Ø ${fmtNum(tot / done.length, 2)} kWh · Ø ${avgMin >= 60 ? `${Math.floor(avgMin / 60)} h ${avgMin % 60} min` : `${avgMin} min`}`));
        runs.appendChild(l2);
      }
    }).catch(() => { runs.textContent = ''; });
  }

  // --- Allgemeines Detailfenster -------------------------------------------------------------
  isActive(id, s) {
    if (!s) return false;
    const d = domainOf(id);
    if (d === 'cover') return ['open', 'opening', 'closing'].includes(s.state);
    if (d === 'media_player') return ['playing', 'on'].includes(s.state);
    if (d === 'lock') return s.state === 'unlocked';
    if (d === 'person' || d === 'device_tracker') return s.state === 'home';
    if (d === 'vacuum') return s.state === 'cleaning';
    return s.state === 'on';
  }

  stateLabel(id, state, s) {
    const d = domainOf(id);
    if (d === 'binary_sensor') {
      const t = BIN[this.dcOf(id)];
      if (t && (state === 'on' || state === 'off')) return state === 'on' ? t[0] : t[1];
    }
    if (STATE_DE[state]) return STATE_DE[state];
    if (s && !isNaN(Number(state)) && s.attributes.unit_of_measurement) return `${fmtNum(Number(state))} ${s.attributes.unit_of_measurement}`;
    return state;
  }

  async histOf(id, hours, attrs) {
    const real = this._real || this._hass;
    if (this.config.demo_states && this.config.demo_states[id]) return [];
    const r = await real.callWS({ type: 'history/history_during_period', start_time: new Date(Date.now() - hours * 3600000).toISOString(), end_time: new Date().toISOString(), entity_ids: [id], minimal_response: !attrs, no_attributes: !attrs, significant_changes_only: false });
    return ((r && r[id]) || []).map((x) => ({ t: (x.lc ?? x.lu) * 1000, s: x.s, a: x.a }));
  }

  dur(ms) {
    if (!ms) return '0 min';
    const m = Math.round(ms / 60000);
    if (m < 1) return '< 1 min';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 48) return `${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
    return `${Math.floor(h / 24)} Tage`;
  }

  // Zeitleiste über 24 h: aktive Zeiten farbig
  svgTimeline(box, pts, id, t0, t1, tint) {
    const W = 600, Hh = 44, top = 4, bh = 22;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); svg.appendChild(e); return e; };
    const X = (t) => ((t - t0) / (t1 - t0)) * W;
    el('rect', { x: 0, y: top, width: W, height: bh, rx: 6, class: 'tl-bg' });
    for (let k = 0; k < pts.length; k++) {
      const a = Math.max(t0, pts[k].t); const b = k + 1 < pts.length ? pts[k + 1].t : t1;
      if (b <= t0) continue;
      const fake = { state: pts[k].s, attributes: {} };
      const cls = BAD.has(pts[k].s) ? 'tl-na' : this.isActive(id, fake) ? 'tl-on' : null;
      if (cls) { const r = el('rect', { x: X(a), y: top, width: Math.max(1.5, X(b) - X(a)), height: bh, class: cls }); if (cls === 'tl-on' && tint) r.style.fill = tint; }
    }
    for (let h = 0; h <= 4; h++) {
      const t = t0 + ((t1 - t0) * h) / 4;
      el('text', { x: X(t), y: Hh - 3, class: 'tl', 'text-anchor': h === 0 ? 'start' : h === 4 ? 'end' : 'middle' }).textContent = h === 4 ? 'jetzt' : new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    }
    box.innerHTML = ''; box.appendChild(svg);
  }

  // Linie über 24 h für Zahlenwerte
  svgLine(box, pts, t0, t1, unit, tint) {
    const vals = pts.map((p) => p.v).filter((v) => typeof v === 'number' && isFinite(v));
    if (!vals.length) { box.textContent = 'Kein Verlauf vorhanden.'; return; }
    const W = 600, Hh = 150, padL = 40, padR = 8, padT = 10, padB = 22;
    let lo = Math.min(...vals); let hi = Math.max(...vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const X = (t) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
    const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (Hh - padT - padB);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); svg.appendChild(e); return e; };
    const digits = Math.abs(hi) >= 100 ? 0 : 1;
    for (let g = 0; g <= 2; g++) {
      const v = lo + ((hi - lo) * g) / 2; const y = Y(v);
      el('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'gl' });
      el('text', { x: padL - 6, y: y + 4, class: 'tl', 'text-anchor': 'end' }).textContent = fmtNum(v, digits);
    }
    for (let h = 0; h <= 4; h++) {
      const t = t0 + ((t1 - t0) * h) / 4;
      el('text', { x: X(t), y: Hh - 6, class: 'tl', 'text-anchor': h === 0 ? 'start' : h === 4 ? 'end' : 'middle' }).textContent = h === 4 ? 'jetzt' : new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    }
    let d = '';
    for (const p of pts) { if (typeof p.v !== 'number' || !isFinite(p.v)) continue; d += `${d ? 'L' : 'M'}${X(Math.max(t0, p.t)).toFixed(1)},${Y(p.v).toFixed(1)}`; }
    const last = [...pts].reverse().find((p) => typeof p.v === 'number');
    if (last) d += `L${X(t1).toFixed(1)},${Y(last.v).toFixed(1)}`;
    const area = el('path', { d: `${d}L${X(t1).toFixed(1)},${Y(lo).toFixed(1)}L${X(Math.max(t0, pts[0].t)).toFixed(1)},${Y(lo).toFixed(1)}Z`, class: 'la' });
    const line = el('path', { d, class: 'lc' });
    if (tint) { line.style.stroke = tint; area.style.fill = tint; }
    box.innerHTML = ''; box.appendChild(svg);
    void unit;
  }

  entitySheet(id, item) {
    this.closeSheet();
    const H = this._hass;
    const s0 = this.st(id);
    const d = domainOf(id);
    const dc = this.dcOf(id) || (s0 && s0.attributes.device_class);
    const bg = mk('div', 'sheet-bg'); const box = mk('div', 'sheet'); bg.appendChild(box);
    bg.addEventListener('click', (ev) => { if (ev.target === bg) this.closeSheet(); });
    this._escKey = (ev) => { if (ev.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico');
    let icEl;
    if (item.icon) { icEl = mk('ha-icon'); icEl.setAttribute('icon', item.icon); } else { icEl = document.createElement('ha-state-icon'); icEl.hass = H; icEl.stateObj = s0; }
    ic.appendChild(icEl);
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); const tsub = mk('div', 'sh-sub');
    ttl.append(mk('div', 'sh-name', item.name || nameOf(s0, id)), tsub);
    head.append(ic, ttl, close);
    const ctl = mk('div', 'sh-ctl');
    const stats = mk('div', 'estats');
    const chartT = mk('div', 'sh-ct');
    const chart = mk('div', 'sh-line');
    const list = mk('div', 'sh-runs');
    const more = mk('button', 'chipbtn'); const mo = mk('ha-icon'); mo.setAttribute('icon', 'mdi:open-in-new'); more.append(mo, 'Mehr in Home Assistant');
    more.addEventListener('click', () => { this.closeSheet(); this.haMoreInfo(id); });
    box.append(head, ctl, stats, chartT, chart, list, more);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    const call = (dom, svc, data = {}) => H.callService(dom, svc, { entity_id: id, ...data }).catch((err) => this.toast(`Fehler: ${err.message || err}`));
    const bigBtn = (label, icon, fn, cls) => { const b = mk('button', `dbtn ${cls || ''}`); const i = mk('ha-icon'); i.setAttribute('icon', icon); b.append(i, label); b.addEventListener('click', fn); ctl.appendChild(b); return b; };
    const stat = (lab, icon) => { const x = mk('div', 'estat'); const k = mk('div', 'k'); const kk = mk('ha-icon'); kk.setAttribute('icon', icon); k.append(kk, lab); const v = mk('div', 'v', '…'); const sub = mk('div', 's'); x.append(k, v, sub); stats.appendChild(x); return { v, s: sub }; };
    const numeric = d === 'sensor' && s0 && !isNaN(Number(s0.state)) && s0.attributes.unit_of_measurement;
    const tints = { light: 'var(--amber)', switch: 'var(--teal)', input_boolean: 'var(--teal)', fan: 'var(--teal)', media_player: 'var(--violet)', cover: 'var(--blue)', binary_sensor: BIN[dc] && BIN[dc][2] ? 'var(--red)' : 'var(--teal)', lock: 'var(--red)', person: 'var(--green)' };
    const tint = tints[d] || 'var(--teal)';
    ic.style.background = tint; ic.style.color = '#fff';
    // Steuerung je nach Art
    let toggleBtn = null, slider = null, posSlider = null, img = null, volSlider = null, playBtn = null, optBox = null;
    if (['light', 'switch', 'input_boolean', 'fan', 'siren', 'humidifier'].includes(d)) {
      toggleBtn = bigBtn('', 'mdi:power', () => call('homeassistant', 'toggle'), 'big');
      const modes = (s0 && s0.attributes.supported_color_modes) || [];
      if (d === 'light' && modes.some((m) => m !== 'onoff')) {
        slider = new Slider((v, fin) => { if (v <= 0) { if (fin) call('light', 'turn_off'); return; } call('light', 'turn_on', { brightness_pct: Math.max(1, Math.round(v)) }); }, 'mdi:brightness-6');
        slider.el.classList.add('wide'); ctl.appendChild(slider.el);
      }
      if (d === 'fan' && s0 && s0.attributes.percentage != null) {
        slider = new Slider((v) => call('fan', 'set_percentage', { percentage: Math.round(v) }), 'mdi:fan');
        slider.el.classList.add('wide'); ctl.appendChild(slider.el);
      }
    } else if (d === 'cover') {
      const sf = (s0 && s0.attributes.supported_features) || 0;
      bigBtn('Öffnen', 'mdi:arrow-up', () => call('cover', 'open_cover'));
      if (sf & 8) bigBtn('Stopp', 'mdi:stop', () => call('cover', 'stop_cover'));
      bigBtn('Schließen', 'mdi:arrow-down', () => call('cover', 'close_cover'));
      if (sf & 4) { posSlider = new Slider((v, fin) => { if (fin) call('cover', 'set_cover_position', { position: Math.round(v) }); }, 'mdi:arrow-expand-vertical'); posSlider.el.classList.add('wide'); ctl.appendChild(posSlider.el); }
    } else if (d === 'lock') {
      bigBtn('Verriegeln', 'mdi:lock', () => call('lock', 'lock'));
      bigBtn('Aufschließen', 'mdi:lock-open-variant', () => { if (this.confirm(`unlock-${id}`, 'Nochmal tippen zum Aufschließen')) call('lock', 'unlock'); });
    } else if (['script', 'scene', 'button', 'input_button', 'automation'].includes(d)) {
      const svc = { script: ['script', 'turn_on'], scene: ['scene', 'turn_on'], button: ['button', 'press'], input_button: ['input_button', 'press'], automation: ['automation', 'trigger'] }[d];
      bigBtn(d === 'automation' ? 'Jetzt auslösen' : 'Ausführen', 'mdi:play', () => { call(svc[0], svc[1]); this.toast('Ausgelöst'); }, 'primary big');
    } else if (d === 'media_player') {
      const art = mk('div', 'sh-art'); ctl.appendChild(art);
      const row = mk('div', 'sh-media');
      const b = (icon, svc) => { const x = mk('button', 'roundbtn'); const i = mk('ha-icon'); i.setAttribute('icon', icon); x.appendChild(i); x.addEventListener('click', () => call('media_player', svc)); row.appendChild(x); return x; };
      b('mdi:skip-previous', 'media_previous_track'); playBtn = b('mdi:play', 'media_play_pause'); playBtn.classList.add('main'); b('mdi:skip-next', 'media_next_track'); b('mdi:power', 'toggle');
      ctl.appendChild(row);
      volSlider = new Slider((v) => call('media_player', 'volume_set', { volume_level: Math.round(v) / 100 }), 'mdi:volume-high');
      volSlider.el.classList.add('wide'); ctl.appendChild(volSlider.el);
      const srcs = (s0 && s0.attributes.source_list) || [];
      if (srcs.length) {
        optBox = mk('div', 'chips'); ctl.appendChild(optBox);
        for (const o of srcs.slice(0, 16)) { const x = mk('button', 'chipbtn', o); x.dataset.v = o; x.addEventListener('click', () => call('media_player', 'select_source', { source: o })); optBox.appendChild(x); }
      }
      this.sheetMedia = art;
    } else if (d === 'camera') {
      img = mk('img', 'sh-cam'); ctl.appendChild(img);
    } else if (d === 'select' || d === 'input_select') {
      optBox = mk('div', 'chips'); ctl.appendChild(optBox);
      for (const o of (s0 && s0.attributes.options) || []) { const x = mk('button', 'chipbtn', o); x.dataset.v = o; x.addEventListener('click', () => call(d, 'select_option', { option: o })); optBox.appendChild(x); }
    } else if (d === 'number' || d === 'input_number') {
      const a = (s0 && s0.attributes) || {};
      const r = mk('input', 'range'); r.type = 'range'; r.min = a.min ?? 0; r.max = a.max ?? 100; r.step = a.step ?? 1; r.value = s0 ? s0.state : 0;
      const unit = a.unit_of_measurement || '';
      const fmt = (v) => `${fmtNum(Number(v), String(a.step ?? 1).includes('.') ? 1 : 0)}${unit ? ` ${unit}` : ''}`;
      const rv = mk('span', 'sh-setv', s0 ? fmt(s0.state) : '');
      r.addEventListener('input', () => { rv.textContent = fmt(r.value); });
      r.addEventListener('change', () => call(d, 'set_value', { value: Number(r.value) }));
      // −/+ für feine Schritte, gesendet wird kurz nach dem letzten Tippen
      const send = debounce(() => call(d, 'set_value', { value: Number(r.value) }), 900);
      const btn = (icon, dir) => {
        const x = mk('button', 'roundbtn'); const i = mk('ha-icon'); i.setAttribute('icon', icon); x.appendChild(i);
        x.addEventListener('click', () => {
          const stp = Number(a.step ?? 1) || 1;
          const v = Math.min(Number(r.max), Math.max(Number(r.min), Math.round((Number(r.value) + dir * stp) * 100) / 100));
          r.value = v; rv.textContent = fmt(v); send();
        });
        return x;
      };
      const rowr = mk('div', 'irow'); rowr.append(btn('mdi:minus', -1), r, btn('mdi:plus', 1), rv); ctl.appendChild(rowr);
    }
    if (!ctl.children.length) ctl.style.display = 'none';
    // Live-Werte
    const live = () => {
      const s = this.st(id);
      if (icEl.stateObj !== undefined) { icEl.hass = this._hass; icEl.stateObj = s; }
      if (!s) { tsub.textContent = 'nicht gefunden'; return; }
      const on = this.isActive(id, s);
      ic.style.background = on || numeric ? tint : 'var(--well)'; ic.style.color = on || numeric ? '#fff' : 'var(--fg2)';
      tsub.textContent = `${this.stateLabel(id, s.state, s)} · seit ${this.since(s)}`;
      if (toggleBtn) { toggleBtn.lastChild.textContent = on ? 'Ausschalten' : 'Einschalten'; toggleBtn.classList.toggle('primary', !on); }
      if (slider && d === 'light') { const pct = on && s.attributes.brightness != null ? Math.round((s.attributes.brightness / 255) * 100) : 0; slider.set(pct, on ? `${pct} %` : 'Aus'); }
      if (slider && d === 'fan') slider.set(s.attributes.percentage || 0, `${s.attributes.percentage || 0} %`);
      if (posSlider && s.attributes.current_position != null) posSlider.set(s.attributes.current_position, `${s.attributes.current_position} % offen`);
      if (img && s.attributes.access_token && (!img._t || Date.now() - img._t > 2000)) { img._t = Date.now(); img.src = `/api/camera_proxy/${id}?token=${s.attributes.access_token}&t=${img._t}`; }
      if (d === 'media_player') {
        const a = s.attributes; const pic = a.entity_picture;
        this.sheetMedia.style.backgroundImage = pic ? `url("${pic}")` : '';
        this.sheetMedia.textContent = pic ? '' : (a.media_title || '');
        this.sheetMedia.style.display = pic ? '' : 'none';
        tsub.textContent = [a.media_title, a.media_artist || a.app_name || a.source, this.stateLabel(id, s.state, s)].filter(Boolean).join(' · ');
        playBtn.firstChild.setAttribute('icon', s.state === 'playing' ? 'mdi:pause' : 'mdi:play');
        if (a.volume_level != null) volSlider.set(a.volume_level * 100, `${Math.round(a.volume_level * 100)} %`);
      }
      if (optBox) for (const b of optBox.children) b.classList.toggle('sel', b.dataset.v === (d === 'media_player' ? s.attributes.source : s.state));
    };
    this.sheet = { el: bg, update: live };
    live();
    if (img) { const tick = setInterval(() => { if (!bg.isConnected) { clearInterval(tick); return; } live(); }, 2000); }
    // Verlauf
    const now = Date.now(); const t0 = now - 86400000;
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    if (numeric) {
      chartT.textContent = 'Letzte 24 Stunden';
      const sMin = stat('Tiefster', 'mdi:arrow-down'); const sMax = stat('Höchster', 'mdi:arrow-up'); const sAvg = stat('Durchschnitt', 'mdi:approximately-equal');
      const unit = s0.attributes.unit_of_measurement;
      this.histOf(id, 24).then((pts) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const p = pts.map((x) => ({ t: x.t, v: Number(x.s) })).filter((x) => isFinite(x.v));
        // Mittelwert zeitgewichtet
        const vals = p.map((x) => x.v);
        if (!vals.length) { sMin.v.textContent = sMax.v.textContent = sAvg.v.textContent = '–'; return; }
        let sum = 0, tot = 0;
        for (let k = 0; k < p.length; k++) { const a = Math.max(t0, p[k].t); const b = k + 1 < p.length ? p[k + 1].t : now; if (b > a) { sum += p[k].v * (b - a); tot += b - a; } }
        const f = (v) => (unit === 'W' || unit === 'kW' ? fmtPower(unit === 'kW' ? v * 1000 : v) : `${fmtNum(v)} ${unit}`);
        sMin.v.textContent = f(Math.min(...vals)); sMax.v.textContent = f(Math.max(...vals)); sAvg.v.textContent = tot ? f(sum / tot) : '–';
        this.svgLine(chart, p, t0, now, unit, tint);
      }).catch(() => { chart.textContent = 'Verlauf nicht verfügbar.'; });
    } else if (d !== 'camera') {
      const timeline = ['binary_sensor', 'light', 'switch', 'input_boolean', 'fan', 'cover', 'media_player', 'lock', 'person', 'device_tracker', 'siren', 'humidifier', 'vacuum'].includes(d);
      chartT.textContent = timeline ? 'Letzte 24 Stunden' : 'Letzte Änderungen';
      let sOn, sCnt;
      if (timeline) {
        const word = d === 'binary_sensor' ? (BIN[dc] ? BIN[dc][0].toLowerCase() : 'an') : d === 'cover' ? 'offen' : d === 'media_player' ? 'gespielt' : d === 'person' ? 'zu Hause' : 'an';
        sOn = stat(`Heute ${word}`, 'mdi:timer-outline');
        const cntLabel = d === 'binary_sensor' ? (['door', 'window', 'opening', 'garage_door'].includes(dc) ? 'Heute geöffnet' : 'Heute ausgelöst') : d === 'cover' ? 'Heute geöffnet' : d === 'media_player' ? 'Heute gestartet' : d === 'person' || d === 'device_tracker' ? 'Heute angekommen' : 'Heute eingeschaltet';
        sCnt = stat(cntLabel, 'mdi:counter');
      }
      this.histOf(id, 72).then((pts) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const ch = []; let prev;
        for (const x of pts) { if (x.s !== prev) { ch.push(x); prev = x.s; } }
        if (timeline) {
          this.svgTimeline(chart, ch, id, t0, now, tint);
          let onMs = 0, cnt = 0;
          for (let k = 0; k < ch.length; k++) {
            const act = this.isActive(id, { state: ch[k].s, attributes: {} });
            const a = Math.max(midnight.getTime(), ch[k].t); const b = k + 1 < ch.length ? ch[k + 1].t : now;
            if (act && b > a) onMs += b - a;
            if (act && ch[k].t >= midnight.getTime() && !(k > 0 && this.isActive(id, { state: ch[k - 1].s, attributes: {} }))) cnt++;
          }
          sOn.v.textContent = this.dur(onMs); sCnt.v.textContent = `${cnt}×`;
        } else chart.style.display = 'none';
        list.innerHTML = '';
        const real = []; for (const x of ch) { if (BAD.has(x.s)) continue; if (real.length && real[real.length - 1].s === x.s) continue; real.push(x); }
        const recent = real.slice(-9).reverse();
        recent.forEach((x, k) => {
          const next = k === 0 ? now : recent[k - 1].t;
          const l = mk('div', 'sh-run');
          l.append(mk('b', null, this.when(new Date(x.t))), mk('span', null, `${this.stateLabel(id, x.s, s0)} · ${k === 0 ? 'seit ' : ''}${this.dur(next - x.t)}`));
          list.appendChild(l);
        });
        if (!recent.length) list.appendChild(mk('div', 'sh-run', 'Keine Änderungen in den letzten 3 Tagen.'));
      }).catch(() => { list.textContent = 'Verlauf nicht verfügbar.'; });
    } else { chartT.style.display = 'none'; chart.style.display = 'none'; }
    if (!stats.children.length) stats.style.display = 'none';
  }

  // --- Lüftungsfenster: Steuerung, Feuchte, Entfeuchtung pro Tag ---------------------------
  ventSheet(it) {
    this.closeSheet();
    const H = this._hass; const real = this._real || H;
    const k = ventKeys(it); const id = k.fan;
    const g = (e) => (e ? this._hass.states[e] : null);
    const bg = mk('div', 'sheet-bg'); const box = mk('div', 'sheet'); bg.appendChild(box);
    bg.addEventListener('click', (ev) => { if (ev.target === bg) this.closeSheet(); });
    this._escKey = (ev) => { if (ev.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico'); const icEl = mk('ha-icon'); icEl.setAttribute('icon', it.icon || 'mdi:fan'); ic.appendChild(icEl);
    ic.style.background = 'var(--teal)'; ic.style.color = '#fff';
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); const tsub = mk('div', 'sh-sub');
    ttl.append(mk('div', 'sh-name', it.name || nameOf(g(id), id)), tsub);
    head.append(ic, ttl, close);
    const ctl = mk('div', 'sh-ctl');
    const stats = mk('div', 'estats');
    const stats2 = mk('div', 'estats');
    const chartT = mk('div', 'sh-ct', 'Luftfeuchte im Raum, letzte 24 Stunden');
    const chart = mk('div', 'sh-line');
    const barT = mk('div', 'sh-ct', 'Entfeuchtung pro Tag (Liter Wasser aus der Raumluft)');
    const bars = mk('div', 'bars short');
    const note = mk('div', 'sh-sub');
    const more = mk('button', 'chipbtn'); const mo = mk('ha-icon'); mo.setAttribute('icon', 'mdi:open-in-new'); more.append(mo, 'Mehr in Home Assistant');
    more.addEventListener('click', () => { this.closeSheet(); this.haMoreInfo(id); });
    box.append(head, ctl, stats, stats2, chartT, chart, barT, bars, note, more);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    const call = (dom, svc, data = {}) => H.callService(dom, svc, { entity_id: id, ...data }).catch((err) => this.toast(`Fehler: ${err.message || err}`));
    // Steuerung: Ein/Aus, Stufe, Betriebsart
    const pw = mk('button', 'dbtn big'); const pwi = mk('ha-icon'); pwi.setAttribute('icon', 'mdi:power'); const pwt = mk('span'); pw.append(pwi, pwt);
    pw.addEventListener('click', () => call('fan', 'toggle')); ctl.appendChild(pw);
    const s0 = g(id);
    const stepPct = (s0 && s0.attributes.percentage_step) || 10;
    const slider = new Slider((v, fin) => { if (!fin) return; call('fan', 'set_percentage', { percentage: Math.max(stepPct, Math.round(v / stepPct) * stepPct) }); }, 'mdi:fan');
    slider.el.classList.add('wide'); ctl.appendChild(slider.el);
    let presets = null;
    const pm = (s0 && s0.attributes.preset_modes) || [];
    if (pm.length) {
      presets = mk('div', 'chips'); ctl.appendChild(presets);
      for (const o of pm) { const x = mk('button', 'chipbtn', o); x.dataset.v = o; x.addEventListener('click', () => call('fan', 'set_preset_mode', { preset_mode: o })); presets.appendChild(x); }
    }
    const stat = (parent, lab, icon) => { const x = mk('div', 'estat'); const kk = mk('div', 'k'); const ki = mk('ha-icon'); ki.setAttribute('icon', icon); kk.append(ki, lab); const v = mk('div', 'v', '…'); const sub = mk('div', 's'); x.append(kk, v, sub); parent.appendChild(x); return { v, s: sub }; };
    const sHum = stat(stats, 'Luftfeuchte Raum', 'mdi:water-percent');
    const sTmp = stat(stats, 'Raum', 'mdi:home-thermometer-outline');
    const sOut = stat(stats, 'Außen', 'mdi:thermometer');
    const sTr = stat(stats, 'Entfeuchtung jetzt', 'mdi:water-minus-outline');
    const sToday = stat(stats2, 'Heute', 'mdi:calendar-today');
    const sWeek = stat(stats2, '7 Tage', 'mdi:calendar-week');
    const sEff = stat(stats2, 'Wärmerückgewinnung', 'mdi:sync');
    const sMode = stat(stats2, 'Betrieb', 'mdi:cog-outline');
    const f1 = (e, d = 1, u) => { const n = num(g(e)); return n == null ? '–' : `${fmtNum(n, d)}${u ? ` ${u}` : ''}`; };
    const live = () => {
      const s = g(id);
      if (!s) return;
      const on = s.state === 'on'; const step = fanStep(s);
      pwt.textContent = on ? 'Ausschalten' : 'Einschalten';
      pw.classList.toggle('primary', !on);
      if (s.attributes.percentage != null) slider.set(on ? s.attributes.percentage : 0, on ? `Stufe ${step}` : 'Aus');
      if (presets) for (const b of presets.children) b.classList.toggle('sel', b.dataset.v === s.attributes.preset_mode);
      tsub.textContent = [on ? 'läuft' : 'aus', s.attributes.preset_mode, step != null && on ? `Stufe ${step}` : null, g(k.mode) && ok(g(k.mode)) ? g(k.mode).state : null].filter(Boolean).join(' · ');
      sHum.v.textContent = f1(k.humidity, 0, '%'); sHum.s.textContent = num(g(k.abs)) != null ? `${f1(k.abs, 1, 'g/m³')} Wasser` : '';
      sTmp.v.textContent = f1(k.temperature, 1, '°C'); sTmp.s.textContent = 'Abluft';
      sOut.v.textContent = f1(k.outdoor, 1, '°C'); sOut.s.textContent = num(g(k.supply_abs)) != null ? `Zuluft ${f1(k.supply_abs, 1, 'g/m³')}` : '';
      const tr = num(g(k.transport));
      sTr.v.textContent = tr == null ? '–' : `${fmtLitres(Math.abs(tr))}/Tag`;
      sTr.s.textContent = tr == null ? '' : tr < 0 ? 'Feuchte geht raus' : tr > 0 ? 'Feuchte kommt rein' : 'ausgeglichen';
      sEff.v.textContent = f1(k.efficiency, 0, '%'); sEff.s.textContent = 'Wärme bleibt im Raum';
      const fr = g(k.frost) && g(k.frost).state === 'on'; const df = g(k.defrost) && g(k.defrost).state === 'on';
      sMode.v.textContent = g(k.mode) && ok(g(k.mode)) ? g(k.mode).state : (s.attributes.preset_mode || '–');
      sMode.s.textContent = fr ? 'Frostschutz aktiv' : df ? 'taut gerade ab' : '';
    };
    this.sheet = { el: bg, update: live };
    live();
    // Feuchte-Kurve 24 h
    const now = Date.now(); const t0 = now - 86400000;
    if (k.humidity) {
      this.histOf(k.humidity, 24).then((pts) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const p = pts.map((x) => ({ t: x.t, v: Number(x.s) })).filter((x) => isFinite(x.v));
        this.svgLine(chart, p, t0, now, '%', 'var(--blue)');
      }).catch(() => { chart.textContent = 'Verlauf nicht verfügbar.'; });
    } else { chartT.style.display = 'none'; chart.style.display = 'none'; }
    // Entfeuchtung pro Tag aus der Langzeitstatistik (Stundenmittel g/Tag → g je Stunde)
    if (k.transport) {
      const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
      const from = new Date(midnight.getTime() - 13 * 86400000);
      real.callWS({ type: 'recorder/statistics_during_period', start_time: from.toISOString(), period: 'hour', types: ['mean'], statistic_ids: [k.transport] }).then((r) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const rows = (r && r[k.transport]) || [];
        const days = new Map();
        for (const x of rows) {
          if (typeof x.mean !== 'number') continue;
          const t = typeof x.start === 'number' ? x.start : Date.parse(x.start);
          const d = new Date(t); d.setHours(0, 0, 0, 0);
          days.set(d.getTime(), (days.get(d.getTime()) || 0) + (-x.mean) / 24); // g je Stunde, positiv = entfeuchtet
        }
        const today = days.get(midnight.getTime()) || 0;
        let week = 0; for (let i = 0; i < 7; i++) week += days.get(midnight.getTime() - i * 86400000) || 0;
        sToday.v.textContent = fmtLitres(today); sToday.s.textContent = today >= 0 ? 'aus der Luft geholt' : 'Feuchte hereingebracht';
        sWeek.v.textContent = fmtLitres(week); sWeek.s.textContent = `Ø ${fmtLitres(week / 7)}/Tag`;
        bars.innerHTML = '';
        const keys = []; for (let i = 13; i >= 0; i--) keys.push(midnight.getTime() - i * 86400000);
        const vals = keys.map((t) => days.get(t) ?? null);
        const mx = Math.max(1, ...vals.filter((v) => v != null).map((v) => Math.abs(v)));
        keys.forEach((t, i) => {
          const v = vals[i];
          const c = mk('div', `bar${i === 13 ? ' today' : ''}`); const f = mk('i');
          f.style.height = `${v == null ? 0 : Math.max(2, (Math.abs(v) / mx) * 72)}%`;
          if (v != null && v < 0) f.style.background = 'var(--amber)';
          c.title = `${new Date(t).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric' })}: ${v == null ? 'keine Daten' : fmtLitres(v)}`;
          c.append(mk('b', null, v == null ? '' : fmtNum(v / 1000, 1)), f, mk('span', null, new Date(t).toLocaleDateString(LOCALE, { weekday: 'narrow' })));
          bars.appendChild(c);
        });
        note.textContent = 'Berechnet aus dem Feuchtetransport des Lüfters (Stundenmittel). Orange Balken: An dem Tag kam mehr Feuchte herein als hinaus.';
      }).catch(() => { bars.textContent = 'Statistik nicht verfügbar.'; });
    } else { barT.style.display = 'none'; bars.style.display = 'none'; sToday.v.textContent = sWeek.v.textContent = '–'; }
  }

  // --- Heizungsfenster: Temperaturen der letzten 24 h, Heizzeit, Sollwert ------------------
  climateSheet(id, label) {
    this.closeSheet();
    const real = this._real || this._hass;
    const bg = mk('div', 'sheet-bg'); const box = mk('div', 'sheet'); bg.appendChild(box);
    bg.addEventListener('click', (ev) => { if (ev.target === bg) this.closeSheet(); });
    this._escKey = (ev) => { if (ev.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico'); ic.style.background = 'var(--heat)'; const i = mk('ha-icon'); i.setAttribute('icon', 'mdi:thermostat'); ic.appendChild(i);
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); const tsub = mk('div', 'sh-sub');
    ttl.append(mk('div', 'sh-name', label || nameOf(this.st(id), id)), tsub);
    // Sollwert direkt im Fenster
    const set = mk('div', 'sh-set');
    const minus = mk('button', 'roundbtn'); const mi = mk('ha-icon'); mi.setAttribute('icon', 'mdi:minus'); minus.appendChild(mi);
    const plus = mk('button', 'roundbtn'); const pi = mk('ha-icon'); pi.setAttribute('icon', 'mdi:plus'); plus.appendChild(pi);
    const tval = mk('div', 'sh-setv');
    set.append(minus, tval, plus);
    head.append(ic, ttl, set, close);
    let pending = null; let hold = 0;
    const send = debounce(() => { if (pending == null) return; this._hass.callService('climate', 'set_temperature', { entity_id: id, temperature: pending }).catch((err) => this.toast(`Fehler: ${err.message || err}`)); hold = Date.now() + 4000; }, 900);
    const step = (dir) => () => {
      const s = this.st(id); if (!ok(s)) return;
      const a = s.attributes; const stp = a.target_temp_step || 0.5;
      const base = pending ?? a.temperature; if (base == null) return;
      pending = Math.min(a.max_temp ?? 35, Math.max(a.min_temp ?? 5, Math.round((base + dir * stp) * 10) / 10));
      tval.textContent = `${fmtNum(pending, 1)}°`; send();
    };
    minus.addEventListener('click', step(-1)); plus.addEventListener('click', step(1));
    const grid = mk('div', 'estats');
    const stat = (lab, icon) => {
      const x = mk('div', 'estat'); const k = mk('div', 'k'); const kk = mk('ha-icon'); kk.setAttribute('icon', icon); k.append(kk, lab);
      const v = mk('div', 'v', '…'); const sub = mk('div', 's'); x.append(k, v, sub); grid.appendChild(x); return { v, s: sub };
    };
    const sNow = stat('Jetzt', 'mdi:thermometer');
    const sDay = stat('Heizzeit heute', 'mdi:fire');
    const sWeek = stat('Heizzeit 7 Tage', 'mdi:calendar-week');
    const sMin = stat('24 h', 'mdi:arrow-expand-vertical');
    const info = mk('div', 'sh-runs');
    const chartT = mk('div', 'sh-ct', 'Letzte 24 Stunden');
    const legend = mk('div', 'sh-legend');
    const svgBox = mk('div', 'sh-line');
    const barT = mk('div', 'sh-ct', 'Heizstunden pro Tag');
    const chart = mk('div', 'bars');
    const more = mk('button', 'chipbtn'); const mo = mk('ha-icon'); mo.setAttribute('icon', 'mdi:tune-variant'); more.append(mo, 'Einstellungen in Home Assistant');
    more.addEventListener('click', () => { this.closeSheet(); this.haMoreInfo(id); });
    box.append(head, grid, info, chartT, legend, svgBox, barT, chart, more);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    const live = () => {
      const s = this.st(id); const a = s ? s.attributes : {};
      if (!(hold && Date.now() < hold)) pending = null;
      tval.textContent = (pending ?? a.temperature) != null ? `${fmtNum(pending ?? a.temperature, 1)}°` : '–';
      sNow.v.textContent = a.current_temperature != null ? `${fmtNum(a.current_temperature, 1)} °C` : '–';
      sNow.s.textContent = a.temperature != null ? `Soll ${fmtNum(a.temperature, 1)} °C` : '';
      tsub.textContent = !ok(s) ? STATE_DE[s ? s.state : 'unknown'] : a.hvac_action ? (HVAC_ACTION[a.hvac_action] || a.hvac_action) : (STATE_DE[s.state] || s.state);
    };
    this.sheet = { el: bg, update: live };
    live();
    const now = Date.now(); const from = now - 7 * 86400000;
    real.callWS({ type: 'history/history_during_period', start_time: new Date(from).toISOString(), end_time: new Date(now).toISOString(), entity_ids: [id], minimal_response: false, no_attributes: false, significant_changes_only: false })
      .then((r) => {
        if (!this.sheet || this.sheet.el !== bg) return;
        const arr = (r && r[id]) || [];
        let last = {};
        const okT = (v) => (typeof v === 'number' && v > -30 && v < 60 ? v : undefined); // Ausreißer verwerfen
        const pts = arr.map((x) => { if (x.a) last = { ...last, ...x.a }; return { t: (x.lu ?? x.lc) * 1000, s: x.s, cur: okT(last.current_temperature), set: okT(last.temperature), act: last.hvac_action }; });
        const hasAction = pts.some((p) => p.act);
        // Heizzeit je Tag
        const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
        const key = (t) => { const x = new Date(t); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
        const heat = {};
        if (hasAction) {
          for (let k = 0; k < pts.length; k++) {
            if (!['heating', 'preheating'].includes(pts[k].act)) continue;
            let a = pts[k].t; const b = k + 1 < pts.length ? pts[k + 1].t : now;
            while (a < b) {
              const dEnd = new Date(a); dEnd.setHours(24, 0, 0, 0);
              const e = Math.min(b, dEnd.getTime());
              heat[key(a)] = (heat[key(a)] || 0) + (e - a);
              a = e;
            }
          }
        }
        const hm = (ms) => { const m = Math.round(ms / 60000); return m >= 1440 ? `${fmtNum(m / 60, 0)} h` : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
        if (hasAction) {
          const today = heat[key(midnight)] || 0;
          let wk = 0; for (let k = 0; k < 7; k++) wk += heat[key(midnight.getTime() - k * 86400000)] || 0;
          sDay.v.textContent = hm(today);
          sWeek.v.textContent = hm(wk); sWeek.s.textContent = `Ø ${hm(wk / 7)} pro Tag`;
        } else {
          sDay.v.textContent = '–'; sWeek.v.textContent = '–';
          info.innerHTML = '';
          const l = mk('div', 'sh-run'); l.append(mk('b', null, 'Hinweis'), mk('span', null, 'Dieses Thermostat meldet nicht, wann es heizt. Deshalb gibt es hier keine Heizzeit.'));
          info.appendChild(l);
          barT.style.display = 'none'; chart.style.display = 'none';
        }
        // 24-h-Kurve
        const t0 = now - 86400000;
        const p24 = pts.filter((p) => p.t >= t0);
        const before = pts.filter((p) => p.t < t0).pop();
        if (before) p24.unshift({ ...before, t: t0 });
        // Messfehler: Werte, die mehr als 12 °C vom Median abweichen, verwerfen
        for (const f of ['cur', 'set']) {
          const v = p24.map((p) => p[f]).filter((x) => typeof x === 'number').sort((a, b) => a - b);
          if (!v.length) continue;
          const med = v[Math.floor(v.length / 2)];
          for (const p of p24) if (typeof p[f] === 'number' && Math.abs(p[f] - med) > 12) p[f] = undefined;
        }
        const curs = p24.filter((p) => typeof p.cur === 'number');
        if (curs.length) {
          const vals = curs.map((p) => p.cur);
          sMin.v.textContent = `${fmtNum(Math.min(...vals), 1)}–${fmtNum(Math.max(...vals), 1)} °C`;
          sMin.s.textContent = 'tiefste – höchste';
        } else sMin.v.textContent = '–';
        const W = 600, Hh = 150, padL = 34, padR = 8, padT = 10, padB = 22;
        const all = p24.flatMap((p) => [p.cur, p.set]).filter((v) => typeof v === 'number');
        if (!all.length) { svgBox.textContent = 'Kein Verlauf vorhanden.'; return; }
        let lo = Math.floor(Math.min(...all) - 0.5); let hi = Math.ceil(Math.max(...all) + 0.5);
        if (hi - lo < 3) { lo -= 1; hi += 1; }
        const X = (t) => padL + ((t - t0) / 86400000) * (W - padL - padR);
        const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (Hh - padT - padB);
        const stepPath = (field) => {
          let d = ''; let prev = null;
          for (const p of p24) {
            const v = p[field]; if (typeof v !== 'number') continue;
            if (prev === null) d += `M${X(p.t).toFixed(1)},${Y(v).toFixed(1)}`;
            else d += `H${X(p.t).toFixed(1)}V${Y(v).toFixed(1)}`;
            prev = v;
          }
          if (prev !== null) d += `H${X(now).toFixed(1)}`;
          return d;
        };
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
        const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.appendChild(e); return e; };
        for (let g = 0; g <= 2; g++) {
          const v = lo + ((hi - lo) * g) / 2; const y = Y(v);
          el('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'gl' });
          el('text', { x: padL - 6, y: y + 4, class: 'tl', 'text-anchor': 'end' }).textContent = `${fmtNum(v, 0)}°`;
        }
        for (let h = 0; h <= 4; h++) {
          const t = t0 + h * 6 * 3600000;
          el('text', { x: X(t), y: Hh - 6, class: 'tl', 'text-anchor': h === 0 ? 'start' : h === 4 ? 'end' : 'middle' }).textContent = h === 4 ? 'jetzt' : new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
        }
        // Heizphasen als Fläche
        if (hasAction) {
          for (let k = 0; k < p24.length; k++) {
            if (!['heating', 'preheating'].includes(p24[k].act)) continue;
            const a = Math.max(t0, p24[k].t); const b = k + 1 < p24.length ? p24[k + 1].t : now;
            el('rect', { x: X(a), y: padT, width: Math.max(1, X(b) - X(a)), height: Hh - padT - padB, class: 'hz' });
          }
        }
        el('path', { d: stepPath('set'), class: 'ls' });
        el('path', { d: stepPath('cur'), class: 'lc' });
        svgBox.innerHTML = ''; svgBox.appendChild(svg);
        legend.innerHTML = '';
        const lg = (cls, text) => { const l = mk('span'); const d = mk('i', cls); l.append(d, text); legend.appendChild(l); };
        lg('lg-c', 'Ist'); lg('lg-s', 'Soll'); if (hasAction) lg('lg-h', 'heizt');
        // Balken Heizstunden 7 Tage
        if (hasAction) {
          const days = Array.from({ length: 7 }, (_, k) => new Date(midnight.getTime() - (6 - k) * 86400000));
          const vals = days.map((dd) => (heat[key(dd)] || 0) / 3600000);
          const max = Math.max(0.5, ...vals);
          chart.innerHTML = ''; chart.classList.add('short');
          days.forEach((dd, k) => {
            const b = mk('div', `bar${k === 6 ? ' today' : ''}`);
            const x = mk('i'); x.style.height = `${Math.max(vals[k] > 0 ? 3 : 1, (vals[k] / max) * 100)}%`; x.style.background = 'var(--heat)';
            b.append(mk('span', null, vals[k] >= 0.1 ? `${fmtNum(vals[k], 1)} h` : ''), x, mk('b', null, k === 6 ? 'heute' : dd.toLocaleDateString(LOCALE, { weekday: 'short' }).slice(0, 2)));
            chart.appendChild(b);
          });
        }
      }).catch(() => { svgBox.textContent = 'Verlauf nicht verfügbar.'; });
  }

  // --- Energiefenster: Sonne, Haus, Netz, Akku aus den Energie-Einstellungen von HA ---------
  async energyPrefs() {
    if (this._eprefs) return this._eprefs;
    const real = this._real || this._hass;
    const p = await real.callWS({ type: 'energy/get_prefs' });
    const o = { solar: [], gridIn: [], gridOut: [], batIn: [], batOut: [] };
    for (const src of (p && p.energy_sources) || []) {
      if (src.type === 'solar' && src.stat_energy_from) o.solar.push(src.stat_energy_from);
      if (src.type === 'grid') {
        if (src.stat_energy_from) o.gridIn.push(src.stat_energy_from);
        if (src.stat_energy_to) o.gridOut.push(src.stat_energy_to);
        for (const f of src.flow_from || []) if (f.stat_energy_from) o.gridIn.push(f.stat_energy_from);
        for (const f of src.flow_to || []) if (f.stat_energy_to) o.gridOut.push(f.stat_energy_to);
      }
      if (src.type === 'battery') {
        if (src.stat_energy_from) o.batOut.push(src.stat_energy_from);
        if (src.stat_energy_to) o.batIn.push(src.stat_energy_to);
      }
    }
    for (const k of Object.keys(o)) o[k] = [...new Set(o[k])]; // derselbe Zähler kann alt und neu eingetragen sein
    this._eprefs = o;
    return o;
  }

  energySheet(kind, e, entity) {
    this.closeSheet();
    const real = this._real || this._hass;
    const KIND = {
      pv: { name: 'Sonne', icon: 'mdi:solar-power-variant', tint: 'var(--amber)', ent: e.pv },
      home: { name: 'Haus', icon: 'mdi:home-lightning-bolt-outline', tint: 'var(--violet)', ent: e.home },
      grid: { name: 'Netz', icon: 'mdi:transmission-tower', tint: 'var(--blue)', ent: e.grid },
      bat: { name: 'Akku', icon: 'mdi:battery-high', tint: 'var(--green)', ent: e.battery_soc },
    }[kind];
    if (!KIND) return this.moreInfo(entity);
    const bg = mk('div', 'sheet-bg'); const box = mk('div', 'sheet'); bg.appendChild(box);
    bg.addEventListener('click', (ev) => { if (ev.target === bg) this.closeSheet(); });
    this._escKey = (ev) => { if (ev.key === 'Escape') this.closeSheet(); };
    window.addEventListener('keydown', this._escKey);
    const head = mk('div', 'sh-head');
    const ic = mk('div', 'ico'); ic.style.background = KIND.tint; const i = mk('ha-icon'); i.setAttribute('icon', KIND.icon); ic.appendChild(i);
    const close = mk('button', 'roundbtn'); const ci = mk('ha-icon'); ci.setAttribute('icon', 'mdi:close'); close.appendChild(ci);
    close.addEventListener('click', () => this.closeSheet());
    const ttl = mk('div', 'sh-title'); const tsub = mk('div', 'sh-sub'); ttl.append(mk('div', 'sh-name', KIND.name), tsub);
    head.append(ic, ttl, close);
    const grid = mk('div', 'estats');
    const stat = (label, icon) => {
      const x = mk('div', 'estat'); const k = mk('div', 'k'); const kk = mk('ha-icon'); kk.setAttribute('icon', icon); k.append(kk, label);
      const v = mk('div', 'v', '…'); const sub = mk('div', 's'); x.append(k, v, sub); grid.appendChild(x); return { v, s: sub };
    };
    const sNow = stat('Jetzt', 'mdi:flash-outline');
    const sDay = stat('Heute', 'mdi:calendar-today');
    const sWeek = stat('7 Tage', 'mdi:calendar-week');
    const sMonth = stat('30 Tage', 'mdi:calendar-month');
    const info = mk('div', 'sh-runs');
    const chartT = mk('div', 'sh-ct', 'Pro Tag (kWh)');
    const legend = mk('div', 'sh-legend');
    const chart = mk('div', 'bars');
    const more = mk('button', 'chipbtn'); const mi = mk('ha-icon'); mi.setAttribute('icon', 'mdi:chart-line'); more.append(mi, 'Verlauf in Home Assistant');
    more.addEventListener('click', () => { this.closeSheet(); this.haMoreInfo(entity || KIND.ent); });
    box.append(head, grid, info, chartT, legend, chart, more);
    this.setScroller(); this.pageEl.appendChild(bg); this.flipIn(bg);
    const live = () => {
      const w = powerW(this.st(KIND.ent));
      if (kind === 'bat') {
        const soc = num(this.st(e.battery_soc)); const bw = powerW(this.st(e.battery_power));
        sNow.v.textContent = soc === null ? '–' : `${fmtNum(soc, 0)} %`;
        sNow.s.textContent = bw === null ? '' : Math.abs(bw) < 20 ? 'Ruhe' : bw > 0 ? `lädt ${fmtPower(bw)}` : `entlädt ${fmtPower(-bw)}`;
      } else if (kind === 'grid') {
        sNow.v.textContent = w === null ? '–' : fmtPower(Math.abs(w)); sNow.s.textContent = w === null ? '' : w >= 0 ? 'Bezug' : 'Einspeisung';
      } else { sNow.v.textContent = fmtPower(w); sNow.s.textContent = ''; }
      tsub.textContent = `Stand ${new Date().toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`;
    };
    this.sheet = { el: bg, update: live };
    live();
    const fmtK = (v) => (v === null || v === undefined ? '–' : `${fmtNum(v, v >= 100 ? 0 : 1)} kWh`);
    this.energyPrefs().then(async (pf) => {
      // Reihen je Art: Liste von [Bezeichnung, Farbe, [[statistic_id, Vorzeichen], …]]
      const S = {
        pv: [['Erzeugt', 'var(--amber)', pf.solar.map((x) => [x, 1])]],
        grid: [['Bezug', 'var(--blue)', pf.gridIn.map((x) => [x, 1])], ['Einspeisung', 'var(--green)', pf.gridOut.map((x) => [x, 1])]],
        bat: [['Geladen', 'var(--green)', pf.batIn.map((x) => [x, 1])], ['Entladen', 'var(--amber)', pf.batOut.map((x) => [x, 1])]],
        home: [['Verbrauch', 'var(--violet)', [...pf.solar.map((x) => [x, 1]), ...pf.gridIn.map((x) => [x, 1]), ...pf.batOut.map((x) => [x, 1]), ...pf.gridOut.map((x) => [x, -1]), ...pf.batIn.map((x) => [x, -1])]]],
      }[kind].filter((r) => r[2].length);
      if (!S.length) { info.textContent = 'In den Energie-Einstellungen von HA ist dafür kein Zähler hinterlegt.'; return; }
      const ids = [...new Set(S.flatMap((r) => r[2].map((x) => x[0])))];
      const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
      const [d, f] = await Promise.all([
        real.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(midnight.getTime() - 30 * 86400000).toISOString(), end_time: midnight.toISOString(), period: 'day', types: ['change'], statistic_ids: ids, units: { energy: 'kWh' } }),
        real.callWS({ type: 'recorder/statistics_during_period', start_time: midnight.toISOString(), period: '5minute', types: ['change'], statistic_ids: ids, units: { energy: 'kWh' } }),
      ]);
      if (!this.sheet || this.sheet.el !== bg) return;
      const key = (t) => { const x = new Date(t); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
      const todayKey = key(midnight);
      const series = S.map(([label, color, parts]) => {
        const by = {};
        for (const [id, sign] of parts) {
          for (const x of (d && d[id]) || []) { if (x.start >= midnight.getTime()) continue; const k = key(x.start); by[k] = (by[k] || 0) + sign * (x.change || 0); }
          for (const x of (f && f[id]) || []) by[todayKey] = (by[todayKey] || 0) + sign * (x.change || 0);
        }
        const sum = (n) => { let t = 0; for (let i = 0; i < n; i++) t += by[key(midnight.getTime() - i * 86400000)] || 0; return t; };
        return { label, color, by, day: by[todayKey] || 0, w: sum(7), m: sum(30) };
      });
      const show = (box, field, n) => {
        if (series.length === 1) { box.v.textContent = fmtK(series[0][field]); box.s.textContent = n ? `Ø ${fmtNum(series[0][field] / n, 1)} kWh/Tag` : ''; }
        else if (kind === 'grid') { box.v.textContent = `↓ ${fmtK(series[0][field])}`; box.s.textContent = `Bezug · Einspeisung ↑ ${fmtK(series[1][field])}`; }
        else { box.v.textContent = fmtK(series[0][field]); box.s.textContent = `${series[0].label.toLowerCase()} · ${series[1].label.toLowerCase()} ${fmtK(series[1][field])}`; }
      };
      show(sDay, 'day', 0); show(sWeek, 'w', 7); show(sMonth, 'm', 30);
      // Zusatzinfo
      info.innerHTML = '';
      const line = (b, t) => { const l = mk('div', 'sh-run'); l.append(mk('b', null, b), mk('span', null, t)); info.appendChild(l); };
      if (kind === 'pv') {
        const best = Object.entries(series[0].by).sort((a, b) => b[1] - a[1])[0];
        if (best) { const [y, mo, da] = best[0].split('-').map(Number); line('Bester Tag', `${new Date(y, mo, da).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'numeric' })} · ${fmtK(best[1])} (30 Tage)`); }
      }
      if (kind === 'grid' && series.length === 2) line('Saldo 30 Tage', `${fmtK(series[0].m - series[1].m)} mehr bezogen als eingespeist`);
      if (kind === 'bat' && series.length === 2 && series[0].m > 0) line('Wirkungsgrad', `${fmtNum((series[1].m / series[0].m) * 100, 0)} % (entladen / geladen, 30 Tage)`);
      if (kind === 'home') line('Berechnung', 'Sonne + Netzbezug + Akku entladen − Einspeisung − Akku geladen');
      // Legende und Balken (14 Tage)
      legend.innerHTML = '';
      if (series.length > 1) for (const sr of series) { const l = mk('span'); const dot = mk('i'); dot.style.background = sr.color; l.append(dot, sr.label); legend.appendChild(l); }
      const days = Array.from({ length: 14 }, (_, i) => new Date(midnight.getTime() - (13 - i) * 86400000));
      const max = Math.max(0.1, ...days.flatMap((dd) => series.map((sr) => sr.by[key(dd)] || 0)));
      chart.innerHTML = '';
      days.forEach((dd, i) => {
        const b = mk('div', `bar${i === 13 ? ' today' : ''}`);
        const top = series.length === 1 ? (series[0].by[key(dd)] || 0) : null;
        b.appendChild(mk('span', null, top !== null && top >= 0.05 ? fmtNum(top, top >= 10 ? 0 : 1) : ''));
        const pair = mk('div', 'pair');
        for (const sr of series) { const v = Math.max(0, sr.by[key(dd)] || 0); const x = mk('i'); x.style.height = `${Math.max(v > 0 ? 3 : 1, (v / max) * 100)}%`; x.style.background = sr.color; x.title = `${sr.label}: ${fmtNum(v, 2)} kWh`; pair.appendChild(x); }
        b.append(pair, mk('b', null, i === 13 ? 'heute' : dd.toLocaleDateString(LOCALE, { weekday: 'short' }).slice(0, 2)));
        chart.appendChild(b);
      });
    }).catch(() => { info.textContent = 'Statistik nicht verfügbar.'; });
  }

  // Kompakte Ansicht: der obere Teil der Übersicht füllt genau die Bildschirmhöhe,
  // die Abstände verteilen sich, die Raumliste beginnt erst unterhalb.
  fitTop() {
    const t = this.ovTop;
    if (!t || !t.isConnected) return;
    if (!window.matchMedia(COMPACT).matches) { t.style.minHeight = ''; return; }
    // direkt am Bildschirm messen (der Kiosk-Modus blendet die Kopfzeile aus, --header-height bleibt aber stehen)
    const p = this.pageEl;
    if (p.classList.contains('scroller')) {
      const off = t.getBoundingClientRect().top - p.getBoundingClientRect().top + p.scrollTop;
      t.style.minHeight = `${Math.max(0, p.clientHeight - off + 28)}px`;
    } else t.style.minHeight = `${Math.max(0, window.innerHeight - t.getBoundingClientRect().top + 28)}px`;
  }

  // Wandtablet: eigener Scrollbereich in Bildschirmhöhe statt Scrollen der ganzen Browserseite.
  // Manche Android-WebViews im Kiosk-Betrieb scrollen die Seite selbst nicht zuverlässig.
  setScroller() {
    const p = this.pageEl;
    if (!p) return;
    const on = window.matchMedia(COMPACT).matches && this.config.tablet_scroll !== false;
    p.classList.toggle('scroller', on);
    const top = Math.max(0, p.getBoundingClientRect().top + (window.scrollY || 0));
    if (on) {
      p.style.height = `${window.innerHeight - top}px`;
      p.style.removeProperty('--hdr');
      p.style.removeProperty('--nav-top');
    } else {
      p.style.height = '';
      // Leiste klebt direkt unter der festen Kopfzeile von HA (im Kiosk-Modus ganz oben)
      p.style.setProperty('--nav-top', `${top + 8}px`);
      // Detailfenster beginnen unter der Kopfzeile von HA, sonst verdeckt sie den Schließen-Knopf
      p.style.setProperty('--hdr', `${top}px`);
    }
  }

  buildRoom(page, sec) {
    const el = mk('div', 'room glass');
    const rt = mk('div', 'rt');
    const ico = mk('div', 'ico'); const i = mk('ha-icon'); i.setAttribute('icon', sec.icon || 'mdi:door'); ico.appendChild(i);
    rt.append(ico, mk('div', 'rn', sec.title));
    const ids = (sec.items || []).map((x) => (typeof x === 'string' ? x : x.entity)).filter(Boolean);
    const lights = this.roomLights(sec);
    const main = sec.main ? [].concat(sec.main) : lights.slice(0, 1);
    let lbtn;
    if (lights.length) {
      lbtn = mk('button', 'lbtn'); const li = mk('ha-icon'); li.setAttribute('icon', 'mdi:lightbulb-outline'); lbtn.appendChild(li);
      lbtn.title = 'Licht im Raum schalten';
      lbtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const onNow = lights.filter((x) => this.st(x) && this.st(x).state === 'on');
        const call = onNow.length ? ['turn_off', onNow] : ['turn_on', main];
        this._hass.callService('homeassistant', call[0], { entity_id: call[1] }).catch((err) => this.toast(`Fehler: ${err.message || err}`));
      });
      rt.appendChild(lbtn);
    }
    const rs = mk('div', 'rs');
    el.append(rt, rs);
    el.addEventListener('click', () => (this.editing || this.config.room_tap === 'go' ? this.go(page.id, sec.id) : this.roomSheet(page, sec)));
    const temp = sec.temp || ids.find((e) => domainOf(e) === 'climate');
    this.tiles.push({ update: () => {
      const on = lights.filter((x) => this.st(x) && this.st(x).state === 'on').length;
      const alerts = ids.filter((x) => this.isAlert(x));
      const playing = ids.filter((x) => domainOf(x) === 'media_player' && this.st(x) && this.st(x).state === 'playing');
      el.classList.toggle('lit', on > 0 && !alerts.length);
      el.classList.toggle('alert', alerts.length > 0);
      rs.innerHTML = '';
      const add = (icon, text) => { const s = mk('span'); const ic = mk('ha-icon'); ic.setAttribute('icon', icon); s.append(ic, text); rs.appendChild(s); };
      if (temp) {
        const s = this.st(temp);
        const t = s && (domainOf(temp) === 'climate' ? s.attributes.current_temperature : num(s));
        if (t != null) add('mdi:thermometer', `${fmtNum(t, 1)}°`);
      }
      if (lights.length) add('mdi:lightbulb-outline', on ? `${on} an` : 'aus');
      if (playing.length) add('mdi:music', 'spielt');
      if (alerts.length) add('mdi:alert', alerts.map((x) => this.shortName(x)).join(', '));
      if (lbtn) lbtn.querySelector('ha-icon').setAttribute('icon', on ? 'mdi:lightbulb-off-outline' : 'mdi:lightbulb-outline');
    } });
    return el;
  }

  roomLights(sec) {
    // Lichter eines Abschnitts ohne Dauerlichter (ambient: true)
    return (sec.items || []).filter((x) => typeof x === 'string' || !x.ambient).map((x) => (typeof x === 'string' ? x : x.entity)).filter((e) => domainOf(e) === 'light');
  }

  shortName(id) {
    // Allgemeine Namen wie "Licht" oder "Heizung" bekommen den Raum dazu
    const GENERIC = /^(licht|heizung|fenster|rollo|tür|lampe|deckenlicht|steckdose|strom|lautsprecher|fernseher|bewegung|temperatur|luftfeuchte)$/i;
    for (const { it, sec } of this.allItems()) {
      if (it.entity !== id || !it.name) continue;
      return GENERIC.test(it.name) && sec.title ? `${it.name} ${sec.title}` : it.name;
    }
    return nameOf(this.st(id), id);
  }

  isAlert(id) {
    const s = this.st(id);
    if (!s) return false;
    const d = domainOf(id);
    if (d === 'binary_sensor') { const t = BIN[this.dcOf(id)]; return s.state === 'on' && !!(t && t[2]); }
    if (d === 'cover') return s.attributes.device_class === 'garage' && ['open', 'opening'].includes(s.state);
    if (d === 'alarm_control_panel') return s.state === 'triggered';
    return false;
  }

  buildEnergy(e) {
    const p = mk('div', 'glass panel c-energy');
    const h = mk('h3'); const i = mk('ha-icon'); i.setAttribute('icon', 'mdi:lightning-bolt'); h.append(i, 'Energie jetzt');
    if (e.page) {
      const go = mk('span', 'go', 'Mehr'); const gi = mk('ha-icon'); gi.setAttribute('icon', 'mdi:chevron-right'); gi.style.setProperty('--mdc-icon-size', '16px'); go.appendChild(gi);
      h.appendChild(go); h.style.cursor = 'pointer'; h.addEventListener('click', () => this.go(e.page));
    }
    p.appendChild(h);
    const g = mk('div', 'estats');
    const stat = (cls, icon, label, ent) => {
      const x = mk('div', `estat ${cls}`);
      const k = mk('div', 'k'); const ic = mk('ha-icon'); ic.setAttribute('icon', icon); k.append(ic, label);
      const v = mk('div', 'v'); const s = mk('div', 's');
      x.append(k, v, s); x.addEventListener('click', () => this.energySheet(cls, e));
      g.appendChild(x); return { x, v, s, k };
    };
    const pv = stat('pv', 'mdi:solar-power-variant', 'Sonne', e.pv);
    const home = stat('home', 'mdi:home-lightning-bolt-outline', 'Haus', e.home);
    const grid = stat('grid', 'mdi:transmission-tower', 'Netz', e.grid);
    const bat = stat('bat', 'mdi:battery-high', 'Akku', e.battery_soc);
    const ring = mk('div', 'ring'); ring.appendChild(mk('i')); bat.x.insertBefore(ring, bat.s);
    p.appendChild(g);
    this.tiles.push({ update: () => {
      const pvw = powerW(this.st(e.pv));
      pv.v.textContent = fmtPower(pvw);
      const pvd = num(this.st(e.pv_today));
      pv.s.textContent = pvd !== null ? `heute ${fmtNum(pvd, 1)} kWh` : '';
      home.v.textContent = fmtPower(powerW(this.st(e.home)));
      home.s.textContent = '';
      const gw = powerW(this.st(e.grid));
      grid.v.textContent = gw === null ? '–' : fmtPower(Math.abs(gw));
      const imp = num(this.st(e.grid_import_today)); const exp = num(this.st(e.grid_export_today));
      const today = imp !== null || exp !== null ? ` · heute ↓ ${fmtNum(imp ?? 0, 1)}${exp ? ` ↑ ${fmtNum(exp, 1)}` : ''} kWh` : '';
      grid.s.textContent = `${gw === null ? '' : gw >= 0 ? 'Bezug' : 'Einspeisung'}${today}`;
      const soc = num(this.st(e.battery_soc));
      bat.v.textContent = soc === null ? '–' : `${fmtNum(soc, 0)} %`;
      ring.style.setProperty('--p', soc ?? 0);
      const bw = powerW(this.st(e.battery_power));
      bat.s.textContent = bw === null ? '' : Math.abs(bw) < 20 ? 'Ruhe' : bw > 0 ? `lädt ${fmtPower(bw)}` : `entlädt ${fmtPower(-bw)}`;
    } });
    return p;
  }

  async loadForecast(force) {
    const c = this.config.overview || {};
    if (!c.weather || !this._hass) return;
    if (!force && this.fc && Date.now() - this.fcAt < 15 * 60 * 1000) { this.renderWeather(); return; }
    const get = async (type) => {
      try {
        const r = await this._hass.callWS({ type: 'call_service', domain: 'weather', service: 'get_forecasts', service_data: { type }, target: { entity_id: c.weather }, return_response: true });
        return (r && r.response && r.response[c.weather] && r.response[c.weather].forecast) || [];
      } catch { return []; }
    };
    const [hourly, daily] = await Promise.all([get('hourly'), get('daily')]);
    this.fc = { hourly, daily }; this.fcAt = Date.now();
    this.renderWeather();
  }

  renderWeather() {
    if (!this.wx || !this.wx.el.isConnected) return;
    const c = this.config.overview;
    const s = this.st(c.weather);
    const w = this.wx.el;
    w.innerHTML = '';
    if (!s) { w.textContent = 'Wetter nicht gefunden'; return; }
    const a = s.attributes;
    const [txt, icon] = COND[s.state] || [s.state, 'mdi:weather-partly-cloudy'];
    const now = mk('div', 'now');
    const i = mk('ha-icon'); i.setAttribute('icon', icon);
    const t = mk('div', 'big', a.temperature != null ? `${fmtNum(a.temperature, 0)}°` : '–');
    const d = mk('div');
    d.append(mk('div', 'cond', txt), mk('div', 'det', [a.humidity != null ? `Feuchte ${fmtNum(a.humidity, 0)} %` : '', a.wind_speed != null ? `Wind ${fmtNum(a.wind_speed, 0)} ${a.wind_speed_unit || 'km/h'}` : ''].filter(Boolean).join(' · ')));
    now.append(i, t, d);
    w.appendChild(now);
    const fc = this.fc || {};
    if ((fc.hourly || []).length) {
      const hs = mk('div', 'hours');
      fc.hourly.slice(0, 10).forEach((f) => {
        const x = mk('div', 'hour');
        const ic = mk('ha-icon'); ic.setAttribute('icon', (COND[f.condition] || [0, 'mdi:weather-cloudy'])[1]);
        x.append(mk('span', null, new Date(f.datetime).toLocaleTimeString(LOCALE, { hour: '2-digit' })), ic, mk('b', null, `${fmtNum(f.temperature, 0)}°`));
        hs.appendChild(x);
      });
      w.appendChild(hs);
    }
    const days = (fc.daily || []).slice(0, 6);
    if (days.length) {
      const lo = Math.min(...days.map((f) => f.templow ?? f.temperature));
      const hi = Math.max(...days.map((f) => f.temperature));
      const span = Math.max(1, hi - lo);
      const box = mk('div', 'days');
      days.forEach((f, idx) => {
        const r = mk('div', 'day');
        const ic = mk('ha-icon'); ic.setAttribute('icon', (COND[f.condition] || [0, 'mdi:weather-cloudy'])[1]);
        const bar = mk('div', 'bar'); const fill = mk('i');
        const l = f.templow ?? f.temperature;
        fill.style.left = `${((l - lo) / span) * 100}%`;
        fill.style.width = `${Math.max(4, ((f.temperature - l) / span) * 100)}%`;
        bar.appendChild(fill);
        r.append(mk('span', 'd', idx === 0 ? 'Heute' : new Date(f.datetime).toLocaleDateString(LOCALE, { weekday: 'short' })), ic, mk('span', 'lo', `${fmtNum(l, 0)}°`), bar, mk('span', null, `${fmtNum(f.temperature, 0)}°`));
        box.appendChild(r);
      });
      w.appendChild(box);
    }
    this.wx.last = s;
  }

  // Kapseln "Gerade los"
  buildCaps() {
    const caps = [];
    const H = this._hass;
    const all = this.allItems().map((x) => x.it);
    const ids = [...new Set(all.map((x) => x.entity).filter(Boolean))];
    // Alarme zuerst
    for (const id of ids) {
      const s = H.states[id];
      if (!s) continue;
      const d = domainOf(id); const dc = this.dcOf(id);
      if (d === 'binary_sensor' && s.state === 'on' && ['smoke', 'carbon_monoxide', 'gas', 'moisture', 'safety', 'heat'].includes(dc)) {
        caps.push({ key: id, alarm: true, icon: dc === 'moisture' ? 'mdi:water-alert' : 'mdi:smoke-detector-alert', t1: `${BIN[dc][0]}: ${this.shortName(id)}`, t2: 'Jetzt prüfen', tap: () => this.moreInfo(id) });
      }
      if (d === 'alarm_control_panel' && s.state === 'triggered') caps.push({ key: id, alarm: true, icon: 'mdi:shield-alert', t1: 'Alarm ausgelöst', t2: this.shortName(id), tap: () => this.moreInfo(id) });
    }
    // Offen
    const open = ids.filter((id) => {
      const s = H.states[id]; if (!s) return false;
      const d = domainOf(id); const dc = this.dcOf(id);
      return (d === 'binary_sensor' && s.state === 'on' && ['door', 'window', 'opening', 'garage_door'].includes(dc)) || (d === 'cover' && dc === 'garage' && ['open', 'opening'].includes(s.state));
    });
    if (open.length) caps.push({ key: 'open', tone: 'var(--red)', icon: 'mdi:door-open', t1: open.length === 1 ? `${this.shortName(open[0])} offen` : `${open.length} offen`, t2: open.length > 1 ? open.map((x) => this.shortName(x)).join(', ') : 'seit ' + this.since(H.states[open[0]]), tap: () => this.moreInfo(open[0]) });
    // Lichter
    const amb = new Set(all.filter((x) => x.ambient).map((x) => x.entity));
    const lights = ids.filter((id) => domainOf(id) === 'light' && !amb.has(id) && H.states[id] && H.states[id].state === 'on');
    if (lights.length) {
      caps.push({ key: 'lights', tone: 'var(--amber)', icon: 'mdi:lightbulb-on', t1: `${lights.length} ${lights.length === 1 ? 'Licht' : 'Lichter'} an`, t2: lights.slice(0, 3).map((x) => this.shortName(x)).join(', ') + (lights.length > 3 ? ` +${lights.length - 3}` : ''),
        tap: () => this.tilesSheet(`${lights.length} ${lights.length === 1 ? 'Licht' : 'Lichter'} an`, 'mdi:lightbulb-on', lights.map((id) => this.itemFor(id) || id)),
        btn: { icon: 'mdi:power', run: () => { if (this.confirm('lights-off', 'Nochmal tippen: alle Lichter aus')) H.callService('light', 'turn_off', { entity_id: lights }); } } });
    }
    // Medien
    for (const id of ids) {
      const s = H.states[id];
      if (domainOf(id) !== 'media_player' || !s || s.state !== 'playing') continue;
      const a = s.attributes;
      caps.push({ key: id, tone: 'var(--violet)', icon: 'mdi:music', image: a.entity_picture, t1: a.media_title || this.shortName(id), t2: [a.media_artist || a.app_name, this.shortName(id)].filter(Boolean).join(' · '),
        tap: () => this.moreInfo(id), btn: { icon: 'mdi:pause', run: () => H.callService('media_player', 'media_pause', { entity_id: id }) } });
    }
    // Klima, das heizt
    const heating = ids.filter((id) => domainOf(id) === 'climate' && H.states[id] && H.states[id].attributes.hvac_action === 'heating');
    if (heating.length) caps.push({ key: 'heat', tone: 'var(--heat)', icon: 'mdi:fire', t1: `${heating.length} ${heating.length === 1 ? 'Heizung heizt' : 'Heizungen heizen'}`, t2: heating.map((x) => this.shortName(x)).join(', '), tap: () => this.moreInfo(heating[0]) });
    // Müll heute oder morgen
    const glanceWaste = ((this.config.overview && this.config.overview.glance) || []).filter((x) => x.type === 'waste');
    const wasteItems = glanceWaste.some((x) => x.show_days != null) ? [] : [...all, ...glanceWaste].filter((x) => x.type === 'waste');
    const seen = new Set(); const due = [];
    for (const w of wasteItems) for (const x of w.entities || []) {
      const e = typeof x === 'string' ? { entity: x } : x;
      if (seen.has(e.entity)) continue; seen.add(e.entity);
      const d = wasteDays(H.states[e.entity]);
      if (d !== null && d <= 1) due.push({ name: e.name || nameOf(H.states[e.entity], e.entity), d });
    }
    if (due.length) {
      const d0 = Math.min(...due.map((x) => x.d));
      const names = due.filter((x) => x.d === d0).map((x) => x.name).join(', ');
      caps.push({ key: 'waste', tone: 'var(--green)', icon: 'mdi:trash-can-outline', t1: d0 === 0 ? `Heute Abholung: ${names}` : `Morgen Abholung: ${names}`, t2: d0 === 0 ? 'Tonnen sollten draußen stehen' : 'Heute Abend rausstellen' });
    }
    // Wartung: schwache Batterien, Störungen, offline, Updates
    const mt = this.maintItems();
    if (mt.length) {
      const other = mt.filter((x) => x.kind !== 'update');
      const ups = mt.filter((x) => x.kind === 'update');
      const n = other.length + (ups.length ? 1 : 0);
      const parts = other.slice(0, 2).map((x) => `${x.name}: ${x.text}`);
      if (other.length > 2) parts.push(`+${other.length - 2}`);
      if (ups.length) parts.push(`${ups.length} ${ups.length === 1 ? 'Update' : 'Updates'}`);
      caps.push({ key: 'maint', tone: 'var(--amber)', icon: other.some((x) => x.kind === 'battery') ? 'mdi:battery-alert-variant-outline' : 'mdi:wrench-outline',
        t1: n === 1 && other.length ? `${other[0].name}: ${other[0].text}` : `Wartung: ${n} ${n === 1 ? 'Hinweis' : 'Hinweise'}`,
        t2: n === 1 && other.length ? MAINT_KIND[other[0].kind][0] : parts.join(' · '), tap: () => this.maintSheet() });
    }
    // Eigene Hinweise aus der Konfiguration
    for (const n of (this.config.overview && this.config.overview.notices) || []) {
      const s = H.states[n.entity];
      if (!s) continue;
      let hit = false;
      if (n.state !== undefined) hit = [].concat(n.state).map(String).includes(s.state);
      if (n.not_state !== undefined) hit = ![].concat(n.not_state).map(String).includes(s.state) && ok(s);
      if (n.above !== undefined) hit = num(s) !== null && num(s) > n.above;
      if (n.contains !== undefined) hit = String(s.state).toLowerCase().includes(String(n.contains).toLowerCase());
      if (!hit) continue;
      const t2 = n.text2 === 'state' ? s.state : n.text2 === 'since' ? `seit ${this.since(s)}` : n.text2 || '';
      caps.push({ key: `n-${n.entity}`, tone: n.tone ? `var(--${n.tone})` : 'var(--teal)', icon: n.icon || 'mdi:information-outline', t1: n.text, t2, alarm: !!n.alarm,
        tap: () => this.moreInfo(n.entity),
        btn: n.reset ? { icon: 'mdi:check', run: () => H.callService(domainOf(n.reset), 'turn_off', { entity_id: n.reset }) } : null });
    }
    return caps;
  }

  // Echter Zeitpunkt der letzten Zustandsänderung aus dem Verlauf. Ein Neustart von HA
  // setzt last_changed zurück, der Verlauf kennt den wirklichen Wechsel.
  changedAt(id) {
    const s = this.st(id);
    if (!s) return null;
    const key = `${id}|${s.state}|${s.last_changed}`;
    this._chg = this._chg || {};
    if (key in this._chg) return this._chg[key] || new Date(s.last_changed);
    this._chg[key] = null;
    const real = this._real || this._hass;
    if (real && real.callWS && !(this.config.demo_states && this.config.demo_states[id])) {
      real.callWS({ type: 'history/history_during_period', start_time: new Date(Date.now() - 21 * 86400000).toISOString(), end_time: new Date().toISOString(), entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false })
        .then((r) => {
          const arr = (r && r[id]) || [];
          let t = null;
          for (let i = arr.length - 1; i >= 0; i--) {
            const x = arr[i];
            if (BAD.has(x.s)) continue;
            if (x.s !== s.state) break;
            t = x.lc ?? x.lu;
          }
          this._chg[key] = t ? new Date(t * 1000) : new Date(s.last_changed);
          this.updateAll(true);
        })
        .catch(() => { this._chg[key] = new Date(s.last_changed); });
    }
    return new Date(s.last_changed);
  }

  when(d) {
    const t = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const days = Math.floor((a - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days <= 0) return `heute ${t}`;
    if (days === 1) return `gestern ${t}`;
    if (days < 7) return `${d.toLocaleDateString(LOCALE, { weekday: 'short' })} ${t}`;
    return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric' });
  }

  since(s) {
    if (!s) return '';
    const at = this.changedAt(s.entity_id) || new Date(s.last_changed);
    const m = Math.round((Date.now() - at.getTime()) / 60000);
    if (m < 1) return 'gerade eben';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
    return `${Math.floor(h / 24)} Tagen`;
  }

  // Alle Entitäten in HA (nicht nur die im Dashboard) nach Wartungsbedarf durchsuchen.
  // overview.maintenance: false schaltet ab, sonst { battery: 20, problems, offline, updates, phones, exclude: [...] }
  maintItems() {
    const H = this._hass;
    const cfg = this.config.overview && this.config.overview.maintenance;
    if (cfg === false || !H || !H.states) return [];
    const m = cfg && typeof cfg === 'object' ? cfg : {};
    const limit = m.battery ?? 20;
    const excl = [].concat(m.exclude || []).map(globRe);
    const ents = H.entities || {};
    const out = [];
    for (const [id, s] of Object.entries(H.states)) {
      const e = ents[id] || {};
      if (e.hidden || excl.some((r) => r.test(id))) continue;
      if (m.phones !== true && e.platform === 'mobile_app') continue;
      const d = domainOf(id); const dc = s.attributes.device_class;
      let kind = null, text = '';
      if (dc === 'battery' && limit !== false) {
        const v = num(s);
        if (d === 'sensor' && v !== null && v <= limit && s.attributes.unit_of_measurement === '%') { kind = 'battery'; text = `${fmtNum(v, 0)} %`; }
        else if (d === 'binary_sensor' && s.state === 'on') { kind = 'battery'; text = 'Batterie schwach'; }
      } else if (d === 'binary_sensor' && dc === 'problem' && s.state === 'on' && m.problems !== false) {
        kind = 'problem'; text = /end_of_life|lebensende/i.test(id) ? 'Lebensende erreicht' : 'Störung';
      } else if (d === 'binary_sensor' && dc === 'connectivity' && s.state === 'off' && m.offline !== false) {
        kind = 'offline'; text = 'offline';
      } else if (d === 'update' && s.state === 'on' && m.updates !== false) {
        kind = 'update'; text = [s.attributes.installed_version, s.attributes.latest_version].filter(Boolean).join(' → ');
      }
      if (kind) out.push({ id, kind, text, name: kind === 'update' ? s.attributes.title || nameOf(s, id).replace(/[- ]?Update$/i, '') : this.maintName(id, s) });
    }
    const order = Object.keys(MAINT_KIND);
    return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name, 'de'));
  }

  // Name für einen Wartungshinweis: Kachel desselben Geräts im Dashboard, sonst Gerätename
  maintName(id, s) {
    const H = this._hass;
    const ents = H.entities || {};
    const devId = ents[id] && ents[id].device_id;
    if (devId) {
      if (!this._devTile || this._devTileSig !== this.config) {
        this._devTile = {}; this._devTileSig = this.config;
        for (const { it } of this.allItems()) {
          const did = it.entity && it.name && ents[it.entity] && ents[it.entity].device_id;
          if (did && !this._devTile[did]) this._devTile[did] = it.entity;
        }
      }
      if (this._devTile[devId]) return this.shortName(this._devTile[devId]);
      const dv = H.devices && H.devices[devId];
      if (dv && (dv.name_by_user || dv.name)) return dv.name_by_user || dv.name;
    }
    return nameOf(s, id);
  }

  // --- WLAN-Geräte: wer ist gerade verbunden? -------------------------------------
  // Quelle sind die device_tracker der UniFi-Integration (auch versteckte), Attribute essid, ap_mac, radio, ip.
  wifiClients(f) {
    const H = this._hass; const out = [];
    const net = this.config.network || {};
    const own = {};
    for (const [k, v] of Object.entries(net.names || {})) own[String(k).toLowerCase()] = v;
    // Hostnamen aus DHCP (z. B. OPNsense, Attribut Leases/leases mit mac, address, hostname)
    const dhcp = {};
    for (const did of [].concat(net.dhcp || [])) {
      const ds = H.states[did]; if (!ds) continue;
      for (const l of ds.attributes.Leases || ds.attributes.leases || []) {
        if (!l || !l.hostname) continue;
        if (l.mac) dhcp[String(l.mac).toLowerCase()] = l.hostname;
        if (l.address) dhcp[l.address] = dhcp[l.address] || l.hostname;
      }
    }
    const nameFor = (a, id) => {
      const mac = String(a.mac || '').toLowerCase();
      const n = own[mac] || own[a.ip] || a.friendly_name || a.host_name || a.hostname || dhcp[mac] || dhcp[a.ip];
      if (n && n.toLowerCase() !== mac) return { name: n, guessed: false };
      const o = cleanOui(a.oui);
      return { name: o ? `Gerät von ${o}` : 'Unbekanntes Gerät', guessed: true };
    };
    for (const [id, s] of Object.entries(H.states)) {
      if (!id.startsWith('device_tracker.') || s.state !== 'home') continue;
      const a = s.attributes;
      if (!a.essid) continue;
      if (f.ssid && !hitState(f.ssid, a.essid)) continue;
      if (f.ap && !hitState(String(f.ap).toLowerCase(), String(a.ap_mac || '').toLowerCase())) continue;
      out.push({ id, s, a });
    }
    // dasselbe Gerät mit mehreren Trackern (gleiche MAC) nur einmal
    const seen = new Set();
    return out.filter((x) => { const k = x.a.mac || x.id; if (seen.has(k)) return false; seen.add(k); return true; })
      .map((x) => ({ ...x, ...nameFor(x.a, x.id) }))
      .sort((x, y) => (x.guessed - y.guessed) || x.name.localeCompare(y.name, 'de'));
  }

  clientsSheet(it, countId) {
    const f = it.clients === true ? {} : it.clients;
    const s0 = this._hass.states[countId];
    const dlg = this.dialog(it.name || nameOf(s0, countId), it.icon || 'mdi:wifi');
    dlg.body.innerHTML = '';
    this.clientList(dlg.body, f, countId);
    dlg.btn('Verlauf', '', () => this.entitySheet(countId, it));
    dlg.btn('Schließen', '', () => dlg.close());
  }

  // Fenster eines Access Points: Zustand, Firmware, Laufzeit, CPU, Speicher, IP und die verbundenen Geräte
  apSheet(it) {
    const H = this._hass; const k = apKeys(H, it);
    const g = (e) => (e ? this._hass.states[e] : null);
    const tr = g(k.tracker);
    const mac = String(it.mac || (tr && tr.attributes.mac) || '').toLowerCase();
    const dlg = this.dialog(it.name || nameOf(g(k.clients), k.clients), it.icon || 'mdi:access-point');
    const stats = mk('div', 'estats'); const stats2 = mk('div', 'estats');
    const stat = (parent, lab, icon, id) => {
      const x = mk('div', 'estat'); const kk = mk('div', 'k'); const ki = mk('ha-icon'); ki.setAttribute('icon', icon); kk.append(ki, lab);
      const v = mk('div', 'v', '–'); const sub = mk('div', 's'); x.append(kk, v, sub); parent.appendChild(x);
      if (id) x.addEventListener('click', () => this.entitySheet(id, {})); else x.style.cursor = 'default';
      return { el: x, v, s: sub };
    };
    const sCount = stat(stats, 'Geräte', 'mdi:devices', k.clients);
    const sState = stat(stats, 'Zustand', 'mdi:access-point-check', k.state);
    const sFw = stat(stats, 'Firmware', 'mdi:package-up', k.firmware);
    const sUp = stat(stats, 'Laufzeit', 'mdi:timer-outline', k.uptime);
    const sCpu = stat(stats2, 'CPU', 'mdi:cpu-64-bit', k.cpu);
    const sMem = stat(stats2, 'Speicher', 'mdi:memory', k.memory);
    const sIp = stat(stats2, 'Adresse', 'mdi:ip-network-outline', null);
    const list = mk('div');
    dlg.body.append(stats, stats2, list);
    const pct = (e) => { const n = num(g(e)); return n == null ? '–' : `${fmtNum(n, 0)} %`; };
    const tone = (el, t) => { el.style.color = t === 'bad' ? 'var(--red)' : t === 'warn' ? 'var(--amber)' : ''; };
    const live = () => {
      const n = num(g(k.clients));
      sCount.v.textContent = n == null ? '–' : fmtNum(n, 0);
      const st = g(k.state); const si = apStateInfo(this._hass, st);
      sState.v.textContent = si ? si.text : '–'; tone(sState.v, si && si.tone);
      sState.s.textContent = st ? `seit ${this.when(new Date(st.last_changed))}` : '';
      const fw = g(k.firmware);
      if (fw && ok(fw)) {
        const a = fw.attributes; const fi = apFirmwareInfo(fw, true);
        sFw.v.textContent = a.installed_version || '–';
        sFw.s.textContent = fi.tone === 'good' ? 'aktuell' : fi.text; tone(sFw.s, fi.tone);
      }
      const up = g(k.uptime); const boot = up && ok(up) ? new Date(up.state) : null;
      if (boot && !isNaN(boot)) {
        const m = Math.max(0, Math.round((Date.now() - boot.getTime()) / 60000));
        sUp.v.textContent = m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} Tage`;
        sUp.s.textContent = `seit ${boot.toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric', year: 'numeric' })}`;
      }
      sCpu.v.textContent = pct(k.cpu); sMem.v.textContent = pct(k.memory);
      const t = g(k.tracker);
      sIp.v.textContent = (t && t.attributes.ip) || '–'; sIp.s.textContent = mac;
      sIp.v.style.fontSize = '18px';
    };
    live();
    if (this.sheet) this.sheet.update = live;
    if (mac) this.clientList(list, { ap: mac }, k.clients);
    else list.appendChild(mk('div', 'quiet', 'Ohne MAC-Adresse des Access Points (mac oder Tracker) kann die Karte die Geräte nicht zuordnen.'));
    dlg.btn('Verlauf', '', () => this.entitySheet(k.clients, it));
    dlg.btn('Schließen', '', () => dlg.close());
  }

  // Liste der verbundenen WLAN-Geräte (für clientsSheet und apSheet)
  clientList(parent, f, countId) {
    const apNames = (this.config.network && this.config.network.ap_names) || {};
    const list = this.wifiClients(f);
    const total = num(this._hass.states[countId]);
    const box = mk('div', 'sh-runs');
    if (!list.length) box.appendChild(mk('div', 'quiet', 'Keine Geräte mit Namen gefunden.'));
    for (const x of list) {
      const a = x.a;
      const r = mk('div', 'sh-run'); r.style.cursor = 'pointer';
      const name = x.name;
      const ap = a.ap_mac && (apNames[String(a.ap_mac).toLowerCase()] || apNames[a.ap_mac]);
      const parts = [
        a.host_name && a.host_name !== name ? a.host_name : null,
        a.ip, x.guessed ? a.mac : null, BAND[a.radio] || null,
        f.ssid ? null : a.essid,
        f.ap ? null : ap,
        a.is_guest ? 'Gast' : null,
        `seit ${this.when(new Date(x.s.last_changed))}`,
      ].filter(Boolean);
      r.append(mk('b', null, name), mk('span', null, parts.join(' · ')));
      r.addEventListener('click', () => this.moreInfo(x.id));
      box.appendChild(r);
    }
    const head = mk('div', 'dsec', total !== null && total !== list.length ? `${list.length} von ${total} Geräten mit Namen` : `${list.length} Geräte`);
    parent.append(head, box);
    if (total !== null && total > list.length) {
      parent.appendChild(mk('div', 'quiet', `${total - list.length} weitere ohne Tracker in Home Assistant (neue Geräte legt UniFi abgeschaltet an).`));
    }
  }

  maintSheet() {
    const dlg = this.dialog('Wartung', 'mdi:wrench-outline');
    const render = () => {
      dlg.body.innerHTML = '';
      const items = this.maintItems();
      if (!items.length) { dlg.body.appendChild(mk('div', 'quiet', 'Alles in Ordnung.')); return; }
      for (const [kind, [title, icon]] of Object.entries(MAINT_KIND)) {
        const list = items.filter((x) => x.kind === kind);
        if (!list.length) continue;
        const h = mk('div', 'dsec'); const hi = mk('ha-icon'); hi.setAttribute('icon', icon); hi.style.cssText = '--mdc-icon-size:16px;margin-right:6px';
        h.append(hi, `${title} (${list.length})`);
        const box = mk('div', 'sh-runs');
        for (const x of list) {
          const r = mk('div', 'sh-run'); r.style.cursor = 'pointer';
          r.append(mk('b', null, x.name), mk('span', null, x.text));
          r.addEventListener('click', () => this.moreInfo(x.id));
          box.appendChild(r);
        }
        dlg.body.append(h, box);
      }
    };
    render();
    dlg.btn('Schließen', '', () => dlg.close());
  }

  renderCaps() {
    const caps = this.buildCaps();
    const sig = caps.map((c) => `${c.key}|${c.t1}|${c.t2}|${c.image || ''}`).join('#');
    if (sig === this.nowSig) return;
    const prev = new Set((this.nowSig || '').split('#').map((x) => x.split('|')[0]));
    this.nowSig = sig;
    this.nowRow.innerHTML = '';
    if (!caps.length) { this.nowRow.appendChild(mk('div', 'quiet', 'Alles ruhig. Keine Lichter an, alles zu.')); return; }
    caps.sort((a, b) => (b.alarm ? 1 : 0) - (a.alarm ? 1 : 0));
    for (const c of caps) {
      const kind = c.alarm ? 'alarm' : c.key.startsWith('n-') ? 'notice' : c.key.startsWith('media_player.') ? 'media' : c.key;
      const el = mk('div', `cap glass k-${kind}${c.alarm ? ' alarm' : ''}`);
      if (prev.has(c.key)) el.style.animation = c.alarm ? 'pulse 1.6s ease-in-out infinite' : 'none';
      if (c.tone) el.style.setProperty('--tone', c.tone);
      const ci = mk('div', 'ci');
      if (c.image) ci.style.backgroundImage = `url("${c.image}")`;
      else { const i = mk('ha-icon'); i.setAttribute('icon', c.icon); ci.appendChild(i); }
      const ct = mk('div', 'ct'); ct.append(mk('div', 't1', c.t1), mk('div', 't2', c.t2));
      el.append(ci, ct);
      if (c.btn) {
        const b = mk('button', 'cb'); const bi = mk('ha-icon'); bi.setAttribute('icon', c.btn.icon); b.appendChild(bi);
        b.addEventListener('click', (e) => { e.stopPropagation(); c.btn.run(); });
        el.appendChild(b);
      }
      if (c.tap) el.addEventListener('click', c.tap);
      else if (/^[a-z_]+\.[a-z0-9_]+$/.test(c.key) && this._hass.states[c.key]) el.addEventListener('click', () => this.moreInfo(c.key));
      this.nowRow.appendChild(el);
    }
  }

  // --- Aktualisieren -----------------------------------------------------------
  updateHeader() {
    if (!this._hass || !this.h1) return;
    const now = new Date();
    const hr = now.getHours();
    const greet = hr < 5 ? 'Gute Nacht' : hr < 11 ? 'Guten Morgen' : hr < 17 ? 'Guten Tag' : hr < 22 ? 'Guten Abend' : 'Gute Nacht';
    const who = this.config.name || (this._hass.user && this._hass.user.name ? this._hass.user.name.split(' ')[0] : '');
    const page = this.page === 'home' ? null : this.config.pages.find((p) => p.id === this.page);
    this.h1.textContent = page ? page.name : `${greet}${who ? `, ${who}` : ''}.`;
    this.sub.innerHTML = '';
    const date = now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
    const time = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    this.sub.append(`${date} · `, mk('b', null, time));
    const ws = this.config.overview && this.st(this.config.overview.weather);
    if (ws && ws.attributes.temperature != null) this.sub.append(` · ${fmtNum(ws.attributes.temperature, 0)}° ${(COND[ws.state] || [ws.state])[0]}`);
  }

  updatePeople() {
    const list = this.config.people || [];
    if (!list.length) return;
    const sig = list.map((p) => { const s = this.st(typeof p === 'string' ? p : p.entity); return s ? `${s.state}${s.attributes.entity_picture}` : ''; }).join();
    if (sig === this.peopleSig) return;
    this.peopleSig = sig;
    this.people.innerHTML = '';
    for (const p of list) {
      const id = typeof p === 'string' ? p : p.entity;
      const s = this.st(id); if (!s) continue;
      const el = mk('div', `person${s.state === 'home' ? ' home' : ''}`);
      const name = (typeof p === 'object' && p.name) || s.attributes.friendly_name || id;
      el.title = `${name}: ${STATE_DE[s.state] || s.state}`;
      if (s.attributes.entity_picture) { const im = mk('img'); im.src = s.attributes.entity_picture; im.alt = ''; el.appendChild(im); } else el.textContent = name.slice(0, 1).toUpperCase();
      el.addEventListener('click', () => this.moreInfo(id));
      this.people.appendChild(el);
    }
  }

  updateBadges() {
    for (const p of this.config.pages) {
      const b = this.navBtns[p.id]; if (!b) continue;
      const n = this.allItems((x) => x.id === p.id).filter(({ it }) => it.entity && this.isAlert(it.entity)).length;
      b._badge.style.display = n ? '' : 'none';
      b._badge.textContent = n;
    }
  }

  updateAll(force) {
    if (!this._hass || !this.built) return;
    if (this.sheet && this.sheet.update) { try { this.sheet.update(); } catch (e) { /* egal */ } }
    if (this._dark !== this.theme()) this.applyTheme();
    for (const t of this.tiles) {
      if (force && t instanceof Tile) { t.last = undefined; t.lastSt = undefined; }
      try { t.update(); } catch (e) { console.warn('glas-dashboard', e); }
    }
    if (this.page === 'home') {
      this.renderCaps();
      const c = this.config.overview || {};
      if (this.wx && this.st(c.weather) !== this.wx.last) this.renderWeather();
    }
    this.updatePeople();
    this.updateBadges();
    if (force) this.updateHeader();
  }
}

// In der Kartenauswahl: ohne Angaben baut sich die Karte selbst auf
GlasDashboardCard.getStubConfig = () => ({});
if (!customElements.get('glas-dashboard-card')) customElements.define('glas-dashboard-card', GlasDashboardCard);

// Dashboard-Strategie: "strategy: { type: custom:glas-dashboard }" ergibt eine Panel-Ansicht mit der Karte.
// Weitere Schlüssel der Strategie (name, blur, overview …) gehen an die Karte.
class GlasDashboardStrategy extends HTMLElement {
  static async generate(config) {
    const { type, ...rest } = config || {};
    return { title: 'Glas', views: [{ title: 'Glas', path: 'glas', type: 'panel', cards: [{ type: 'custom:glas-dashboard-card', ...rest }] }] };
  }
}
if (!customElements.get('ll-strategy-dashboard-glas-dashboard')) customElements.define('ll-strategy-dashboard-glas-dashboard', GlasDashboardStrategy);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'glas-dashboard-card')) {
  window.customCards.push({ type: 'glas-dashboard-card', name: 'Glas Dashboard', description: 'Ganzes Dashboard im Glas-Stil, hell und dunkel' });
}
console.info(`%c GLAS DASHBOARD %c ${VERSION} `, 'background:#b9814a;color:#fff;border-radius:4px 0 0 4px;padding:2px 6px', 'background:#2b2118;color:#fff;border-radius:0 4px 4px 0;padding:2px 6px');
