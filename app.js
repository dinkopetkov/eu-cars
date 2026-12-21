'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = { format: v => new Intl.NumberFormat(LANG).format(v) };
const fl = v => t(v); // име на гориво
// Търсене без значение от диакритика, главни букви, интервали, тирета и точки: „skoda“ → „Škoda“, „crv“ → „CR-V“.
// Връща сгънатия текст и за всеки негов знак позицията в оригинала (за осветяване на съвпадението).
const SPECIAL = { 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'ı': 'i', 'ħ': 'h' };
const foldMap = s => {
  let f = ''; const idx = [];
  [...String(s ?? '')].forEach((ch, i) => {
    const lc = ch.toLowerCase();
    const r = SPECIAL[lc] ?? lc.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\-.'’_/]/g, '');
    for (const c of r) { f += c; idx.push(i); }
  });
  return { f, idx };
};
const fold = s => foldMap(s).f;
const fmatch = (label, q) => { // → [начало, край] в оригинала или null
  if (!q) return null;
  const chars = [...label], { f, idx } = foldMap(label), k = f.indexOf(q);
  if (k < 0) return null;
  const a = idx[k], b = idx[k + q.length - 1] + 1;
  return [chars.slice(0, a).join('').length, chars.slice(0, b).join('').length];
};
// Горива и задвижвания. ok: с кои други може да се съчетае в една кола.
const FUELS = [
  { v: 'petrol', ok: ['lpg', 'cng', 'hybrid', 'phev'], i: '<path d="M5 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M4 20h12M7 8h6M15 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/>' },
  { v: 'diesel', ok: ['hybrid_d'], i: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M10 13v4h1.5a2 2 0 0 0 0-4z"/>' },
  { v: 'lpg', ok: ['petrol'], i: '<rect x="6" y="6" width="12" height="15" rx="5"/><path d="M10 6V3h4v3"/>' },
  { v: 'cng', ok: ['petrol'], i: '<rect x="4" y="8" width="16" height="10" rx="5"/><path d="M8 8V5h8v3"/>' },
  { v: 'hybrid', ok: ['petrol', 'phev'], i: '<path d="M7 20c-2-6 1-12 13-15-1 10-6 14-13 15z"/><path d="M4 21c4-5 7-8 11-11"/>' },
  { v: 'phev', ok: ['petrol', 'hybrid'], i: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>' },
  { v: 'hybrid_d', ok: ['diesel'], i: '<path d="M7 20c-2-6 1-12 13-15-1 10-6 14-13 15z"/><path d="M10 12v4h1.2a2 2 0 0 0 0-4z"/>' },
  { v: 'electric', ok: [], i: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>' },
  { v: 'hydrogen', ok: [], i: '<circle cx="12" cy="12" r="8"/><path d="M9 8v8M15 8v8M9 12h6"/>' }
];
const fitTogether = (a, b) => a === b || FUELS.find(f => f.v === a).ok.includes(b) || FUELS.find(f => f.v === b).ok.includes(a);
const SPECIFIC = ['lpg', 'cng', 'hybrid', 'hybrid_d', 'phev', 'electric', 'hydrogen'];
// Към сайтовете отива най-точното задвижване: „Бензин + Газ“ = коли с газова уредба
const siteFuels = f => { const sp = f.filter(x => SPECIFIC.includes(x)); return sp.length ? sp : f; };
function why(a, b) {
  const p = [a, b];
  if (p.includes('electric')) return t('wElec');
  if (p.includes('hydrogen')) return t('wH2');
  if (p.includes('petrol') && p.includes('diesel')) return t('wPD');
  if (p.includes('diesel') && (p.includes('lpg') || p.includes('cng'))) return t('wDGas');
  if (p.includes('lpg') && p.includes('cng')) return t('wLpgCng');
  if (p.includes('hybrid_d') || p.includes('diesel')) return t('wHD');
  return t('wOther');
}
const gearName = g => t(g === 'manual' ? 'gManual' : 'gAuto');
const TEXT = ['make', 'model', 'yFrom', 'yTo', 'pFrom', 'pTo', 'hpFrom', 'hpTo', 'kmTo'];
const ALL = Object.keys(COUNTRIES);
let ORDER = [];
const sortOrder = () => { const coll = new Intl.Collator(LANG); ORDER = ['EU', ...ALL.filter(c => c !== 'EU').sort((a, b) => coll.compare(ctyName(a), ctyName(b)))]; };
sortOrder();
const ALIAS = { EU: 'europe европа', AT: 'austria österreich', BE: 'belgium belgique', BG: 'bulgaria', HR: 'croatia hrvatska', CY: 'cyprus', CZ: 'czech česko чехия', DK: 'denmark danmark', EE: 'estonia eesti', FI: 'finland suomi', FR: 'france', DE: 'germany deutschland', GR: 'greece ελλάδα', HU: 'hungary magyarország', IE: 'ireland', IT: 'italy italia', LV: 'latvia latvija', LT: 'lithuania lietuva', LU: 'luxembourg', MT: 'malta', NL: 'netherlands holland холандия', PL: 'poland polska', PT: 'portugal', RO: 'romania românia', SK: 'slovakia slovensko', SI: 'slovenia slovenija', ES: 'spain españa', SE: 'sweden sverige', CH: 'switzerland schweiz suisse' };
const COUNT = Object.fromEntries(ALL.map(c => [c, SITES.filter(s => s.c === c).length]));
const nC = l => l.filter(c => c !== 'EU').length;
const flag = c => `<i class="flag" style="background:${FLAGS[c]}"></i>`;
const YEAR = new Date().getFullYear();

// ---------- Състояние ----------
const KEY = 'autotarsach.v3';
const emptyQ = () => ({ make: '', model: '', yFrom: '', yTo: '', pFrom: '', pTo: '', hpFrom: '', hpTo: '', kmTo: '', fuel: [], gear: '' });
const fresh = () => ({ q: emptyQ(), ctys: [...ALL], saved: [], visited: {}, remind: false, lastSeen: Date.now() });
const normQ = q => ({ ...emptyQ(), ...q, fuel: [].concat(q?.fuel || []).filter(Boolean) });
let state = fresh();
try {
  const old = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('autotarsach.v2') || localStorage.getItem('autotarsach.v1') || 'null');
  // Формата винаги започва празна; предишното търсене се предлага като „Последно търсене“.
  if (old) state = { ...state, ...old, saved: (old.saved || []).map(s => ({ ...s, q: normQ(s.q) })), lastQ: old.lastQ ? normQ(old.lastQ) : (old.q ? normQ(old.q) : null), lastC: old.lastC || old.ctys || null, q: emptyQ(), ctys: [...ALL] };
} catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

// ---------- Падащо меню с търсене (combobox) ----------
const ICON_CHEV = '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>';
const combos = {};

function Combo(host, cfg) {
  const field = host.dataset.field;
  host.innerHTML = `<input id="${field}" role="combobox" aria-expanded="false" aria-autocomplete="list" placeholder=" " ${cfg.num ? 'inputmode="numeric"' : ''}><label for="${field}">${esc(t(host.dataset.l))}</label>
    <button type="button" class="tog x" tabindex="-1" aria-label="${esc(t('clear'))}" hidden>${ICON_X}</button>
    <button type="button" class="tog" tabindex="-1" aria-label="${esc(t('showAll'))}">${ICON_CHEV}</button>
    <div class="pop" hidden><div class="opts" role="listbox"></div></div>`;
  const inp = host.querySelector('input'), [bx, bt] = host.querySelectorAll('.tog'), pop = host.querySelector('.pop'), box = host.querySelector('.opts');
  let typed = false, act = -1, shown = [];
  const label = v => { const o = cfg.opts().find(o => o.v === v); return o ? o.l : cfg.num && v ? nf.format(v) : v; };
  const set = (v, fire = true) => {
    state.q[field] = v; inp.value = v ? (cfg.num ? label(v).replace(/\s*€$/, '').replace(' ' + t('km'), '') : label(v)) : '';
    bx.hidden = !v; host.classList.toggle('has', !!v); if (fire) changed(field);
  };
  const draw = () => {
    const raw = typed ? inp.value.trim() : '', tq = fold(raw);
    shown = cfg.opts().filter(o => !tq || fold(o.l).includes(tq) || (cfg.num && o.v.startsWith(raw.replace(/\D/g, ''))));
    if (act >= shown.length) act = shown.length - 1;
    box.innerHTML = shown.length ? shown.map((o, i) => {
      const m = tq && !cfg.num ? fmatch(o.l, tq) : null;
      const hl = m ? esc(o.l.slice(0, m[0])) + '<mark>' + esc(o.l.slice(m[0], m[1])) + '</mark>' + esc(o.l.slice(m[1])) : esc(o.l);
      return `<div class="opt${o.sub ? ' vr' : ''}${i === act ? ' act' : ''}" role="option" data-i="${i}" aria-selected="${o.v === state.q[field]}"><span>${hl}</span>${o.n ? `<small>${esc(t('nVar', { n: o.n }))}</small>` : ''}</div>`;
    }).join('') : `<div class="opt-none">${esc(t(cfg.free ? 'noListFree' : 'noMatch'))}</div>`;
    box.querySelector('.act')?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    for (const c of Object.values(combos)) if (c !== api) c.close();
    closeMs();
    act = -1; typed = false;
    pop.hidden = false; host.classList.add('open'); inp.setAttribute('aria-expanded', 'true');
    draw();
    const cur = box.querySelector('[aria-selected=true]'); if (cur) { act = +cur.dataset.i; draw(); cur.scrollIntoView({ block: 'center' }); }
  };
  const close = () => {
    if (pop.hidden) return;
    pop.hidden = true; host.classList.remove('open'); inp.setAttribute('aria-expanded', 'false');
    if (typed) { // приемаме написаното
      const raw = inp.value.trim();
      const hit = raw && (cfg.opts().find(o => o.l.toLowerCase() === raw.toLowerCase()) || cfg.opts().find(o => o.v && fold(o.l) === fold(raw)));
      set(hit ? hit.v : cfg.num ? raw.replace(/\D/g, '') : raw);
    }
    typed = false;
  };
  const pick = i => { const o = shown[i]; if (!o) return; typed = false; set(o.v); pop.hidden = true; host.classList.remove('open'); inp.setAttribute('aria-expanded', 'false'); };
  inp.addEventListener('click', () => { if (pop.hidden) open(); });
  inp.addEventListener('input', () => { typed = true; act = 0; if (pop.hidden) { pop.hidden = false; host.classList.add('open'); } bx.hidden = !inp.value; host.classList.toggle('has', !!inp.value); draw(); });
  inp.addEventListener('blur', () => setTimeout(() => { if (!host.contains(document.activeElement)) close(); }, 120));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (pop.hidden) open(); act = Math.max(0, Math.min(shown.length - 1, act + (e.key === 'ArrowDown' ? 1 : -1))); draw(); }
    else if (e.key === 'Enter' && !pop.hidden) { e.preventDefault(); act >= 0 && shown[act] ? pick(act) : close(); }
    else if (e.key === 'Escape') { close(); }
  });
  bt.addEventListener('pointerdown', e => e.preventDefault());
  bt.addEventListener('click', () => { if (pop.hidden) { inp.focus(); if (pop.hidden) open(); } else close(); });
  bx.addEventListener('pointerdown', e => e.preventDefault());
  bx.addEventListener('click', () => { typed = false; set(''); inp.focus(); open(); });
  box.addEventListener('pointerdown', e => e.preventDefault());
  box.addEventListener('click', e => { const o = e.target.closest('.opt'); if (o) pick(+o.dataset.i); });
  const api = { set, close, refresh: () => set(state.q[field], false) };
  combos[field] = api;
  return api;
}

const any = l => [{ v: '', l }];
const years = () => [...any(t('any')), ...Array.from({ length: YEAR - 1950 + 1 }, (_, i) => String(YEAR - i)).map(v => ({ v, l: v }))];
const PRICES = [1000, 2000, 3000, 4000, 5000, 6000, 7500, 10000, 12500, 15000, 17500, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 75000, 100000, 150000];
const KMS = [5000, 10000, 20000, 30000, 50000, 75000, 100000, 125000, 150000, 175000, 200000, 250000, 300000];
const HPS = [50, 75, 90, 100, 110, 120, 130, 150, 170, 190, 200, 220, 250, 300, 350, 400, 500];
const hpLabel = h => `${h} ${t('hp')} · ${toKw(h)} kW`;
const MAKES = Object.keys(CATALOG);
const norm = fold;
const findMake = m => MAKES.find(k => norm(k) === norm(m));

Combo(document.querySelector('[data-field=make]'), { free: true, opts: () => [...any(t('allMakes')), ...MAKES.map(m => ({ v: m, l: m }))] });
Combo(document.querySelector('[data-field=model]'), { free: true,
  opts: () => { const mk = findMake(state.q.make), V = VARIANTS[mk] || {};
    return [...any(t(state.q.make ? 'allModels' : 'pickMake')),
      ...(CATALOG[mk] || []).flatMap(m => [{ v: m, l: m, n: (V[m] || []).length }, ...(V[m] || []).map(x => ({ v: x, l: x, sub: true }))])]; } });
Combo(document.querySelector('[data-field=yFrom]'), { num: true, opts: years });
Combo(document.querySelector('[data-field=yTo]'), { num: true, opts: years });
Combo(document.querySelector('[data-field=pFrom]'), { num: true, opts: () => [...any(t('any')), ...PRICES.map(p => ({ v: String(p), l: nf.format(p) + ' €' }))] });
Combo(document.querySelector('[data-field=pTo]'), { num: true, opts: () => [...any(t('any')), ...PRICES.map(p => ({ v: String(p), l: nf.format(p) + ' €' }))] });
Combo(document.querySelector('[data-field=hpFrom]'), { num: true, opts: () => [...any(t('any')), ...HPS.map(h => ({ v: String(h), l: hpLabel(h) }))] });
Combo(document.querySelector('[data-field=hpTo]'), { num: true, opts: () => [...any(t('any')), ...HPS.map(h => ({ v: String(h), l: hpLabel(h) }))] });
Combo(document.querySelector('[data-field=kmTo]'), { num: true, opts: () => [...any(t('any')), ...KMS.map(k => ({ v: String(k), l: nf.format(k) + ' ' + t('km') }))] });

// ---------- Гориво и скорости ----------
const drawFuelBtns = () => { $('fuel').innerHTML = FUELS.map(f => `<button type="button" data-v="${f.v}"><svg viewBox="0 0 24 24">${f.i}</svg>${esc(fl(f.v))}</button>`).join(''); };
drawFuelBtns();
function drawToggles() {
  const sel = state.q.fuel;
  document.querySelectorAll('#fuel button').forEach(b => {
    const v = b.dataset.v, on = sel.includes(v), off = !on && sel.some(x => !fitTogether(x, v));
    b.setAttribute('aria-pressed', on); b.classList.toggle('off', off);
    b.title = off ? t('notFit') : '';
  });
  document.querySelectorAll('#gear button').forEach(b => b.setAttribute('aria-checked', state.q.gear === b.dataset.v));
}
function fuelNote() {
  const f = state.q.fuel, sp = siteFuels(f);
  $('fuel-warn').hidden = true;
  $('fuel-hint').textContent = f.length > 1 && sp.length !== f.length ? t('willSearch', { x: sp.map(x => fl(x)).join(', ') }) : f.length ? '' : t('fuelHint');
}
$('fuel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const v = b.dataset.v, f = state.q.fuel;
  if (f.includes(v)) { state.q.fuel = f.filter(x => x !== v); drawToggles(); fuelNote(); changed('fuel'); return; }
  const bad = f.filter(x => !fitTogether(x, v));
  if (!bad.length) { state.q.fuel = [...f, v]; drawToggles(); fuelNote(); changed('fuel'); return; }
  const w = $('fuel-warn');
  w.innerHTML = `<div>${t('fuelBad', { a: `<b>${esc(fl(v))}</b>`, b: `<b>${esc(bad.map(x => fl(x)).join(', '))}</b>`, why: esc(why(v, bad[0])) })}</div>
    <div class="row"><button type="button" class="btn small primary" id="fw-yes">${esc(t('pickInstead', { x: fl(v) }))}</button><button type="button" class="btn small ghost" id="fw-no">${esc(t('keep'))}</button></div>`;
  w.hidden = false;
  $('fw-yes').onclick = () => { state.q.fuel = [...f.filter(x => fitTogether(x, v)), v]; drawToggles(); fuelNote(); changed('fuel'); };
  $('fw-no').onclick = () => { w.hidden = true; };
});
$('gear').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.q.gear = b.dataset.v; drawToggles(); changed('gear');
});

// ---------- Държави ----------
let msAct = -1, msShown = [];
function drawMsButton() {
  const n = state.ctys.length, sel = ORDER.filter(c => state.ctys.includes(c));
  $('ms-label').textContent = n === ALL.length ? t('allCty') : !n ? t('pickCty') : n <= 3 ? sel.map(c => ctyName(c)).join(', ') : t('nCty', { n: nC(state.ctys) });
  $('ms-flags').innerHTML = (n === ALL.length ? ['EU', 'DE', 'FR', 'IT'] : sel.slice(0, 4)).map(flag).join('');
}
function drawMsList() {
  const raw = $('ms-q').value.trim().toLowerCase(), tq = fold(raw);
  msShown = ORDER.filter(c => !tq || fold(ctyName(c)).includes(tq) || fold(COUNTRIES[c]).includes(tq) || c.toLowerCase() === raw || ALIAS[c].includes(raw) || ALIAS[c].some(a => fold(a).includes(tq)));
  $('ms-list').innerHTML = msShown.length ? msShown.map((c, i) => `<button type="button" class="ms-row${i === msAct ? ' act' : ''}" role="option" data-c="${c}" aria-selected="${state.ctys.includes(c)}">
    <span class="box"></span>${flag(c)}<span class="nm">${esc(ctyName(c))}</span><span class="cnt">${esc(t('nSites', { n: COUNT[c] }))}</span></button>`).join('')
    : `<div class="opt-none">${esc(t('noCty'))}</div>`;
}
function openMs() {
  for (const c of Object.values(combos)) c.close();
  $('ms-pop').hidden = false; $('ms-btn').setAttribute('aria-expanded', 'true'); document.body.classList.add('ms-open');
  $('ms-q').value = ''; msAct = -1; drawMsList();
  if (matchMedia('(pointer:fine)').matches) $('ms-q').focus({ preventScroll: true });
  if (matchMedia('(min-width:760px)').matches) $('ms-pop').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function closeMs() { if ($('ms-pop').hidden) return; $('ms-pop').hidden = true; $('ms-btn').setAttribute('aria-expanded', 'false'); document.body.classList.remove('ms-open'); }
function toggleC(c) {
  state.ctys = state.ctys.includes(c) ? state.ctys.filter(x => x !== c) : [...state.ctys, c];
  drawMsList(); drawMsButton(); changed('ctys');
}
$('ms-btn').onclick = () => $('ms-pop').hidden ? openMs() : closeMs();
$('ms-done').onclick = closeMs;
$('ms-q').addEventListener('input', () => { msAct = 0; drawMsList(); });
$('ms-q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); msAct = Math.max(0, Math.min(msShown.length - 1, msAct + (e.key === 'ArrowDown' ? 1 : -1))); drawMsList(); $('ms-list').querySelector('.act')?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); if (msShown[msAct]) toggleC(msShown[msAct]); }
  else if (e.key === 'Escape') { closeMs(); $('ms-btn').focus(); }
});
$('ms-list').addEventListener('click', e => { const r = e.target.closest('.ms-row'); if (r) toggleC(r.dataset.c); });
$('ms-all').onclick = () => { state.ctys = [...ALL]; drawMsList(); drawMsButton(); changed('ctys'); };
$('ms-none').onclick = () => { state.ctys = []; drawMsList(); drawMsButton(); changed('ctys'); };
document.addEventListener('pointerdown', e => { if (!$('ms').contains(e.target)) closeMs(); });

// ---------- Промени във формата ----------
function changed(field) {
  if (field === 'make') { // друга марка: моделът вече не важи
    const mk = findMake(state.q.make), list = [...(CATALOG[mk] || []), ...Object.values(VARIANTS[mk] || {}).flat()];
    if (state.q.model && !list.some(m => fold(m) === fold(state.q.model))) combos.model.set('', false);
  }
  store(); build(); $('go-t').textContent = t('show', { n: current.length }); drawLast();
  $('go').disabled = !current.length;
}
$('clear').onclick = () => { state.q = emptyQ(); state.ctys = [...ALL]; fillForm(); changed(); toast(t('cleared')); };
$('f').addEventListener('submit', e => { e.preventDefault(); for (const c of Object.values(combos)) c.close(); state.lastQ = normQ(JSON.parse(JSON.stringify(state.q))); state.lastC = [...state.ctys]; store(); location.hash = 'results'; });
function fillForm() { for (const f of TEXT) combos[f].refresh(); drawToggles(); fuelNote(); drawMsButton(); }
function drawLast() {
  const q = state.lastQ, has = q && (TEXT.some(f => q[f]) || q.fuel.length || q.gear);
  const show = has && qKey(q) !== qKey(state.q);
  $('last').hidden = !show;
  if (show) $('last').innerHTML = `<span>${esc(t('last'))} <b>${esc([titleOf(q), ...describe(q)].join(' · '))}</b></span><button type="button" class="btn small ghost" id="last-go">${esc(t('restore'))}</button>`;
}
$('last').addEventListener('click', e => { if (e.target.id === 'last-go') { state.q = normQ(state.lastQ); state.ctys = [...(state.lastC || ALL)]; fillForm(); changed(); } });

// ---------- Резултати ----------
const qKey = q => JSON.stringify([TEXT.map(f => (q[f] || '').toLowerCase()), [...q.fuel].sort(), q.gear]);
const visited = () => state.visited[qKey(state.q)] || [];
let current = [];
const isVariant = (mk, m) => Object.values(VARIANTS[findMake(mk)] || {}).some(l => l.includes(m));
function build() { const q = { ...state.q, fuel: siteFuels(state.q.fuel), isVariant: isVariant(state.q.make, state.q.model) }; current = SITES.filter(s => state.ctys.includes(s.c)).map(s => ({ ...s, ...s.b(q) })); return current; }

function describe(q) {
  const out = [];
  if (q.yFrom || q.yTo) out.push(q.yFrom && q.yTo ? t('yBoth', { a: q.yFrom, b: q.yTo }) : q.yFrom ? t('yFromD', { x: q.yFrom }) : t('yToD', { x: q.yTo }));
  if (q.pFrom || q.pTo) out.push(q.pFrom && q.pTo ? `${nf.format(q.pFrom)}–${nf.format(q.pTo)} €` : q.pFrom ? t('from', { x: nf.format(q.pFrom) + ' €' }) : t('to', { x: nf.format(q.pTo) + ' €' }));
  if (q.hpFrom || q.hpTo) out.push(q.hpFrom && q.hpTo ? `${q.hpFrom}–${q.hpTo} ${t('hp')}` : q.hpFrom ? t('from', { x: q.hpFrom + ' ' + t('hp') }) : t('to', { x: q.hpTo + ' ' + t('hp') }));
  if (q.kmTo) out.push(t('to', { x: nf.format(q.kmTo) + ' ' + t('km') }));
  if (q.fuel.length) out.push(q.fuel.map(f => fl(f)).join(' + '));
  if (q.gear) out.push(gearName(q.gear));
  return out;
}
const titleOf = q => [q.make, q.model].filter(Boolean).join(' ') || t('allMakes');
const initials = n => (n.match(/[A-Z]/g) || [n[0].toUpperCase()]).slice(0, 2).join('');
const hue = n => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const ICON_COPY = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
const ICON_OUT = '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
const ICON_GO = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const TIER = { full: 't3', part: 't2', web: 't1' };

function drawResults() {
  build();
  const seen = visited();
  const groups = ORDER.filter(c => state.ctys.includes(c)).map(c => [c, current.filter(s => s.c === c)]);
  $('r-title').textContent = titleOf(state.q);
  $('r-tags').innerHTML = [...describe(state.q), t('nCty', { n: nC(state.ctys) })].map(x => `<span class="tag">${esc(x)}</span>`).join('');
  $('jump').innerHTML = groups.map(([c, s]) => `<a href="javascript:void 0" data-j="${c}" class="${s.every(x => seen.includes(x.id)) ? 'all-done' : ''}">${flag(c)}${esc(ctyName(c))}</a>`).join('');
  $('groups').innerHTML = groups.length ? groups.map(([c, sites]) => `
    <div class="grp" id="grp-${c}"><h3>${flag(c)}${esc(ctyName(c))} <small>${esc(t('nSites', { n: sites.length }))}</small></h3>
    <div class="sites">${sites.map(s => `
      <div class="site ${TIER[s.tier]}" data-site="${s.id}">
        <span class="badge">${esc(t('opened'))}</span>
        <div class="mono" style="--h:${hue(s.n.split(/[ .]/)[0])}">${esc(initials(s.n))}</div>
        <div><h4>${esc(s.n)}</h4>
          <div class="meter" title="${esc(t(s.tier === 'full' ? 'lgFull' : s.tier === 'part' ? 'lgPart' : 'lgWeb'))}"><i></i><i></i><i></i></div>
          <p class="got">${s.via ? esc(t('viaGoogle')) + ' · ' : ''}${esc(s.got.length ? s.got.map(tGot).join(', ') : t('general'))}${s.cur && s.cur !== 'EUR' ? ` · ${esc(t('priceIn', { c: s.cur }))}` : ''}</p>${s.note ? `<p class="miss">${esc(tNote(s.note))}</p>` : state.q.model && !s.got.some(g => /модел/.test(g)) ? `<p class="miss">${esc(t('noteModel', { m: state.q.model }))}</p>` : ''}${(state.q.hpFrom || state.q.hpTo) && !s.via && !s.got.includes('мощност') ? `<p class="miss">${esc(t('noteHp'))}</p>` : ''}</div>
        <div class="row"><a class="btn go" href="${esc(s.url)}" data-id="${s.id}">${esc(t('go'))}${ICON_GO}</a>
          <button type="button" class="home copy" data-url="${esc(s.url)}" aria-label="${esc(t('copyAria', { n: s.n }))}" title="${esc(t('copyTitle'))}">${ICON_COPY}</button></div>
      </div>`).join('')}</div></div>`).join('')
    : `<div class="panel empty"><b>${esc(t('noCtyT'))}</b>${esc(t('noCtyB'))}</div>`;
  drawProgress();
}
$('jump').addEventListener('click', e => { const a = e.target.closest('[data-j]'); if (a) { e.preventDefault(); $('grp-' + a.dataset.j).scrollIntoView({ behavior: 'smooth' }); } });

function drawProgress() {
  const seen = visited(), total = current.length, done = current.filter(s => seen.includes(s.id)).length;
  $('r-total').textContent = total; $('r-done').textContent = done;
  $('ring').style.strokeDasharray = `${total ? done / total * 100 : 0} 100`;
  $('res-n').textContent = total - done || '';
  const next = current.find(s => !seen.includes(s.id)), a = $('r-next');
  if (next) { a.href = next.url; a.dataset.id = next.id; a.innerHTML = `${esc(t('openNextN', { n: next.n }))}${ICON_GO}`; a.removeAttribute('aria-disabled'); }
  else { a.removeAttribute('href'); a.dataset.id = ''; a.textContent = t(total ? 'allChecked' : 'noSites'); a.setAttribute('aria-disabled', 'true'); }
  document.querySelectorAll('.site').forEach(el => el.classList.toggle('done', seen.includes(el.dataset.site)));
}
function markSeen(id) {
  if (!id) return;
  const k = qKey(state.q), v = state.visited[k] || [];
  if (!v.includes(id)) state.visited[k] = [...v, id];
  const keys = Object.keys(state.visited); if (keys.length > 30) delete state.visited[keys[0]];
  const s = state.saved.find(s => qKey(s.q) === k); if (s) s.last = Date.now();
  store(); setTimeout(drawProgress, 60);
}
// Външни линкове. В claude.ai страницата е в защитена рамка, която спира нови раздели,
// затова там отваряме сайта на мястото на целия прозорец (_top); бутонът „Назад“ връща приложението.
// Самостоятелно приложение → нов раздел. Резерва: бутон „Копирай линка“.
document.addEventListener('click', async e => {
  const c = e.target.closest('button.copy');
  if (c) {
    try { await navigator.clipboard.writeText(c.dataset.url); toast(t('copied')); }
    catch { toast(t('copyFail')); }
    return;
  }
  const a = e.target.closest('a.go, #r-next'); if (!a) return;
  if (self === top) { a.target = '_blank'; a.rel = 'noopener'; } else a.target = '_top';
  markSeen(a.dataset.id);
});
$('r-reset').onclick = () => { delete state.visited[qKey(state.q)]; store(); drawProgress(); toast(t('marksReset')); };
$('edit').onclick = () => { location.hash = 'search'; };

// ---------- Запазени ----------
$('save').onclick = () => {
  $('sheet-name').value = [titleOf(state.q), ...describe(state.q).slice(0, 1)].join(', ');
  $('sheet').hidden = false; $('sheet-name').focus(); $('sheet-name').select();
};
$('sheet-x').onclick = () => { $('sheet').hidden = true; };
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('sheet').hidden = true; });
$('sheet-f').addEventListener('submit', e => {
  e.preventDefault();
  state.saved.unshift({ id: Date.now().toString(36), name: $('sheet-name').value.trim() || t('search'), q: normQ(JSON.parse(JSON.stringify(state.q))), ctys: [...state.ctys], created: Date.now(), last: 0 });
  store(); $('sheet').hidden = true; drawSaved(); toast(t('savedToast'), t('view'), () => { location.hash = 'saved'; });
});
const ago = ts => { if (!ts) return t('never'); const d = Math.floor((Date.now() - ts) / 864e5); return d < 1 ? t('today') : d === 1 ? t('yesterday') : t('daysAgo', { n: d }); };
function drawSaved() {
  $('saved-n').textContent = state.saved.length || '';
  $('saved-list').innerHTML = state.saved.length ? state.saved.map(s => `
    <div class="panel saved">
      <div class="saved-h"><div class="mono" style="--h:${hue(s.name)}">${esc((s.q.make || s.name)[0].toUpperCase())}</div><h3>${esc(s.name)}</h3></div>
      <div class="tags">${[titleOf(s.q), ...describe(s.q), t('nCty', { n: nC(s.ctys) })].map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>
      <div class="muted">${ago(s.last)}</div>
      <div class="cta"><button class="btn small ghost" data-del="${s.id}">${esc(t('del'))}</button><button class="btn small primary" data-open="${s.id}">${esc(t('openRes'))}</button></div>
    </div>`).join('')
    : `<div class="panel empty"><b>${esc(t('noSavedT'))}</b>${esc(t('noSavedB'))}</div>`;
}
$('saved-list').addEventListener('click', e => {
  const o = e.target.dataset.open, d = e.target.dataset.del;
  if (o) { const s = state.saved.find(x => x.id === o); state.q = normQ(JSON.parse(JSON.stringify(s.q))); state.ctys = [...s.ctys]; fillForm(); changed(); location.hash = 'results'; }
  if (d) { const i = state.saved.findIndex(x => x.id === d), it = state.saved[i]; state.saved.splice(i, 1); store(); drawSaved();
    toast(t('deleted'), t('undo'), () => { state.saved.splice(i, 0, it); store(); drawSaved(); }); }
});

// ---------- Известия ----------
function drawAlerts() {
  const list = current.filter(s => s.alert);
  $('alert-list').innerHTML = list.length ? list.map(s => `
    <div class="al">${flag(s.c)}<div><b>${esc(s.n)}</b><span class="muted">${esc(t('siteBtn', { x: s.alert }))}</span></div>
    <a class="btn small go" href="${esc(s.url)}" data-id="${s.id}">${esc(t('open'))}</a></div>`).join('')
    : `<div class="panel empty"><b>${esc(t('noSites'))}</b>${esc(t('noSitesB'))}</div>`;
}
let swReg = null;
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
function drawRemind() {
  $('rem-state').textContent = t(state.remind ? 'remOn' : 'remOff');
  $('rem-btn').setAttribute('aria-checked', state.remind);
}
$('rem-btn').onclick = async () => {
  if (state.remind) { state.remind = false; try { await swReg?.periodicSync?.unregister('reminder'); } catch {} store(); drawRemind(); return; }
  let bg = false;
  try {
    if ('Notification' in window && (await Notification.requestPermission()) === 'granted' && swReg?.periodicSync) {
      await swReg.periodicSync.register('reminder', { minInterval: 864e5 }); bg = true;
    }
  } catch {}
  state.remind = true; store(); drawRemind();
  toast(t(bg ? 'dailyOn' : 'remindOpen'));
};
if (state.remind && state.saved.length && Date.now() - (state.lastSeen || 0) > 864e5)
  setTimeout(() => toast(t('timeCheck'), t('showBtn'), () => { location.hash = 'saved'; }), 900);
state.lastSeen = Date.now(); store();

// ---------- Навигация ----------
const VIEWS = ['search', 'results', 'saved', 'alerts'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'search';
  for (const id of VIEWS) $('v-' + id).hidden = id !== v;
  document.body.dataset.view = v;
  document.querySelectorAll('.tabs a').forEach(a => a.dataset.v === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v === 'results') drawResults();
  if (v === 'alerts') { build(); drawAlerts(); }
  if (v !== 'search' && scrollY > 200) scrollTo({ top: 0 });
}
addEventListener('hashchange', route);

// ---------- Съобщения ----------
let tt;
function toast(msg, act, fn) {
  const el = $('toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (act ? `<button type="button">${esc(act)}</button>` : '');
  el.style.pointerEvents = act ? 'auto' : 'none';
  if (act) el.querySelector('button').onclick = () => { fn(); el.classList.remove('on'); };
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), act ? 5000 : 2400);
}

addEventListener('claude:export', e => e.detail?.setRows?.('#groups', build().map(s => ({ 'Държава': ctyName(s.c), 'Сайт': s.n, 'Филтри': s.got.join(', '), 'Линк': s.url }))));

// ---------- Език ----------
function applyLang() {
  document.documentElement.lang = LANG; document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('.combo').forEach(h => { h.querySelector('label').textContent = t(h.dataset.l);
    const [bx, bt] = h.querySelectorAll('.tog'); bx.setAttribute('aria-label', t('clear')); bt.setAttribute('aria-label', t('showAll')); });
  sortOrder(); drawFuelBtns(); fillForm(); changed(); drawSaved(); drawRemind(); route();
  $('st-models').textContent = nf.format(Object.values(CATALOG).reduce((a, b) => a + b.length, 0));
}
$('lang').innerHTML = LANGS.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
$('lang').value = LANG;
$('lang').addEventListener('change', e => { setLang(e.target.value); applyLang(); });

// ---------- Старт ----------
function start(d) {
  if (d && d.q) state = { ...state, ...d, q: normQ(d.q) };
  $('st-sites').textContent = SITES.length;
  $('st-models').textContent = nf.format(Object.values(CATALOG).reduce((a, b) => a + b.length, 0));
  applyLang();
}
window.claude?.hot?.snapshot?.(() => state);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
