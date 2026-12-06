/* AGOOJIYÉ Mobility · écran de bord. Interface web chargée dans l'APK (ou dans un navigateur pour les essais). */
(function () {
  'use strict';
  var C = window.AGJ_CONTENT || { lines: [], news: [], quiz: [], videos: [], radio: {} };
  var NATIVE = typeof window.AGJ !== 'undefined';
  var Q = new URLSearchParams(location.search);
  var AG = NATIVE ? window.AGJ : null;

  /* ---------- réglages ---------- */
  var DEF = { fn: 'avant', ligne: '1', lang: 'fr', txt: 'grand', thm: 'nuit', lum: 'auto', acc: 'laiton', src: 'simu', unit: 'kmh', son: 'oui', anim: 'oui', pin: '', vehicle: 'AGJ-001', fleetKey: 'agj', updateUrl: '', obd: '', setupDone: false };
  var ACC = {
    laiton: { g: 'linear-gradient(115deg,#b27a4c 0%,#dca56f 22%,#f8dcae 42%,#fff1cf 50%,#e0a972 62%,#bd844f 82%,#cf9760 100%)', s: ['#b27a4c', '#fff1cf', '#d29a63'] },
    cuivre: { g: 'linear-gradient(115deg,#8f3f1d,#d9774a 45%,#f2b08a 55%,#b4532b)', s: ['#8f3f1d', '#f2b08a', '#b4532b'] },
    argent: { g: 'linear-gradient(115deg,#8791a8,#d9deea 45%,#ffffff 52%,#a3adc3)', s: ['#8791a8', '#ffffff', '#a3adc3'] },
    vert: { g: 'linear-gradient(115deg,#1f9c7c,#6ff0c8 50%,#c9ffee 56%,#2bb994)', s: ['#1f9c7c', '#c9ffee', '#2bb994'] }
  };
  var LOCKED = [];
  function loadCfg() {
    var raw;
    try { raw = NATIVE ? AG.getConfig() : (localStorage.getItem('agj_cfg') || '{}'); } catch (e) { raw = '{}'; }
    var o = {};
    try { o = JSON.parse(raw); } catch (e) { o = {}; }
    LOCKED = o._locked || [];
    delete o._locked;
    var c = Object.assign({}, DEF, o);
    if (!NATIVE) {
      Q.forEach(function (v, k) { if (k in DEF) c[k] = v; });
      if (Q.get('setup') === '0') c.setupDone = true;
    }
    return c;
  }
  var cfg = loadCfg();
  function saveCfg() {
    var s = JSON.stringify(cfg);
    try { if (NATIVE) AG.setConfig(s); else localStorage.setItem('agj_cfg', s); } catch (e) {}
  }

  /* ---------- textes ---------- */
  var T = {
    fr: { next: 'PROCHAIN ARRÊT', req: 'ARRÊT DEMANDÉ', ask: 'Demander l’arrêt', asked: 'Arrêt demandé · merci', bat: 'BATTERIE', stop: 'ARRÊT', of: 'SUR', arr: 'ARRIVÉE', musique: 'Musique', video: 'Vidéo', jeux: 'Jeux', actus: 'Actus', jeu: 'Jeu', clip: 'Clip', quiz: 'Quiz', play: 'Lecture', pause: 'Pause', climat: 'CLIMAT', now: 'EN LECTURE', atstop: 'À l’arrêt', noclip: 'Aucun clip installé', noradio: 'Radio non configurée', back: 'Retour', next2: 'Suivante', win: 'Bravo !', miss: 'Presque : c’est ', soon: 'bientôt', real: 'Réel', sim: 'Simulation', wait: 'En attente du GPS' },
    en: { next: 'NEXT STOP', req: 'STOP REQUESTED', ask: 'Request stop', asked: 'Stop requested · thanks', bat: 'BATTERY', stop: 'STOP', of: 'OF', arr: 'ARRIVAL', musique: 'Music', video: 'Video', jeux: 'Games', actus: 'News', jeu: 'Game', clip: 'Clip', quiz: 'Quiz', play: 'Play', pause: 'Pause', climat: 'CLIMATE', now: 'NOW PLAYING', atstop: 'At the stop', noclip: 'No clip installed', noradio: 'Radio not set up', back: 'Back', next2: 'Next', win: 'Well done!', miss: 'Almost: it is ', soon: 'soon', real: 'Real', sim: 'Simulation', wait: 'Waiting for GPS' }
  };
  function t(k) { return (T[cfg.lang] || T.fr)[k] || k; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- données : simulation déterministe ou réel ---------- */
  var D = { speed: 0, lat: null, lon: null, soc: null, src: '', x: {} };
  var R = { idx: 0, dist: null, eta: null, prog: 0, dwell: false, req: false, init: false, near: false, legD: null };
  var SEG_T = 90, DWELL = 12, VMAX = 44 / 3.6, SEG_L = VMAX * SEG_T * 2 / Math.PI;
  function line() { return C.lines.filter(function (l) { return l.id === cfg.ligne; })[0] || C.lines[0]; }
  function simStep(now) {
    var L = line(), n = L.stops.length, cyc = n * (SEG_T + DWELL), ph = (now / 1000) % cyc;
    var seg = Math.floor(ph / (SEG_T + DWELL)), tt = ph - seg * (SEG_T + DWELL), o = { idx: (seg + 1) % n };
    if (tt < SEG_T) {
      var u = tt / SEG_T;
      o.speed = VMAX * 3.6 * Math.sin(Math.PI * u) * (1 + 0.04 * Math.sin(now / 2300));
      o.dist = SEG_L * (1 + Math.cos(Math.PI * u)) / 2; o.eta = (1 - u) * SEG_T / 60; o.prog = u; o.dwell = false;
    } else { o.speed = 0; o.dist = 0; o.eta = 0; o.prog = 1; o.dwell = true; }
    o.soc = 78 - ((now / 1000) % 7200) / 7200 * 6;
    return o;
  }
  function hav(a, b, c, d) {
    var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
    var h = x * x + Math.cos(a * r) * Math.cos(c * r) * y * y;
    return 12742000 * Math.asin(Math.sqrt(h));
  }
  function realStep() {
    var L = line(), s = L.stops, n = s.length, o = { speed: D.speed, soc: D.soc, idx: R.idx, dist: null, eta: null, prog: 0, dwell: false };
    if (D.lat == null) return o;
    if (!R.init) {
      var best = 0, bd = 1e12;
      s.forEach(function (p, i) { var d = hav(D.lat, D.lon, p.lat, p.lon); if (d < bd) { bd = d; best = i; } });
      R.idx = bd < 60 ? (best + 1) % n : best; R.init = true; R.legD = null; R.near = false;
    }
    var p = s[R.idx], d = hav(D.lat, D.lon, p.lat, p.lon);
    if (d < 40) { o.dwell = true; if (!R.near) { R.near = true; arrived(); } }
    else if (R.near && d > 70) { R.near = false; R.idx = (R.idx + 1) % n; R.legD = null; }
    if (R.legD == null || d > R.legD) R.legD = d;
    o.idx = R.idx; o.dist = d; o.prog = R.legD ? Math.max(0, Math.min(1, 1 - d / R.legD)) : 0;
    o.eta = D.speed > 3 ? d / (D.speed / 3.6) / 60 : null;
    return o;
  }
  var cur = { idx: 0, speed: 0, dist: null, eta: null, prog: 0, dwell: false, soc: null };
  var still = 0, lastDwell = false;
  function arrived() { if (R.req) { R.req = false; sendEv({ type: 'stop_clear' }); updReq(); } }

  /* ---------- réseau local entre écrans ---------- */
  function sendEv(e) { try { if (NATIVE) AG.sendEvent(JSON.stringify(e)); else if (window.BroadcastChannel) { bc.postMessage(e); } } catch (x) {} }
  var bc = window.BroadcastChannel ? new BroadcastChannel('agj') : null;
  if (bc) bc.onmessage = function (m) { gotEv(m.data); };
  window.agjOnEvent = function (j) { try { gotEv(JSON.parse(j)); } catch (e) {} };
  function gotEv(e) {
    if (!e) return;
    if (e.type === 'stop_request') { R.req = true; chime(); updReq(); }
    if (e.type === 'stop_clear') { R.req = false; updReq(); }
  }
  var actx = null;
  function chime() {
    if (cfg.son !== 'oui') return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      [660, 880].forEach(function (f, i) {
        var o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 0.18;
        o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 0.45);
      });
    } catch (e) {}
  }

  /* ---------- mises à jour ---------- */
  var UPD = { state: 'idle', msg: '' }, PEND = { ui: false, apk: false };
  window.agjOnUpdate = function (j) {
    try { UPD = JSON.parse(j); } catch (e) { return; }
    if (UPD.state === 'ui_ready') PEND.ui = true;
    if (UPD.state === 'apk_ready') PEND.apk = true;
    if (UPD.state === 'config') { cfg = loadCfg(); applyCfg(); mount(); }
    if (setupOpen) renderSetup();
    var d = document.getElementById('upddot');
    if (d) d.hidden = !(PEND.ui || PEND.apk);
  };
  window.agjOnData = function (j) {
    try { var o = JSON.parse(j); D.speed = o.speed || 0; D.lat = o.lat == null ? null : o.lat; D.lon = o.lon == null ? null : o.lon; D.soc = o.soc == null ? null : o.soc; D.src = o.src || ''; D.x = o.x || {}; } catch (e) {}
  };
  function updText() {
    var v = '';
    try { if (NATIVE) { var i = JSON.parse(AG.version()); v = 'v' + i.versionName + ' · UI ' + i.ui; } else v = 'navigateur'; } catch (e) {}
    var m = { idle: 'À jour', checking: 'Vérification…', uptodate: 'À jour', ui_ready: 'Nouvel écran prêt (au prochain arrêt)', apk_ready: 'Nouvelle version prête (installation à l’arrêt)', downloading: 'Téléchargement…', error: 'Erreur : ' + (UPD.msg || '') };
    if (cfg.lang === 'en') m = { idle: 'Up to date', checking: 'Checking…', uptodate: 'Up to date', ui_ready: 'New screen ready (at next stop)', apk_ready: 'New version ready (installs when stopped)', downloading: 'Downloading…', error: 'Error: ' + (UPD.msg || '') };
    return (m[UPD.state] || '') + (v ? ' · ' + v : '');
  }

  /* ---------- application des réglages ---------- */
  function applyCfg() {
    var h = document.documentElement, hr = new Date().getHours();
    var th = cfg.thm === 'auto' ? (hr >= 6 && hr < 18 ? 'jour' : 'nuit') : cfg.thm;
    h.setAttribute('data-thm', th);
    h.style.setProperty('--ts', { normal: 0.88, grand: 1, max: 1.18 }[cfg.txt] || 1);
    var a = ACC[cfg.acc] || ACC.laiton;
    h.style.setProperty('--b', a.g);
    h.classList.toggle('calm', cfg.anim === 'non');
    h.lang = cfg.lang;
    try { if (NATIVE) AG.setBrightness(cfg.lum === 'basse' ? 0.35 : cfg.lum === 'haute' ? 1 : -1); } catch (e) {}
    var st = document.querySelectorAll('#gg stop');
    if (st.length === 3) for (var i = 0; i < 3; i++) st[i].setAttribute('stop-color', a.s[i]);
  }
  function startData() {
    if (!NATIVE) return;
    try { AG.stopData(); if (cfg.src === 'reel') AG.startData('real'); } catch (e) {}
  }

  /* ---------- vues ---------- */
  function bgH() { return '<div class="bg"></div><div class="dots"></div>'; }
  function gauge() {
    var a = ACC[cfg.acc] || ACC.laiton;
    return '<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + a.s[0] + '"/><stop offset=".5" stop-color="' + a.s[1] + '"/><stop offset="1" stop-color="' + a.s[2] + '"/></linearGradient></defs>' +
      '<circle cx="50" cy="50" r="47.5" fill="none" stroke="#aab0d2" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray=".5 2.9" style="transform-origin:50px 50px;animation:spin 120s linear infinite"/>' +
      '<circle cx="50" cy="50" r="40" fill="none" style="stroke:var(--track)" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="188.5 251.3" transform="rotate(135 50 50)"/>' +
      '<circle id="garc" cx="50" cy="50" r="40" fill="none" stroke="url(#gg)" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="0 251.3" style="transition:stroke-dasharray .5s ease" transform="rotate(135 50 50)"/></svg>';
  }
  var CHEV = '<span style="color:var(--gold);display:inline-flex"><span style="animation:chev 1.4s infinite">›</span><span style="animation:chev 1.4s .2s infinite">›</span><span style="animation:chev 1.4s .4s infinite">›</span></span>';
  function L2(fr, en) { return cfg.lang === 'en' ? en : fr; }
  function tile(k, fr, en, unit, f) {
    return '<div class="tl"><div class="lab">' + L2(fr, en) + '</div><div style="display:flex;align-items:baseline;gap:1cqmin;white-space:nowrap"><span class="sp fs" style="--f:' + (f || 8.6) + '" data-b="' + k + '">—</span><span class="fs mut" style="--f:3">' + unit + '</span></div></div>';
  }
  function flag(k, fr, en, cls) { return '<span class="fl ' + (cls || '') + '" data-flag="' + k + '">' + L2(fr, en) + '</span>'; }
  function viewAvant() {
    return bgH() + '<div class="rw top" style="bottom:11cqmin">' +
      '<div class="col in" style="flex:1;gap:2.4cqmin"><div class="card tg" style="flex:1">' +
      tile('volt', 'TENSION', 'VOLTAGE', 'V') + tile('amp', 'COURANT', 'CURRENT', 'A') +
      tile('mt', 'T° MOTEUR', 'MOTOR TEMP', '°C') + tile('rpm', 'RÉGIME', 'MOTOR SPEED', '×1000 rpm') +
      tile('cons', 'CONSO. MOY.', 'AV. CONS.', 'kWh/100') + tile('bt', 'T° BATTERIE', 'BATTERY TEMP', '°C') +
      '</div></div>' +
      '<div class="col in" style="flex:1.2;gap:1.6cqmin"><div style="flex:1;position:relative;min-height:0">' + gauge() +
      '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:6cqmin">' +
      '<div class="sp fs" style="--f:30;text-shadow:0 0 4cqmin var(--glow)" data-b="speed">0</div>' +
      '<div class="fs mut" style="--f:3.8;letter-spacing:.2em;margin-top:1cqmin" data-b="unit">KM/H</div></div>' +
      '<div class="gear" data-b="gear">—</div>' +
      '<div class="fs mut" style="position:absolute;left:0;right:0;bottom:0;text-align:center;--f:2.8" data-b="srcLabel"></div></div>' +
      '<div class="card pw"><span class="lab">' + L2('PUISSANCE', 'POWER') + '</span><div class="pbar"><i data-w="kw"></i></div><span class="sp fs" style="--f:6.4;white-space:nowrap"><span data-b="kw">—</span> <span class="fs mut" style="--f:3">kW</span></span></div></div>' +
      '<div class="col" style="flex:1;gap:2.4cqmin">' +
      '<div class="card in" style="flex:1.25;display:flex;flex-direction:column;justify-content:space-between">' +
      '<div style="position:absolute;inset:0;width:40%;background:linear-gradient(100deg,transparent,rgba(244,200,150,.2),transparent);animation:sweep 5s ease-in-out infinite"></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:2cqmin;position:relative"><span class="lab">' + t('next') + '</span><span class="badge" data-show="req" hidden>' + t('req') + '</span></div>' +
      '<div class="sp gt fs" style="--f:9.5;position:relative;overflow-wrap:anywhere" data-b="stop" data-fit="9.5,7.5,6.2"></div>' +
      '<div class="fs" style="--f:4.6;font-weight:700;display:flex;gap:1.4cqmin;align-items:center;position:relative"><span data-b="dist"></span>' + CHEV + '<span data-b="eta"></span></div></div>' +
      '<div class="card in" style="flex:.9;display:flex;flex-direction:column;justify-content:space-between">' +
      '<div class="lab" style="display:flex;justify-content:space-between"><span>' + t('bat') + '</span><span data-b="range" class="sp fs" style="--f:6;color:var(--ink)"></span></div>' +
      '<div style="display:flex;align-items:baseline;gap:1cqmin"><span class="sp fs" style="--f:11" data-b="bat">—</span><span class="fs mut" style="--f:4">%</span></div>' +
      '<div style="height:2.2cqmin;border-radius:2cqmin;background:var(--track);overflow:hidden"><div data-w="bat" style="height:100%;width:0;border-radius:2cqmin;background:var(--b);box-shadow:0 0 3cqmin var(--glow);transition:width 1s"></div></div></div>' +
      '</div></div>' +
      '<div class="dock">' + flag('eco', 'ECO', 'ECO', 'g') + flag('ebd', 'EBD', 'EBD', 'g') + flag('brake', 'FREIN', 'BRAKE', 'r') + flag('belt', 'CEINTURE', 'BELT', 'r') + flag('door', 'PORTES', 'DOORS', 'r') + flag('light', 'FEUX', 'LIGHTS', 'g') +
      '<span style="flex:1"></span><span class="lab">' + L2('TRAJET', 'TRIP') + '</span><span class="sp fs" style="--f:6.4;white-space:nowrap"><span data-b="trip">0.0</span> <span class="fs mut" style="--f:3">km</span></span></div>' +
      '<div class="status"><div><i class="dot" data-dot></i><span data-b="srcShort"></span></div><div class="hp mut" data-b="time"></div>' +
      '<div style="display:flex;align-items:center;gap:3cqmin"><span id="upddot" class="dot warn" hidden title="maj"></span><div class="limit" data-b="limit">50</div></div></div>';
  }
  var TABS = { rang2: ['musique', 'video', 'jeux', 'actus'], passager: ['musique', 'video', 'jeux', 'actus'], fond: ['jeu', 'clip', 'quiz'] };
  var ui = { tab: { rang2: 'musique', passager: 'musique', fond: 'jeu' }, game: null, stab: 'ecran', adv: false, playing: false };
  if (!NATIVE && Q.get('tab')) ui.tab[cfg.fn] = Q.get('tab');
  function tabsH(role) {
    return '<div class="tabs">' + TABS[role].map(function (k) {
      return '<button class="chip' + (ui.tab[role] === k ? ' on' : '') + '" data-act="tab" data-v="' + k + '">' + t(k) + '</button>';
    }).join('') + '</div>';
  }
  function progH() {
    return '<div style="position:relative;height:9cqmin;margin:0 2cqmin"><div style="position:absolute;left:0;right:0;top:50%;height:1.8cqmin;margin-top:-.9cqmin;border-radius:2cqmin;background:var(--track);overflow:hidden">' +
      '<div data-w="prog" style="height:100%;width:0;background:var(--b);border-radius:2cqmin;position:relative;overflow:hidden;transition:width 1s"><div style="position:absolute;inset:0;width:30%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.8),transparent);animation:sweep 2.4s linear infinite"></div></div></div>' +
      '<div data-pos="prog" style="position:absolute;left:0;top:50%;width:4.4cqmin;height:4.4cqmin;margin:-2.2cqmin 0 0 -2.2cqmin;transition:left 1s"><div style="position:absolute;inset:0;border-radius:50%;background:#fff1cf;box-shadow:0 0 3cqmin #f8dcae"></div><div style="position:absolute;inset:0;border-radius:50%;background:#f8dcae;animation:ping 2s infinite"></div></div></div>';
  }
  function reqBtn() { return '<button class="stopbtn" data-act="req" data-reqbtn>' + t('ask') + '</button>'; }
  function viewRear(role) {
    var chips = '<div style="display:flex;gap:2.4cqmin"><div class="card" style="flex:1;display:flex;align-items:center;justify-content:space-between;padding:2.2cqmin 3cqmin;min-height:11cqmin"><span class="lab">' + t('climat') + '</span><span class="sp fs" style="--f:7" data-b="temp">24°</span></div>' +
      '<div style="flex:1;display:flex">' + (role === 'passager' ? '<div class="card" style="flex:1;display:flex;align-items:center;justify-content:space-between;padding:2.2cqmin 3cqmin"><span class="lab">' + (cfg.lang === 'en' ? 'SPEED' : 'VITESSE') + '</span><span class="sp fs" style="--f:7"><span data-b="speed">0</span></span></div>' : reqBtn().replace('class="stopbtn"', 'class="stopbtn" style="flex:1;font-size:calc(3.8cqmin*var(--ts));padding:1cqmin 2cqmin"')) + '</div></div>';
    return bgH() + '<div class="rw">' +
      '<div class="col in" style="flex:.9;justify-content:space-between;padding:1.5cqmin 1cqmin;gap:2cqmin">' +
      '<div class="lab"><span>' + t('stop') + ' </span><span data-b="stopN"></span> · ' + t('arr') + ' <span data-b="arr"></span><span class="badge" data-show="req" hidden style="margin-left:2cqmin">' + t('req') + '</span></div>' +
      '<div class="sp gt fs" style="--f:12;overflow-wrap:anywhere" data-b="stop" data-fit="12,9,7"></div>' + progH() + '</div>' +
      '<div class="col" style="flex:1.5;gap:2.2cqmin">' + tabsH(role) + '<div class="panel" id="ent"></div>' + chips + '</div></div>';
  }
  function viewFond() {
    return bgH() + '<div class="ripple"><i></i><i></i></div><div class="rw" style="padding:4cqmin;gap:3.4cqmin">' +
      '<div class="col" style="flex:1;justify-content:space-between;gap:2cqmin;position:relative">' +
      '<div class="lab" style="letter-spacing:.16em">' + t('next') + ' · <span data-b="eta" style="color:var(--gold);animation:tick 2s infinite"></span> <span class="badge" data-show="req" hidden style="margin-left:2cqmin">' + t('req') + '</span></div>' +
      '<div class="sp gt fs" style="--f:12;overflow-wrap:anywhere;filter:drop-shadow(0 0 3cqmin var(--glow))" data-b="stop" data-fit="12,9,7"></div>' + reqBtn() + '</div>' +
      '<div class="col" style="flex:1.4;gap:2.2cqmin">' + tabsH('fond') + '<div class="panel" id="ent"></div></div></div>';
  }

  /* ---------- onglets : musique, vidéo, jeux, actus, quiz ---------- */
  var cleanup = null, audio = null, vidIdx = 0;
  function eqH() { var s = '<div class="eq">'; for (var i = 0; i < 11; i++) s += '<i style="animation-duration:' + (0.7 + (i * 37 % 7) / 10).toFixed(2) + 's;animation-delay:-' + ((i * 53 % 9) / 10).toFixed(1) + 's"></i>'; return s + '</div>'; }
  function tabHtml(role) {
    var k = ui.tab[role];
    if (k === 'musique') {
      var r = C.radio || {};
      return '<div class="' + (ui.playing ? '' : 'paused') + '" style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:.8cqmin">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start"><div class="fs mut" style="--f:3.2">' + t('now') + '<br><b class="fs" style="--f:4.4;color:var(--ink)">' + esc(r.name || 'Radio') + '</b><br><span class="fs" style="--f:3">' + esc(r.sub || '') + '</span></div>' + eqH() + '</div>' +
        '<div style="display:flex;align-items:center;gap:3cqmin"><button class="btn" data-act="play" id="playbtn">' + (ui.playing ? t('pause') : t('play')) + '</button>' + (r.url ? '' : '<span class="fs mut" style="--f:3">' + t('noradio') + '</span>') + '</div></div>';
    }
    if (k === 'video' || k === 'clip') {
      var v = (C.videos || [])[vidIdx % Math.max(1, (C.videos || []).length)];
      if (v) return '<div class="vid"><video src="' + esc(v.src) + '" controls playsinline preload="metadata"></video><div class="t">' + esc(v.title || '') + '<br><span style="font-weight:500;opacity:.85">' + esc(v.sub || '') + '</span></div></div>' + (C.videos.length > 1 ? '<button class="chip" data-act="nextvid" style="flex:none">' + t('next2') + '</button>' : '');
      return '<div class="vid"><div class="sun"></div><div class="sw"></div><div class="pb"><i></i></div><div class="t">' + t('noclip') + '</div></div>';
    }
    if (k === 'actus') {
      var items = (C.news || []).concat(C.news || []).map(function (n) { return '<div class="hl"><b>' + esc(n.tag) + ' · ' + esc(n.when) + '</b><span>' + esc(n.txt) + '</span></div>'; }).join('');
      return '<div class="news">' + items + '</div>';
    }
    if (k === 'quiz') return quizH();
    if (k === 'jeu') return '<canvas id="cv"></canvas>';
    if (k === 'jeux') {
      if (ui.game === 'etoiles') return back() + '<div style="flex:1;min-height:0"><canvas id="cv"></canvas></div>';
      if (ui.game === 'memoire') return back() + memH();
      if (ui.game === 'quiz') return back() + quizH();
      return '<div class="games"><button class="gt2" data-act="game" data-v="etoiles"><div class="ic">★</div>' + L2('Étoiles', 'Stars') + '</button><button class="gt2" data-act="game" data-v="memoire"><div class="ic">◆◇</div>' + L2('Mémoire', 'Memory') + '</button>' +
        '<button class="gt2" data-act="game" data-v="quiz"><div class="ic">?</div>Quiz</button><button class="gt2" style="opacity:.45" disabled><div class="ic" style="font-size:5cqmin">••••••<br>••••••</div>Awalé · ' + t('soon') + '</button></div>';
    }
    return '';
  }
  function back() { return '<button class="chip" data-act="game" data-v="" style="flex:none;min-height:36px">‹ ' + t('back') + '</button>'; }
  var qi = 0, qdone = -1;
  function quizH() {
    var Z = C.quiz || []; if (!Z.length) return '';
    var z = Z[qi % Z.length];
    var a = z.a.map(function (x, i) {
      var c = qdone < 0 ? '' : (i === z.ok ? ' ok' : (i === qdone ? ' ko' : ''));
      return '<button class="' + c + '" data-act="ans" data-v="' + i + '">' + esc(x) + '</button>';
    }).join('');
    var msg = qdone < 0 ? '' : (qdone === z.ok ? t('win') : t('miss') + esc(z.a[z.ok]));
    return '<div class="lab fs" style="--f:2.6">QUIZ · ' + ((qi % Z.length) + 1) + '/' + Z.length + '</div><div class="q" style="flex:1;display:flex;align-items:center">' + esc(z.q) + '</div><div class="qa">' + a + '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;min-height:5cqmin"><span class="fs" style="--f:3.2;color:var(--gold)">' + msg + '</span>' + (qdone >= 0 ? '<button class="chip" data-act="qnext" style="flex:none;min-height:36px">' + t('next2') + '</button>' : '') + '</div>';
  }
  var mem = null;
  function memH() {
    if (!mem) { var s = ['A', 'G', 'O', 'J', 'Y', 'E'].concat(['A', 'G', 'O', 'J', 'Y', 'E']); for (var i = s.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = s[i]; s[i] = s[j]; s[j] = x; } mem = { s: s, up: [], ok: {} }; }
    var won = Object.keys(mem.ok).length === mem.s.length;
    return '<div class="mem">' + mem.s.map(function (c, i) { return '<button class="mc' + (mem.ok[i] ? ' ok' : mem.up.indexOf(i) >= 0 ? ' up' : '') + '" data-act="card" data-v="' + i + '">' + c + '</button>'; }).join('') + '</div>' +
      (won ? '<div style="display:flex;justify-content:space-between;align-items:center"><span class="fs" style="--f:3.6;color:var(--gold)">' + t('win') + '</span><button class="chip" data-act="memagain" style="flex:none;min-height:36px">' + L2('Rejouer', 'Play again') + '</button></div>' : '');
  }
  function starGame(cv) {
    var ctx = cv.getContext('2d'), W, H, px, stars = [], score = 0, alive = true, last = 0;
    function size() { var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; W = cv.width = Math.max(60, Math.floor(r.width * d)); H = cv.height = Math.max(60, Math.floor(r.height * d)); px = W / 2; }
    size();
    function mv(e) { var r = cv.getBoundingClientRect(); px = (e.clientX - r.left) / r.width * W; }
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerdown', mv);
    function frame(ts) {
      if (!alive) return;
      var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
      ctx.clearRect(0, 0, W, H);
      if (Math.random() < dt * (1.4 + score / 40)) stars.push({ x: W * 0.05 + Math.random() * W * 0.9, y: -10, v: H * (0.28 + Math.random() * 0.15) });
      var pw = W * 0.22, py = H * 0.9;
      ctx.fillStyle = '#dca56f'; ctx.shadowColor = 'rgba(244,200,150,.8)'; ctx.shadowBlur = H * 0.04;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - pw / 2, py, pw, H * 0.035, H * 0.02) : ctx.rect(px - pw / 2, py, pw, H * 0.035); ctx.fill();
      for (var i = stars.length - 1; i >= 0; i--) {
        var s = stars[i]; s.y += s.v * dt;
        ctx.fillStyle = i % 2 ? '#fff1cf' : '#dca56f'; ctx.beginPath(); ctx.arc(s.x, s.y, H * 0.03, 0, 6.3); ctx.fill();
        if (s.y > py - H * 0.02 && s.y < py + H * 0.04 && Math.abs(s.x - px) < pw / 2 + H * 0.02) { score++; stars.splice(i, 1); } else if (s.y > H + 20) stars.splice(i, 1);
      }
      ctx.shadowBlur = 0; ctx.fillStyle = '#aab0d2'; ctx.font = (H * 0.07) + 'px Hanken Grotesk, sans-serif'; ctx.fillText(L2('ATTRAPE LES ÉTOILES', 'CATCH THE STARS'), W * 0.03, H * 0.09);
      ctx.fillStyle = '#fff1cf'; ctx.font = (H * 0.16) + 'px Instrument Serif, Georgia, serif'; ctx.textAlign = 'right'; ctx.fillText(String(score), W * 0.97, H * 0.17); ctx.textAlign = 'left';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    cleanup = function () { alive = false; };
  }
  function renderEnt() {
    var role = cfg.fn, e = document.getElementById('ent'); if (!e) return;
    if (cleanup) { cleanup(); cleanup = null; }
    var k = ui.tab[role];
    if (k !== 'musique' && audio && ui.playing) { /* la musique continue en arrière-plan */ }
    e.innerHTML = tabHtml(role);
    var cv = document.getElementById('cv'); if (cv) starGame(cv);
    var tb = document.querySelector('.tabs'); if (tb) tb.outerHTML = tabsH(role);
  }

  /* ---------- montage et mise à jour de l'affichage ---------- */
  function mount() {
    var app = document.getElementById('app'), f = cfg.fn;
    var html = f === 'avant' ? viewAvant() : f === 'fond' ? viewFond() : viewRear(f === 'passager' ? 'passager' : 'rang2');
    app.innerHTML = '<div class="scr">' + html + '</div>';
    if (f !== 'avant') renderEnt();
    updReq(); tick();
  }
  function setB(k, v) {
    var els = document.querySelectorAll('[data-b="' + k + '"]');
    for (var i = 0; i < els.length; i++) {
      if (els[i].textContent !== String(v)) els[i].textContent = v;
      var fit = els[i].getAttribute('data-fit');
      if (fit && k === 'stop') { var a = fit.split(','), L = String(v).length; els[i].style.setProperty('--f', L > 16 ? a[2] : L > 11 ? a[1] : a[0]); }
    }
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* Mesures du groupe motopropulseur : simulées en mode simulation, lues sur le véhicule sinon (« — » si absentes). */
  var prevV = 0, prevT = 0, trip = 0, simAmp = 0;
  function fx(v, d) { return v == null || isNaN(v) ? '—' : Number(v).toFixed(d); }
  function telemetry(now, kmh) {
    var x, dt = prevT ? Math.min(2, (now - prevT) / 1000) : 0;
    if (dt > 0) trip += kmh * dt / 3600;
    if (cfg.src === 'simu') {
      var acc = dt > 0 ? (kmh - prevV) / 3.6 / dt : 0;
      simAmp += ((kmh < 0.5 ? 1.4 : 6 + kmh * 0.95 + 45 * acc) - simAmp) * Math.min(1, dt * 2);
      var volt = 118.4 - simAmp * 0.06 - (78 - (cur.soc || 78)) * 0.3, hr = new Date().getHours();
      x = { volt: volt, amp: simAmp, mt: 33 + kmh * 0.28, rpm: kmh * 38, cons: 13.5 + kmh * 0.07, bt: 28.5 + kmh * 0.05,
        gear: kmh > 0.5 ? 'D' : 'N', kw: volt * simAmp / 1000, f: { eco: 1, ebd: kmh > 0.5 && acc < -0.25, door: !!cur.dwell, light: hr >= 18 || hr < 6 } };
    } else {
      x = D.x || {};
      if (x.kw == null && x.volt != null && x.amp != null) x = Object.assign({}, x, { kw: x.volt * x.amp / 1000 });
    }
    prevV = kmh; prevT = now;
    setB('volt', fx(x.volt, 0)); setB('amp', fx(x.amp, 1)); setB('mt', fx(x.mt, 0));
    setB('rpm', x.rpm == null ? '—' : (x.rpm / 1000).toFixed(1)); setB('cons', fx(x.cons, 1)); setB('bt', fx(x.bt, 0));
    setB('gear', x.gear || '—'); setB('kw', fx(x.kw, 0)); setB('trip', trip.toFixed(1));
    var kb = document.querySelector('[data-w="kw"]');
    if (kb) {
      var p = Math.max(-1, Math.min(1, (x.kw || 0) / 60)) * 50;
      kb.style.left = (p < 0 ? 50 + p : 50) + '%'; kb.style.width = Math.abs(p) + '%'; kb.className = p < 0 ? 'rg' : '';
    }
    var fl = x.f || {}, fe = document.querySelectorAll('[data-flag]');
    for (var i = 0; i < fe.length; i++) fe[i].classList.toggle('on', !!fl[fe[i].getAttribute('data-flag')]);
  }
  function tick() {
    var now = Date.now(), L = line(); if (!L) return;
    cur = cfg.src === 'simu' ? simStep(now) : realStep();
    if (cfg.src !== 'simu') { cur.speed = D.speed; cur.soc = D.soc; }
    if (cur.dwell && !lastDwell && cfg.src === 'simu') arrived();
    lastDwell = cur.dwell;
    var sp = cur.speed || 0, kmh = Math.max(0, sp), n = L.stops.length, d = new Date();
    var arr = cur.eta != null ? new Date(now + cur.eta * 60000) : null;
    var dist = cur.dist == null ? '—' : cur.dwell ? t('atstop') : (cur.dist < 1000 ? (Math.max(10, Math.round(cur.dist / 10) * 10)) + ' m' : (cur.dist / 1000).toFixed(1) + ' km');
    setB('speed', Math.round(cfg.unit === 'mph' ? kmh * 0.621371 : kmh));
    setB('unit', cfg.unit === 'mph' ? 'MI/H' : 'KM/H');
    setB('stop', (L.stops[cur.idx] || L.stops[0]).n);
    setB('stopN', (cur.idx + 1) + ' ' + t('of') + ' ' + n);
    setB('dist', dist);
    setB('eta', cur.dwell ? '' : cur.eta != null ? Math.max(1, Math.ceil(cur.eta)) + ' min' : '—');
    setB('arr', arr ? pad(arr.getHours()) + ':' + pad(arr.getMinutes()) : '--:--');
    setB('time', pad(d.getHours()) + ':' + pad(d.getMinutes()));
    setB('bat', cur.soc != null ? Math.round(cur.soc) : '—');
    setB('range', cur.soc != null ? Math.round(cur.soc * 1.82) + ' km' : '');
    telemetry(now, kmh);
    setB('limit', C.limit || 50);
    setB('temp', '24°');
    var sl = cfg.src === 'simu' ? t('sim') : (D.lat == null ? t('wait') : t('real') + (D.src ? ' · ' + D.src : ''));
    setB('srcLabel', cfg.src === 'simu' ? 'SIMULATION' : D.lat == null ? t('wait') : 'D · ' + (D.src || 'GPS'));
    setB('srcShort', sl);
    var dots = document.querySelectorAll('[data-dot]'); for (var i = 0; i < dots.length; i++) dots[i].className = 'dot' + (cfg.src !== 'simu' && D.lat == null ? ' warn' : '');
    var g = document.getElementById('garc'); if (g) g.style.strokeDasharray = (188.5 * Math.min(kmh / 100, 1)).toFixed(1) + ' 251.3';
    var bw = document.querySelector('[data-w="bat"]'); if (bw) bw.style.width = (cur.soc || 0) + '%';
    var pw = document.querySelector('[data-w="prog"]'); if (pw) pw.style.width = Math.round((cur.prog || 0) * 100) + '%';
    var pp = document.querySelector('[data-pos="prog"]'); if (pp) pp.style.left = Math.round((cur.prog || 0) * 100) + '%';
    still = kmh < 2 ? still + 250 : 0;
    if (NATIVE) {
      if (PEND.ui && still > (parseInt(cfg.uiStill, 10) || 10000)) { PEND.ui = false; AG.applyUi(); }
      else if (PEND.apk && still > (parseInt(cfg.apkStill, 10) || 30000)) { PEND.apk = false; AG.installApk(); }
    }
  }
  function updReq() {
    var el = document.querySelectorAll('[data-show="req"]'); for (var i = 0; i < el.length; i++) el[i].hidden = !R.req;
    var b = document.querySelectorAll('[data-reqbtn]');
    for (var j = 0; j < b.length; j++) { b[j].textContent = R.req ? t('asked') : t('ask'); b[j].classList.toggle('sent', R.req); }
  }

  /* ---------- clics ---------- */
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var a = el.getAttribute('data-act'), v = el.getAttribute('data-v'), role = cfg.fn;
    if (a === 'tab') { ui.tab[role] = v; ui.game = null; renderEnt(); }
    else if (a === 'req') { if (!R.req) { R.req = true; sendEv({ type: 'stop_request', stop: cur.idx }); chime(); updReq(); } }
    else if (a === 'play') { togglePlay(); }
    else if (a === 'game') { ui.game = v || null; mem = null; qdone = -1; renderEnt(); }
    else if (a === 'memagain') { mem = null; renderEnt(); }
    else if (a === 'ans') { if (qdone >= 0) return; qdone = parseInt(v, 10); renderEnt(); }
    else if (a === 'qnext') { qi++; qdone = -1; renderEnt(); }
    else if (a === 'nextvid') { vidIdx++; renderEnt(); }
    else if (a === 'card') {
      var i = parseInt(v, 10); if (!mem || mem.ok[i] || mem.up.indexOf(i) >= 0 || mem.up.length >= 2) return;
      mem.up.push(i);
      if (mem.up.length === 2) { var x = mem.up[0], y = mem.up[1]; if (mem.s[x] === mem.s[y]) { mem.ok[x] = mem.ok[y] = true; mem.up = []; } else setTimeout(function () { mem.up = []; renderEnt(); }, 800); }
      renderEnt();
    }
    else if (a === 'start') { cfg.setupDone = true; saveCfg(); closeSetup(); applyCfg(); startData(); mount(); }
    else if (a === 'stab') { ui.stab = v; renderSetup(); }
    else if (a === 'set') { var p = v.split(':'); if (LOCKED.indexOf(p[0]) >= 0) { toast(L2('Réglage imposé par le créateur', 'Setting locked by the operator')); return; } cfg[p[0]] = p[1]; saveCfg(); applyCfg(); if (p[0] === 'src') startData(); if (p[0] === 'ligne') { R.init = false; R.idx = 0; } renderSetup(); }
    else if (a === 'adv') { ui.adv = !ui.adv; renderSetup(); }
    else if (a === 'upd') { UPD = { state: 'checking' }; if (NATIVE) AG.checkUpdate(); else setTimeout(function () { window.agjOnUpdate(JSON.stringify({ state: 'uptodate' })); }, 700); renderSetup(); }
    else if (a === 'bt') { cfg.obd = v; saveCfg(); renderSetup(); }
    else if (a === 'unlock') { if (NATIVE) AG.unlock(); }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target; if (!el.getAttribute || !el.getAttribute('data-in')) return;
    var k = el.getAttribute('data-in'); if (LOCKED.indexOf(k) >= 0) return;
    cfg[k] = el.value.trim(); saveCfg();
  });
  function togglePlay() {
    var r = C.radio || {}; ui.playing = !ui.playing;
    try {
      if (r.url) { if (!audio) { audio = new Audio(); audio.src = r.url; } if (ui.playing) audio.play(); else audio.pause(); }
    } catch (e) {}
    renderEnt();
  }
  function toast(s) { var d = document.createElement('div'); d.className = 'toast'; d.textContent = s; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2200); }

  /* ---------- écran de réglage ---------- */
  var setupOpen = false;
  function chips(k, list, cols) {
    var lock = LOCKED.indexOf(k) >= 0;
    return '<div class="opts" style="grid-template-columns:repeat(' + (cols || list.length) + ',1fr)' + (lock ? ';opacity:.5' : '') + '">' + list.map(function (o) {
      var lab = cfg.lang === 'en' && o[2] ? o[2] : o[1];
      return '<button class="chip' + (cfg[k] === o[0] ? ' on' : '') + '" data-act="set" data-v="' + k + ':' + o[0] + '">' + esc(lab) + '</button>';
    }).join('') + '</div>';
  }
  function row(lab, inner) { return '<div class="row"><div class="lab">' + lab + '</div>' + inner + '</div>'; }
  function renderSetup() {
    var o = document.getElementById('overlay'); if (!setupOpen) { o.innerHTML = ''; return; }
    var en = cfg.lang === 'en', keepScroll = (document.getElementById('sright') || {}).scrollTop || 0;
    var tabs = [['ecran', en ? 'Screen' : 'Écran'], ['aff', en ? 'Display' : 'Affichage'], ['don', en ? 'Data' : 'Données']];
    var body = '';
    var lines = C.lines.map(function (l) { return [l.id, l.id]; });
    if (ui.stab === 'ecran') {
      body = row(en ? 'Screen role' : 'Fonction de l’écran', chips('fn', [['avant', 'Conducteur', 'Driver'], ['passager', 'Passager', 'Passenger'], ['rang2', 'Rang 2', 'Row 2'], ['fond', 'Fond', 'Back']], 2)) +
        row(en ? 'Line' : 'Ligne', chips('ligne', lines)) + row(en ? 'Language' : 'Langue', chips('lang', [['fr', 'FR'], ['en', 'EN']]));
    } else if (ui.stab === 'aff') {
      body = row(en ? 'Text size' : 'Taille du texte', chips('txt', [['normal', 'Normal', 'Normal'], ['grand', 'Grand', 'Large'], ['max', 'Max', 'Max']])) +
        row(en ? 'Theme' : 'Thème', chips('thm', [['nuit', 'Nuit', 'Night'], ['jour', 'Jour', 'Day'], ['auto', 'Auto', 'Auto']])) +
        row(en ? 'Brightness' : 'Luminosité', chips('lum', [['auto', 'Auto', 'Auto'], ['basse', 'Basse', 'Low'], ['haute', 'Haute', 'High']])) +
        row(en ? 'Colour' : 'Couleur', '<div class="opts" style="grid-template-columns:repeat(4,1fr)">' + Object.keys(ACC).map(function (k) { return '<button class="sw' + (cfg.acc === k ? ' on' : '') + '" style="background:' + ACC[k].g + '" data-act="set" data-v="acc:' + k + '"></button>'; }).join('') + '</div>');
    } else {
      body = row(en ? 'Data source' : 'Source des données', chips('src', [['reel', 'Réel', 'Real'], ['simu', 'Simulé', 'Simulated']])) +
        row(en ? 'Units' : 'Unités', chips('unit', [['kmh', 'km/h'], ['mph', 'mi/h']])) +
        row(en ? 'Sound alerts' : 'Alertes sonores', chips('son', [['oui', 'Oui', 'Yes'], ['non', 'Non', 'No']])) +
        row(en ? 'Animations' : 'Animations', chips('anim', [['oui', 'Oui', 'Yes'], ['non', 'Réduites', 'Reduced']])) +
        row(en ? 'Updates' : 'Mises à jour', '<button class="chip' + (UPD.state === 'uptodate' ? '' : ' on') + '" data-act="upd" style="width:100%">' + (en ? 'Check' : 'Vérifier') + '</button><div class="fs mut" style="--f:3.2">' + esc(updText()) + '</div>') +
        '<button class="chip" data-act="adv" style="flex:none">' + (ui.adv ? '▾ ' : '▸ ') + (en ? 'Advanced' : 'Avancé') + '</button>' + (ui.adv ? advH() : '');
    }
    var sum = ({ avant: 'Conducteur', passager: 'Passager', rang2: 'Rang 2', fond: 'Fond' }[cfg.fn]) + ' · ' + (en ? 'Line ' : 'Ligne ') + cfg.ligne + ' · ' + (cfg.src === 'reel' ? (en ? 'Real' : 'Réel') : (en ? 'Simulated' : 'Simulé'));
    o.innerHTML = '<div class="setup"><div class="bg"></div><div class="dots"></div><div class="rw">' +
      '<div class="col in" style="flex:1;justify-content:space-between;gap:2cqmin"><div><div class="lab fs" style="--f:3.6;letter-spacing:0;font-weight:600">' + (cfg.setupDone ? (en ? 'Settings' : 'Réglages') : (en ? 'First launch' : 'Premier lancement')) + ' · ' + esc(cfg.vehicle) + '</div>' +
      '<div class="sp gt fs" style="--f:11;margin-top:1cqmin">' + (en ? 'Set up this screen' : 'Régler cet écran') + '</div><div class="hp mut fs" style="--f:4;margin-top:2.4cqmin">' + sum + '</div></div>' +
      '<button class="btn" data-act="start" style="width:100%;min-height:56px;font-size:calc(5cqmin*var(--ts))">' + (en ? 'Start' : 'Démarrer') + '</button></div>' +
      '<div class="col" id="sright" style="flex:1.5;gap:2.6cqmin;overflow-y:auto;scrollbar-width:none"><div class="tabs">' + tabs.map(function (x) { return '<button class="chip' + (ui.stab === x[0] ? ' on' : '') + '" data-act="stab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + body + '</div></div></div>';
    var r = document.getElementById('sright'); if (r) r.scrollTop = keepScroll;
  }
  function advH() {
    var bt = '';
    try { if (NATIVE) { var l = JSON.parse(AG.listBt()); bt = l.map(function (d) { return '<button class="chip' + (cfg.obd === d.address ? ' on' : '') + '" data-act="bt" data-v="' + esc(d.address) + '">' + esc(d.name) + '</button>'; }).join(''); } } catch (e) {}
    function inp(k, lab, type, ph) { return row(lab, '<input type="' + (type || 'text') + '" data-in="' + k + '" value="' + esc(cfg[k] || '') + '" placeholder="' + (ph || '') + '"' + (LOCKED.indexOf(k) >= 0 ? ' disabled' : '') + '>'); }
    return inp('updateUrl', 'URL des mises à jour', 'url', 'https://…/manifest.json') + inp('vehicle', 'Véhicule', 'text', 'AGJ-001') + inp('fleetKey', 'Clé de flotte (écrans liés)', 'text', 'agj') + inp('pin', 'Code PIN (réglages)', 'number', '4 chiffres') +
      row('Boîtier OBD (Bluetooth)', bt ? '<div class="opts" style="grid-template-columns:1fr 1fr">' + bt + '</div>' : '<div class="fs mut" style="--f:3.2">Aucun boîtier appairé. Appairer l’OBD dans les réglages Bluetooth de la tablette.</div>') +
      (NATIVE ? '<button class="chip" data-act="unlock" style="flex:none">Quitter le mode kiosque</button>' : '');
  }
  function askPin(ok) {
    var o = document.getElementById('overlay');
    var en = cfg.lang === 'en';
    o.innerHTML = '<div class="pin"><div><div class="sp gt fs" style="--f:9">' + (en ? 'PIN code' : 'Code PIN') + '</div><input id="pinin" type="password" inputmode="numeric" maxlength="8" autofocus>' +
      '<div style="display:flex;gap:3cqmin;width:100%"><button class="chip" id="pinno" style="flex:1">' + (en ? 'Cancel' : 'Annuler') + '</button><button class="btn" id="pinok" style="flex:1">OK</button></div></div></div>';
    var inp = document.getElementById('pinin');
    function check() { if (inp.value === cfg.pin) { o.innerHTML = ''; ok(); } else { inp.value = ''; toast(en ? 'Wrong code' : 'Code incorrect'); } }
    document.getElementById('pinok').onclick = check;
    document.getElementById('pinno').onclick = function () { o.innerHTML = ''; };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
    try { inp.focus(); } catch (e) {}
  }
  function openSetup() { if (setupOpen) return; var go = function () { setupOpen = true; renderSetup(); }; if (cfg.pin && cfg.setupDone) askPin(go); else go(); }
  function closeSetup() { setupOpen = false; document.getElementById('overlay').innerHTML = ''; }
  (function () {
    var c = document.getElementById('corner'), tm = null;
    c.addEventListener('pointerdown', function () { tm = setTimeout(openSetup, 1200); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { c.addEventListener(e, function () { clearTimeout(tm); }); });
  })();

  /* ---------- démarrage ---------- */
  applyCfg();
  mount();
  startData();
  setInterval(tick, 250);
  /* thème « auto » : rebasculer jour/nuit sans redémarrer l'écran */
  setInterval(function () { if (cfg.thm === 'auto') applyCfg(); }, 60000);
  if (!cfg.setupDone) { setupOpen = true; renderSetup(); }
  if (NATIVE) try { AG.ready(); } catch (e) {}
})();
