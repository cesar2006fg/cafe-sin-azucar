import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createPush } from './avisos.js';

const PORT = process.env.PORT || 3000;
const DIR = process.env.DATA_DIR || path.join(import.meta.dirname, 'data');
const FILE = path.join(DIR, 'eventos.json');
let PASSWORD = process.env.PANEL_PASSWORD;
if (!PASSWORD) {
  PASSWORD = crypto.randomBytes(9).toString('base64url');
  console.log(`Sin PANEL_PASSWORD. Contraseña temporal del panel: ${PASSWORD}`);
}

// Guarda solo eventos vigentes. Al vencer se eliminan del archivo.
fs.mkdirSync(DIR, { recursive: true });
let events = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
function save() {
  if (events.length) fs.writeFileSync(FILE, JSON.stringify(events));
  else fs.rmSync(FILE, { force: true });
}
function purge() {
  const live = events.filter(e => e.end > Date.now());
  if (live.length !== events.length) { events = live; save(); }
}
purge();
setInterval(purge, 30_000).unref();
const push = createPush(DIR, process.env.CONTACTO);
const ICON = fs.readFileSync(path.join(import.meta.dirname, 'icono.png'));

const sessions = new Map();
const SESSION_MS = 2 * 60 * 60 * 1000;
let failures = 0, lockedUntil = 0;

const hash = s => crypto.createHash('sha256').update(s).digest();
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Hora del centro de México (UTC-6 todo el año).
const parseDate = s => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) ? Date.parse(s + ':00-06:00') : NaN;
const fmt = (ms, o) => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', ...o }).format(ms);
const day = ms => fmt(ms, { weekday: 'long', day: 'numeric', month: 'long' });
const hour = ms => fmt(ms, { hour: 'numeric', minute: '2-digit' });

const CSS = `
:root{--mantel:#d3e6f2;--cuadro:#8dbbd852;--cafe:#2a1512;--rojo:#c42d1a;--papel:#fff}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{overflow-x:clip}
body{margin:0;min-height:100vh;overflow-x:clip;color:var(--cafe);font:17px/1.5 system-ui,sans-serif;background:
repeating-linear-gradient(90deg,var(--cuadro) 0 28px,transparent 28px 56px),
repeating-linear-gradient(var(--cuadro) 0 28px,transparent 28px 56px),var(--mantel)}
main{position:relative;width:min(100% - 32px,600px);margin:auto;padding:88px 0 64px}
.top{position:fixed;top:16px;right:16px;z-index:2}
.hero{display:flex;flex-direction:column;padding:0 0 28px}
h1{position:relative;z-index:1;font-size:clamp(3.9rem,19vw,7rem);line-height:.84;letter-spacing:-.055em;font-weight:900;margin:0}
h1 span:last-child{display:block}
.taza{order:-1;display:block;width:min(100%,400px);margin:-48px 0 12px;overflow:visible}
.terron{transform-box:fill-box;transform-origin:center;animation:fuera 1.1s .35s cubic-bezier(.2,.8,.2,1) both}
.terron.dos{animation-delay:.5s}
.remolino{transform-box:view-box;transform-origin:150px 150px;animation:girar 9s linear infinite}
@keyframes girar{to{transform:rotate(360deg)}}
.vapor{opacity:0;animation:vapor 4.5s ease-in-out infinite}
.v2{animation-delay:1.5s}.v3{animation-delay:3s}
@keyframes vapor{0%{opacity:0;transform:translateY(26px)}40%{opacity:.75}100%{opacity:0;transform:translateY(-44px)}}
.onda{transform-box:fill-box;transform-origin:center;opacity:0;animation:onda 4s ease-out infinite}.o2{animation-delay:2s}
@keyframes onda{0%{opacity:.8;transform:scale(.1)}100%{opacity:0;transform:scale(1)}}
@keyframes fuera{from{transform:translate(var(--x),var(--y)) rotate(-150deg)}}
.uno{--x:-175px;--y:-81px}.dos{--x:-130px;--y:-124px}
h2{font-size:1.6rem;font-weight:900;letter-spacing:-.02em;margin:32px 0 16px}
.card{background:var(--papel);padding:36px 32px;margin:0 0 20px;
mask:linear-gradient(#000 0 0) center/calc(100% - 20px) calc(100% - 20px) no-repeat,radial-gradient(circle,#000 69%,transparent 71%) 0 0/20px 20px round}
.when{margin:0;font-weight:600}.when::first-letter{text-transform:uppercase}
.place{font-size:clamp(1.8rem,8vw,2.5rem);line-height:1.08;letter-spacing:-.025em;font-weight:800;margin:10px 0 20px;overflow-wrap:anywhere;white-space:pre-line}
.note{white-space:pre-line;overflow-wrap:anywhere}
.mapa{display:block;width:100%;height:260px;border:0;border-radius:6px;background:#e7eff4;margin:0 0 20px}
.acciones{display:flex;flex-wrap:wrap;gap:12px}
.fin{flex-basis:100%;margin:0}
button,.btn{display:inline-block;text-decoration:none;font:inherit;font-weight:700;min-height:48px;padding:10px 22px;border:0;border-radius:24px;background:var(--cafe);color:#fff;cursor:pointer}
button.claro{background:#fff;color:var(--cafe);box-shadow:inset 0 0 0 2px var(--cafe)}
button:active,.btn:active{transform:scale(.97)}
button.red{background:var(--rojo)}
:focus-visible{outline:3px solid var(--rojo);outline-offset:3px}
button.red:focus-visible{outline-color:var(--cafe)}
label{display:block;font-weight:700;margin-bottom:16px}
input,textarea{display:block;width:100%;font:inherit;padding:12px;margin-top:6px;border:2px solid var(--cafe);background:#fff;color:inherit;border-radius:6px}
.err{color:#fff;background:var(--rojo);padding:12px 16px;font-weight:700}
@media(min-width:960px){.hero{position:relative;display:block;padding:12px 0 72px}h1 span{display:block}.taza{position:absolute;top:-34px;right:-172px;width:436px;margin:0}}
@media(prefers-reduced-motion:reduce){.terron,.remolino,.vapor,.onda{animation:none}}
.avisos{margin:36px 0}.avisos h2{margin-bottom:6px}.avisos p{margin:0 0 16px}
footer{margin-top:32px;font-size:1rem}
footer p{margin:0}
footer a,.texto a{color:inherit;font-weight:700;text-underline-offset:3px}
.texto h3{margin:24px 0 4px;font-size:1.15rem;line-height:1.25}
.texto p{margin:0 0 8px}`;

// Taza vista desde arriba. Los terrones salen de ella al cargar.
const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * 360 / n, i)).join('');
// Un brazo de la espiral de crema, del centro a la orilla del café.
const arm = Array.from({ length: 25 }, (_, i) => {
  const a = i / 24 * 4.4, r = 5 + i / 24 * 57;
  return `${i ? 'L' : 'M'}${(150 + r * Math.cos(a)).toFixed(1)} ${(150 + r * Math.sin(a)).toFixed(1)}`;
}).join('');
const TAZA = `<svg class="taza" viewBox="0 0 380 300" aria-hidden="true">
<defs><radialGradient id="cafe"><stop offset="0" stop-color="#6b3517"/><stop offset=".6" stop-color="#3c1a0e"/><stop offset=".88" stop-color="#2a1512"/><stop offset="1" stop-color="#a5602c"/></radialGradient></defs>
<circle cx="154" cy="160" r="139" fill="#2a1512" opacity=".18"/>
<circle cx="150" cy="150" r="140" fill="#c42d1a"/><circle cx="150" cy="150" r="130" fill="#fff"/>
${ring(16, (a, i) => `<g transform="rotate(${a} 150 150)"><ellipse cx="150" cy="42" rx="12" ry="17" fill="${i % 2 ? '#1f5f8b' : '#c42d1a'}"/><ellipse cx="150" cy="45" rx="5" ry="9" fill="#f5b82e"/></g>`)}
${ring(16, a => `<circle cx="150" cy="27" r="4" fill="#1f5f8b" transform="rotate(${a + 11.25} 150 150)"/>`)}
<circle cx="154" cy="158" r="88" fill="#2a1512" opacity=".2"/>
<rect x="200" y="72" width="62" height="24" rx="12" transform="rotate(180 150 150) rotate(-42 231 84)" fill="#c42d1a"/>
<circle cx="150" cy="150" r="86" fill="#c42d1a"/><circle cx="150" cy="150" r="78" fill="#fff"/><circle cx="150" cy="150" r="70" fill="url(#cafe)"/>
<g class="remolino" fill="none" stroke-linecap="round" stroke-linejoin="round">${ring(3, a => `<g transform="rotate(${a} 150 150)"><path d="${arm}" stroke="#b8743c" stroke-width="13"/><path d="${arm}" stroke="#f6dcb4" stroke-width="6"/></g>`)}</g>
<g fill="none" stroke="#fff" stroke-width="2.5"><circle class="onda" cx="150" cy="150" r="66"/><circle class="onda o2" cx="150" cy="150" r="66"/></g>
<path d="M97 124a59 59 0 0 1 27-27" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".75"/>
<g fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"><path class="vapor" d="M112 176c-18-22 16-36 0-60s13-32 3-54"/><path class="vapor v2" d="M150 184c-18-22 16-36 0-60s13-32 3-54"/><path class="vapor v3" d="M188 176c-18-22 16-36 0-60s13-32 3-54"/></g>
<g transform="rotate(8 335 120)" stroke="#2a1512" stroke-width="3"><rect x="330" y="108" width="10" height="92" rx="5" fill="#f5b82e"/><ellipse cx="335" cy="92" rx="17" ry="25" fill="#f5b82e"/><ellipse cx="335" cy="91" rx="9" ry="16" fill="#ffdc85" stroke="none"/></g>
<g class="terron uno"><path d="M306 226l34-8 8 34-34 8z" fill="#8fb0c4"/><path d="M304 218l34-8 8 34-34 8z" fill="#fff" stroke="#2a1512" stroke-width="3" stroke-linejoin="round"/></g>
<g class="terron dos"><path d="M272 260l30 14-14 30-30-14z" fill="#8fb0c4"/><path d="M272 252l30 14-14 30-30-14z" fill="#fff" stroke="#2a1512" stroke-width="3" stroke-linejoin="round"/></g>
</svg>`;

const JS = `
document.addEventListener('click', async e => {
  if (e.target.id === 'salir') { document.body.hidden = true; location.replace('https://www.google.com/'); }
  if (e.target.dataset.copy) {
    try { await navigator.clipboard.writeText(e.target.dataset.copy); e.target.textContent = 'Dirección copiada'; }
    catch { e.target.textContent = 'No se pudo copiar'; }
  }
});
// Evita que la página reaparezca con datos viejos al usar "atrás".
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

const caja = document.getElementById('avisos');
if (caja) {
  const texto = caja.querySelector('p'), boton = caja.querySelector('button');
  const EXPLICA = texto.textContent;
  let activo = null;
  const pinta = (msg, etiqueta) => { texto.textContent = msg; boton.hidden = !etiqueta; boton.textContent = etiqueta || ''; boton.disabled = false; };
  const manda = async (ruta, sub) => { const r = await fetch(ruta, { method: 'POST', body: new URLSearchParams({ endpoint: sub.endpoint }) }); if (!r.ok) throw new Error(); };
  const listo = sub => { activo = sub; pinta('Avisos activados en este celular o computadora.', 'Quitar avisos'); };
  const BLOQUEADO = 'Los avisos están bloqueados. Actívalos en los ajustes de tu navegador y vuelve a entrar.';
  const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  (async () => {
    caja.hidden = false;
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
      return pinta(iphone ? 'En iPhone, toca Compartir, luego «Agregar a inicio», y abre Café desde ahí para activar los avisos.' : 'Este navegador no permite avisos. Prueba con otro, sin modo incógnito.');
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { listo(sub); manda('/avisos/alta', sub).catch(() => {}); }
    else if (Notification.permission === 'denied') pinta(BLOQUEADO);
  })();

  boton.addEventListener('click', async () => {
    boton.disabled = true;
    if (activo) {
      const sub = activo; activo = null;
      await manda('/avisos/baja', sub).catch(() => {});
      await sub.unsubscribe().catch(() => {});
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.unregister();
      return pinta('Avisos quitados. ' + EXPLICA, 'Avísame');
    }
    let sub;
    try {
      const permiso = await Notification.requestPermission();
      if (permiso === 'denied') return pinta(BLOQUEADO);
      if (permiso !== 'granted') return pinta(EXPLICA, 'Avísame');
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: caja.dataset.key });
      await manda('/avisos/alta', sub);
      listo(sub);
    } catch {
      if (sub) await sub.unsubscribe().catch(() => {});
      pinta('No se pudieron activar los avisos. Revisa tu conexión e intenta de nuevo.', 'Avísame');
    }
  });
}`;

// No guarda páginas ni eventos en el celular: solo muestra el aviso.
const SW = `
addEventListener('install', () => skipWaiting());
addEventListener('push', e => e.waitUntil(registration.showNotification('Tu café está listo ☕', { tag: 'cafe', renotify: true, icon: '/icono.png' })));
addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow('/')); });`;
const MANIFEST = JSON.stringify({ name: 'Café', short_name: 'Café', start_url: '/', display: 'standalone', background_color: '#d3e6f2', theme_color: '#d3e6f2', icons: [{ src: '/icono.png', sizes: '512x512', type: 'image/png' }] });

const page = body => `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Café</title><link rel="icon" href="/icono.png"><link rel="apple-touch-icon" href="/icono.png"><link rel="manifest" href="/app.webmanifest"><link rel="stylesheet" href="/s.css"><script src="/s.js" defer></script>
</head><body><main><div class="top"><button class="red" id="salir" type="button">Salir rápido</button></div>${body}${body.includes('action="/panel/') ? '' : '<footer><p>Esta página no te pide tus datos ni te pone cookies. Los avisos son opcionales. El mapa es de Google y puede usar las suyas. <a href="/privacidad">Aviso de privacidad y cookies</a></p></footer>'}</main></body></html>`;

const query = s => encodeURIComponent(s.replace(/\s+/g, ' '));
// inert: evita que el mapa robe el foco y mueva la página; para explorarlo está el botón.
// credentialless: donde el navegador lo soporta, el mapa carga sin las cookies de Google.
const map = e => `<iframe class="mapa" title="Mapa del lugar" src="https://www.google.com/maps?q=${query(e.place)}&amp;z=16&amp;hl=es&amp;output=embed" referrerpolicy="no-referrer" credentialless inert></iframe>`;
const mapLink = e => `<a class="btn" href="https://www.google.com/maps/search/?api=1&amp;query=${query(e.place)}" target="_blank" rel="noopener noreferrer">Ver en el mapa</a>`;

const card = (e, extra) => `<article class="card"><p class="when">${esc(day(e.start))}, ${esc(hour(e.start))}</p>
<p class="place">${esc(e.place)}</p>${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}${map(e)}<div class="acciones">${mapLink(e)}${extra}</div></article>`;

const avisame = () => `<section class="avisos" id="avisos" data-key="${push.publicKey}" hidden><h2>¿Te avisamos del próximo?</h2>
<p aria-live="polite">Te llega «Tu café está listo ☕», sin dirección. Guardamos un identificador anónimo hasta que quites los avisos.</p><button type="button">Avísame</button></section>`;

const home = () => page(`<header class="hero"><h1><span>Café </span><span>sin </span><span>azúcar</span></h1>${TAZA}</header>${events.length
  ? events.map(e => card(e, `<button class="claro" type="button" data-copy="${esc(e.place)}">Copiar dirección</button>`)).join('')
  : '<div class="card"><p class="place">Todavía no hay evento.</p><p>Cuando haya lugar, aparece aquí.</p></div>'}${avisame()}`);

// Quién responde por el sitio. Se definen en .env; si faltan, no se muestran.
const { RESPONSABLE, CONTACTO } = process.env;
const privacy = () => page(`<h2>Aviso de privacidad y cookies</h2><article class="card texto">
${RESPONSABLE || CONTACTO ? `<h3>Quién es responsable</h3><p>${esc([RESPONSABLE, CONTACTO].filter(Boolean).join('. Contacto: '))}</p>` : ''}
<h3>Tus datos</h3><p>No pedimos nombre, correo, teléfono ni ubicación. No hay cuentas, estadísticas ni publicidad.</p>
<p>El servicio que aloja el sitio puede registrar por un tiempo datos técnicos, como tu dirección IP.</p>
<h3>Eventos</h3><p>Cada evento se borra del sitio al llegar su hora de fin. No guardamos eventos pasados.</p>
<h3>Cookies</h3><p>No te ponemos cookies. Solo el panel de quienes organizan usa una para mantener la sesión, y dura máximo 2 horas.</p>
<h3>Avisos opcionales</h3><p>Si tocas «Avísame», guardamos un identificador anónimo que crea tu navegador. No dice quién eres. El aviso pasa por el servicio de tu navegador (Google, Apple, Mozilla o Microsoft) y no lleva la dirección.</p>
<p>Tu navegador guarda el permiso y la suscripción, y el aviso puede verse en tu pantalla bloqueada. Con «Quitar avisos» borramos tu identificador. El permiso se quita en los ajustes del navegador.</p>
<h3>Mapa de Google</h3><p>El mapa lo carga Google, que recibe tu dirección IP y el lugar del evento, y puede usar sus propias cookies.</p>
<p>Si abres Google Maps con tu cuenta, la búsqueda puede quedar en tu historial de Google. <a href="https://policies.google.com/privacy?hl=es" target="_blank" rel="noopener noreferrer">Privacidad de Google</a></p>
<h3>Historial de tu celular</h3><p>Tu navegador puede guardar esta visita y nosotras no podemos borrarla. Para que no quede, abre el link en modo incógnito.</p>
<p>«Salir rápido» cambia de página, pero no borra el historial.</p>
<h3>Cuida la ubicación</h3><p>Quien tenga el link puede ver el lugar. No lo reenvíes ni compartas capturas.</p>
<p>Última actualización: 28 de diciembre de 2026.</p></article><p><a class="btn" href="/">Volver</a></p>`);

const error = m => m ? `<p class="err" role="alert">${esc(m)}</p>` : '';
const login = m => page(`<h2>Panel</h2>${error(m)}<form class="card" method="post" action="/panel/entrar">
<label>Contraseña<input type="password" name="password" autocomplete="off" required autofocus></label><button>Entrar</button></form>`);
const panel = (m, v = {}) => page(`<h2>Publicar evento</h2>${error(m)}<p>Al publicar se avisa a quienes activaron los avisos: ${push.count()}.</p><form class="card" method="post" action="/panel/publicar" autocomplete="off">
<label>Ubicación (calle, número, colonia y ciudad)<textarea name="place" rows="2" maxlength="300" required>${esc(v.place || '')}</textarea></label>
<label>Empieza<input type="datetime-local" name="start" value="${esc(v.start || '')}" required></label>
<label>Termina (a esa hora se borra)<input type="datetime-local" name="end" value="${esc(v.end || '')}" required></label>
<label>Nota (opcional)<textarea name="note" rows="2" maxlength="500">${esc(v.note || '')}</textarea></label>
<button>Publicar</button></form><h2>Publicados</h2>${events.map(e => card(e,
  `<form method="post" action="/panel/borrar"><input type="hidden" name="id" value="${e.id}"><button class="red">Borrar ya</button></form><p class="fin">Se borra: ${esc(day(e.end))}, ${esc(hour(e.end))}</p>`)).join('') || '<p>Nada publicado.</p>'}
<form method="post" action="/panel/cerrar"><button>Cerrar sesión</button></form>`);

async function readForm(req) {
  let size = 0; const chunks = [];
  for await (const c of req) {
    if ((size += c.length) > 10_000) throw new Error('too large');
    chunks.push(c);
  }
  return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
}

const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'text/html') => {
    res.writeHead(code, {
      'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src https://www.google.com https://maps.google.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(body);
  };
  const go = (cookie) => { if (cookie) res.setHeader('Set-Cookie', cookie); res.writeHead(303, { Location: '/panel', 'Cache-Control': 'no-store' }); res.end(); };
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  const cookie = (v, age) => `s=${v}; Path=/panel; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
  try {
    purge();
    const url = req.url.split('?')[0];
    if (req.method === 'GET') {
      if (url === '/') return send(200, home());
      if (url === '/privacidad') return send(200, privacy());
      if (url === '/sw.js') return send(200, SW, 'text/javascript');
      if (url === '/app.webmanifest') return send(200, MANIFEST, 'application/manifest+json');
      if (url === '/icono.png') return send(200, ICON, 'image/png');
      if (url === '/s.css') return send(200, CSS, 'text/css');
      if (url === '/s.js') return send(200, JS, 'text/javascript');
    }
    const token = /(?:^|;\s*)s=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
    const auth = sessions.get(token) > Date.now();
    if (req.method === 'GET' && url === '/panel') return send(200, auth ? panel() : login());
    if (req.method !== 'POST') return send(404, page('<h2>No existe esta página.</h2>'));

    const f = await readForm(req);
    if (url === '/avisos/alta') return push.add(f.endpoint || '') ? send(200, 'ok', 'text/plain') : send(400, 'no', 'text/plain');
    if (url === '/avisos/baja') { push.remove(f.endpoint || ''); return send(200, 'ok', 'text/plain'); }
    if (url === '/panel/entrar') {
      if (Date.now() < lockedUntil) return send(429, login('Demasiados intentos. Espera un minuto.'));
      if (!crypto.timingSafeEqual(hash(f.password || ''), hash(PASSWORD))) {
        if (++failures >= 5) { failures = 0; lockedUntil = Date.now() + 60_000; }
        return send(401, login('Contraseña incorrecta.'));
      }
      failures = 0;
      for (const [k, t] of sessions) if (t <= Date.now()) sessions.delete(k);
      const id = crypto.randomBytes(32).toString('base64url');
      sessions.set(id, Date.now() + SESSION_MS);
      return go(cookie(id, SESSION_MS / 1000));
    }
    if (!auth) return send(401, login('Vuelve a entrar.'));
    if (url === '/panel/cerrar') { sessions.delete(token); return go(cookie('', 0)); }
    if (url === '/panel/borrar') { events = events.filter(e => e.id !== f.id); save(); return go(); }
    if (url === '/panel/publicar') {
      const place = (f.place || '').trim().slice(0, 300), note = (f.note || '').trim().slice(0, 500);
      const start = parseDate(f.start), end = parseDate(f.end);
      if (!place) return send(400, panel('Falta la ubicación.', f));
      if (!(end > start)) return send(400, panel('La hora de fin debe ser después del inicio.', f));
      if (end <= Date.now()) return send(400, panel('Ese evento ya terminó. Revisa la fecha.', f));
      events.push({ id: crypto.randomUUID(), place, note, start, end });
      events.sort((a, b) => a.start - b.start);
      save();
      push.notify(end).catch(() => console.log('No se pudieron enviar los avisos.'));
      return go();
    }
    send(404, page('<h2>No existe esta página.</h2>'));
  } catch {
    if (!res.headersSent) send(400, page('<h2>Algo falló. Intenta de nuevo.</h2>'));
  }
});
server.listen(PORT, () => console.log(`Listo: http://localhost:${PORT}  |  Panel: http://localhost:${PORT}/panel`));
