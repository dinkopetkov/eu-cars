// Каталог на сайтовете и генериране на линкове за търсене.
// tier: "full"  – пренасят се повечето филтри
//       "part"  – пренасят се част от филтрите (напр. само марка/ключова дума)
//       "web"   – сайтът не приема филтри в адреса; търси се през Google в този сайт
'use strict';

const COUNTRIES = {
  EU: 'Цяла Европа', AT: 'Австрия', BE: 'Белгия', BG: 'България', HR: 'Хърватия',
  CY: 'Кипър', CZ: 'Чехия', DK: 'Дания', EE: 'Естония', FI: 'Финландия',
  FR: 'Франция', DE: 'Германия', GR: 'Гърция', HU: 'Унгария', IE: 'Ирландия',
  IT: 'Италия', LV: 'Латвия', LT: 'Литва', LU: 'Люксембург', MT: 'Малта',
  NL: 'Нидерландия', PL: 'Полша', PT: 'Португалия', RO: 'Румъния', SK: 'Словакия',
  SI: 'Словения', ES: 'Испания', SE: 'Швеция', CH: 'Швейцария'
};

// Приблизителни курсове спрямо евро – само за превръщане на ценовия филтър.
const RATES = { EUR: 1, CHF: 0.94, PLN: 4.25, CZK: 24.5, HUF: 395, RON: 5.05, SEK: 11.2, DKK: 7.46 };



const slug = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function url(base, params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) for (const x of [].concat(v)) if (x !== '' && x != null && x !== false) p.append(k, x);
  const s = p.toString();
  return s ? base + (base.includes('?') ? '&' : '?') + s : base;
}

// Мощността се пази в к.с.; сайтовете с kW получават превърнатата стойност
const toKw = hp => hp === '' || hp == null ? '' : Math.round(hp / 1.35962);
const hpOn = q => !!(q.hpFrom || q.hpTo);

const money = (v, cur) => v === '' || v == null ? '' : Math.round(v * RATES[cur]);
const text = q => [q.make, q.model].filter(Boolean).join(' ');

// --- Строители на линкове -------------------------------------------------
// Всеки връща { url, got: [...пренесени филтри] }

// Модел в адреса на AutoScout24: /lst/<марка>/<модел>
// семейства: 3er-(alle), c-klasse-(alle); разновидности: lexus/ls-430, bmw/320, mercedes-benz/c-220
function as24Model(q) {
  const m = (q.model || '').trim(); let r;
  if (!m) return '';
  if ((r = m.match(/^(\d) Series$/))) return `${r[1]}er-(alle)`;
  if ((r = m.match(/^([A-Z]{1,3})-Class$/))) return `${r[1].toLowerCase()}-klasse-(alle)`;
  if (slug(q.make) === 'bmw' && (r = m.match(/^(\d{3})[a-z]*$/))) return r[1];
  if (slug(q.make) === 'mercedes-benz') return slug(m.replace(/ (d|e|h|de)$/, ''));
  return slug(m);
}
const as24 = (dom, cy, prefix = '') => q => {
  const got = [];
  let path = `https://www.${dom}${prefix}/lst`;
  if (q.make) { path += '/' + slug(q.make); got.push('марка');
    const ms = as24Model(q); if (ms) { path += '/' + ms; got.push('модел'); } }
  const F = { petrol: 'B', diesel: 'D', electric: 'E', hybrid: '2', hybrid_d: '3', phev: '2', lpg: 'L', cng: 'C', hydrogen: 'H' };
  const G = { manual: 'M', auto: 'A' };
  if (q.yFrom || q.yTo) got.push('година');
  if (q.pFrom || q.pTo) got.push('цена');
  if (q.kmTo) got.push('км');
  if (hpOn(q)) got.push('мощност');
  if (q.fuel.length) got.push('гориво');
  if (q.gear) got.push('скорости');
  return { got, url: url(path, { atype: 'C', cy, fregfrom: q.yFrom, fregto: q.yTo,
    // AutoScout24 чете powerfrom/powerto винаги в kW; powertype=hp само показва к.с. в сайта
    powerfrom: toKw(q.hpFrom), powerto: toKw(q.hpTo), powertype: hpOn(q) ? 'hp' : '',
    pricefrom: q.pFrom, priceto: q.pTo, kmto: q.kmTo, fuel: [...new Set(q.fuel.map(f => F[f]).filter(Boolean))].join(','), gear: G[q.gear],
    sort: 'age', desc: 1, ustate: 'N,U' }) };
};

// Кодове на модели в mobile.de (ms=марка;модел). mobile.de не се отваря от нашия сървър,
// затова кодовете се добавят ръчно от адреси, изпратени от потребителя.
const mobileDe = q => {
  // Кодове от таблицата MDM (mdmodels.js): "N" = модел, "gN" = група модели (напр. 3er Reihe)
  const L = lookup(typeof MDM !== 'undefined' && MDM, q);
  if (q.make && !L) return web('mobile.de')(q);
  const id = L && L.make, note = L ? L.note : '';
  const ids = L ? L.ids.flatMap(x => String(x).split(',')) : [];
  const ms = !id ? '' : ids.length ? ids.map(x => x[0] === 'g' ? `${id};;${x.slice(1)};` : `${id};${x};;`) : `${id};;;`;
  const F = { petrol: 'PETROL', diesel: 'DIESEL', electric: 'ELECTRICITY', hybrid: 'HYBRID', hybrid_d: 'HYBRID_DIESEL', phev: 'HYBRID', lpg: 'LPG', cng: 'CNG', hydrogen: 'HYDROGENIUM' };
  const G = { manual: 'MANUAL_GEAR', auto: 'AUTOMATIC_GEAR' };
  const r = (a, b) => (a || b) ? `${a || ''}:${b || ''}` : '';
  const got = [id && 'марка', ids.length && 'модел', (q.yFrom || q.yTo) && 'година', (q.pFrom || q.pTo) && 'цена',
    q.kmTo && 'км', hpOn(q) && 'мощност', q.fuel.length && 'гориво', q.gear && 'скорости'].filter(Boolean);
  return { got, note, url: url('https://suchen.mobile.de/fahrzeuge/search.html', {
    isSearchRequest: 'true', s: 'Car', vc: 'Car', ms,
    fr: r(q.yFrom, q.yTo), p: r(q.pFrom, q.pTo), ml: q.kmTo ? `:${q.kmTo}` : '', pw: r(toKw(q.hpFrom), toKw(q.hpTo)),
    ft: [...new Set(q.fuel.map(f => F[f]).filter(Boolean))], tr: G[q.gear], sb: 'doc', od: 'down' }) };
};

// Семейство на разновидност (LS 430 → LS), ако моделът е разновидност
const familyOf = (make, model) => {
  for (const [mk, fams] of Object.entries(typeof VARIANTS === 'undefined' ? {} : VARIANTS))
    if (slug(mk) === slug(make)) for (const [f, l] of Object.entries(fams)) if (l.includes(model)) return f;
  return '';
};

// Търси марката и модела в таблица на сайта ({Марка: {_: код, Модел: код|[кодове]|1}}).
// Ако моделът е разновидност без собствен код, връща семейството и бележка.
const lookup = (table, q) => {
  const mk = q.make && Object.keys(table || {}).find(k => slug(k) === slug(q.make));
  if (!mk) return null;
  const mm = table[mk], r = { make: mm._, ids: [], note: '' };
  if (!q.model) return r;
  let v = mm[q.model], name = q.model;
  const fam = familyOf(q.make, q.model);
  if (!v && fam && mm[fam]) { v = mm[fam]; name = fam; r.note = `Сайтът филтрира само по ${fam} — уточнете ${q.model} в сайта`; }
  if (v === 1) v = slug(name);
  r.ids = [].concat(v || []);
  return r;
};

// OLX група: Otomoto, Autovit, Standvirtual (еднаква структура на филтрите).
// Марките и моделите имат собствени имена в сайта (Klasa C, Seria 3) → таблица OLXM.
const olxAuto = (dom, cat, key, cur = 'EUR') => q => {
  const F = { petrol: 'petrol', diesel: 'diesel', electric: 'electric', hybrid: 'hybrid', hybrid_d: 'hybrid', phev: 'plugin-hybrid', lpg: 'petrol-lpg', cng: 'petrol-cng', hydrogen: 'hydrogen' };
  const G = { manual: 'manual', auto: 'automatic' };
  const L = lookup(typeof OLXM !== 'undefined' && OLXM[key], q);
  if (q.make && !L) return web(dom)(q);
  const got = [], extra = {}, note = L ? L.note : '';
  let path = `https://www.${dom}/${cat}`;
  if (L) { path += '/' + L.make; got.push('марка'); }
  // моделът винаги като параметър: пътят /марка/модел понякога се пренасочва към цялата марка
  if (L && L.ids.length) { L.ids.forEach((id, i) => { extra[`search[filter_enum_model][${i}]`] = id; }); got.push('модел'); }
  if (q.pFrom || q.pTo) got.push('цена');
  if (q.yFrom || q.yTo) got.push('година');
  if (q.kmTo) got.push('км');
  if (hpOn(q)) got.push('мощност');
  if (q.fuel.length) got.push('гориво');
  if (q.gear) got.push('скорости');
  return { got, note, url: url(path, { ...extra,
    'search[filter_float_engine_power:from]': q.hpFrom, 'search[filter_float_engine_power:to]': q.hpTo,
    'search[filter_float_price:from]': money(q.pFrom, cur), 'search[filter_float_price:to]': money(q.pTo, cur),
    'search[filter_float_year:from]': q.yFrom, 'search[filter_float_year:to]': q.yTo,
    'search[filter_float_mileage:to]': q.kmTo, ...Object.fromEntries([...new Set(q.fuel.map(f => F[f]).filter(Boolean))].map((v, i) => [`search[filter_enum_fuel_type][${i}]`, v])),
    'search[filter_enum_gearbox]': G[q.gear], 'search[order]': 'created_at_first:desc' }) };
};

// willhaben.at: кодове на марка/модел от таблица WHM; без марка в таблицата → ключова дума
const willhaben = q => {
  const L = lookup(typeof WHM !== 'undefined' && WHM, q);
  const F = { petrol: '100001', diesel: '100003', electric: '100004', hybrid: '100013', hybrid_d: '100022', phev: '100013', lpg: '100011', cng: '100011', hydrogen: '110000' };
  const G = { manual: '180001', auto: '180004' };
  const got = [L ? 'марка' : text(q) && 'марка/модел', L && L.ids.length && 'модел', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година',
    q.kmTo && 'км', hpOn(q) && 'мощност', q.fuel.length && 'гориво', q.gear && 'скорости'].filter(Boolean);
  return { got, note: L ? L.note : '', url: url('https://www.willhaben.at/iad/gebrauchtwagen/auto/gebrauchtwagenboerse', {
    keyword: L ? '' : text(q), 'CAR_MODEL/MAKE': L ? L.make : '', 'CAR_MODEL/MODEL': L ? L.ids : [],
    PRICE_FROM: q.pFrom, PRICE_TO: q.pTo, YEAR_MODEL_FROM: q.yFrom, YEAR_MODEL_TO: q.yTo, MILEAGE_TO: q.kmTo,
    ENGINEEFFECT_FROM: toKw(q.hpFrom), ENGINEEFFECT_TO: toKw(q.hpTo),
    'ENGINE/FUEL': [...new Set(q.fuel.map(f => F[f]).filter(Boolean))], TRANSMISSION: G[q.gear] }) };
};

// Kleinanzeigen: атрибути в пътя (autos.marke_s, autos.model_s, ...) от таблица KAM;
// без марка в таблицата → търсене по ключова дума
const kleinanzeigen = q => {
  const L = lookup(typeof KAM !== 'undefined' && KAM, q);
  const F = { petrol: 'benzin', diesel: 'diesel', electric: 'elektro', hybrid: 'hybrid', hybrid_d: 'hybrid', phev: 'hybrid', lpg: 'lpg', cng: 'cng' };
  const G = { manual: 'manuell', auto: 'automatik' };
  const fu = [...new Set(q.fuel.map(f => F[f]).filter(Boolean))];
  const attrs = [L && `autos.marke_s:${L.make}`, L && L.ids.length && `autos.model_s:${L.ids.join(',')}`,
    (q.yFrom || q.yTo) && `autos.ez_i:${q.yFrom || ''},${q.yTo || ''}`, q.kmTo && `autos.km_i:,${q.kmTo}`, hpOn(q) && `autos.power_i:${q.hpFrom || ''},${q.hpTo || ''}`,
    fu.length && `autos.fuel_s:${fu.join(',')}`, G[q.gear] && `autos.shift_s:${G[q.gear]}`].filter(Boolean);
  const price = q.pFrom || q.pTo ? `preis:${q.pFrom || ''}:${q.pTo || ''}/` : '';
  const kwd = !L && text(q) ? slug(text(q)) + '/' : L ? L.make + '/' : '';
  const got = [L ? 'марка' : text(q) && 'марка/модел', L && L.ids.length && 'модел', price && 'цена', (q.yFrom || q.yTo) && 'година',
    q.kmTo && 'км', hpOn(q) && 'мощност', fu.length && 'гориво', q.gear && 'скорости'].filter(Boolean);
  return { got, note: L ? L.note : '', url: `https://www.kleinanzeigen.de/s-autos/${price}${kwd}${L ? 'c216' : 'k0c216'}${attrs.length ? '+' + attrs.join('+') : ''}` };
};

// OLX.bg: категория „Автомобили и джипове“, марка в пътя, модел и останалите филтри като параметри (таблица OLXBG)
const olxBg = q => {
  const L = lookup(typeof OLXBG !== 'undefined' && OLXBG, q);
  const F = { petrol: 'benzinov', diesel: 'dizelov', electric: 'elektricheski', hybrid: 'hibriden', hybrid_d: 'hibriden', phev: 'hibriden', lpg: 'gaz-benzin', cng: 'metan-benzin' };
  const G = { manual: 'rchna', auto: 'avtomatichna' };
  const fu = [...new Set(q.fuel.map(f => F[f]).filter(Boolean))];
  const p = { 'search[filter_float_price:from]': q.pFrom, 'search[filter_float_price:to]': q.pTo,
    'search[filter_float_auto_make_year:from]': q.yFrom, 'search[filter_float_auto_make_year:to]': q.yTo,
    'search[filter_float_auto_mileage:to]': q.kmTo, 'search[filter_float_horsepower:from]': q.hpFrom, 'search[filter_float_horsepower:to]': q.hpTo,
    'search[filter_enum_auto_transmission_type][0]': G[q.gear], 'search[order]': 'created_at:desc' };
  fu.forEach((v, i) => { p[`search[filter_enum_auto_engine_type][${i}]`] = v; });
  if (L) L.ids.forEach((v, i) => { p[`search[filter_enum_model][${i}]`] = v; });
  const path = L ? L.make + '/' : text(q) ? 'q-' + slug(text(q)) + '/' : '';
  const got = [L ? 'марка' : text(q) && 'марка/модел', L && L.ids.length && 'модел', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година',
    q.kmTo && 'км', hpOn(q) && 'мощност', fu.length && 'гориво', q.gear && 'скорости'].filter(Boolean);
  return { got, note: L ? L.note : '', url: url(`https://www.olx.bg/avtomobili-karavani-lodki/avtomobili-dzhipove/${path}`, p) };
};

// Gaspedaal.nl: /марка/модел (таблица GPM) + bmin/bmax/pmin/pmax/kmax/brnst/trns
const gaspedaal = q => {
  const L = lookup(typeof GPM !== 'undefined' && GPM, q);
  const F = { petrol: 'BENZINE', diesel: 'DIESEL', electric: 'ELEKTRICITEIT', hybrid: 'HYBRIDE', hybrid_d: 'HYBRIDE', phev: 'HYBRIDE', lpg: 'LPG', cng: 'AARDGAS' };
  const G = { manual: 'HANDMATIG', auto: 'AUTOMATISCH' };
  const fu = [...new Set(q.fuel.map(f => F[f]).filter(Boolean))];
  const got = [L && 'марка', L && L.ids.length && 'модел', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година',
    q.kmTo && 'км', fu.length && 'гориво', q.gear && 'скорости'].filter(Boolean);
  if (q.make && !L) return web('gaspedaal.nl')(q);
  return { got, note: L ? L.note : '', url: url(`https://www.gaspedaal.nl/${L ? L.make + (L.ids[0] ? '/' + L.ids[0] : '') : ''}`, {
    bmin: q.yFrom, bmax: q.yTo, pmin: q.pFrom, pmax: q.pTo, kmax: q.kmTo, brnst: fu, trns: G[q.gear] }) };
};

// mobile.bg: формат по примерен адрес от потребителя
//   /obiavi/avtomobili-dzhipove/bmw/3gt/benzinov/ot-1996/do-2026?km=300000
// Сайтът не се отваря от нашия сървър, затова пращаме само сигурните части:
// марка, модел (Golf, X5, 320, C-Class → c-klasa), бензин/дизел, автоматик, години, цена, км.
const mobileBg = q => {
  const got = [], seg = [];
  if (!q.make) return web('mobile.bg')(q);
  seg.push(slug(q.make)); got.push('марка');
  let m = (q.model || '').trim(), note = '';
  if (slug(q.make) === 'bmw' && /^\d{3}[a-z]*$/i.test(m)) m = m.slice(0, 3); // 320d → 320
  let r = m.match(/^([A-Z]{1,3})-Class$/);
  if (r) { seg.push(r[1].toLowerCase() + '-klasa'); got.push('модел'); } // C-Class → c-klasa
  else if (m && /^[a-z0-9.]+$/i.test(m)) { seg.push(m.toLowerCase().replace(/\./g, '')); got.push('модел'); }
  else if (m) note = `Моделът не се пренася: изберете „${m}“ в mobile.bg`;
  const F = { petrol: 'benzinov', diesel: 'dizelov' };
  const fu = [...new Set(q.fuel.map(f => F[f]))];
  if (fu.length === 1 && fu[0]) { seg.push(fu[0]); got.push('гориво'); }
  if (q.gear === 'auto') { seg.push('avtomatichna'); got.push('скорости'); }
  if (q.yFrom) seg.push('ot-' + q.yFrom);
  if (q.yTo) seg.push('do-' + q.yTo);
  if (q.yFrom || q.yTo) got.push('година');
  if (q.pFrom || q.pTo) got.push('цена');
  if (q.kmTo) got.push('км');
  return { got, note, url: url(`https://www.mobile.bg/obiavi/avtomobili-dzhipove/${seg.join('/')}`, { price: q.pFrom, price1: q.pTo, km: q.kmTo }) };
};

// OLX обяви (търсене по ключова дума + цена)
const olx = (dom, word, cur) => q => ({
  got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
  url: url(`https://www.${dom}/${word}/${text(q) ? 'q-' + slug(text(q)) + '/' : ''}`, {
    'search[filter_float_price:from]': money(q.pFrom, cur), 'search[filter_float_price:to]': money(q.pTo, cur),
    'search[order]': 'created_at:desc' })
});

// Marktplaats / 2dehands: раздел „Auto's“ на марката + модела като ключова дума
// (C-Class → „c klasse“, 3 Series → „3 serie“, както ги пишат продавачите)
const nlCars = dom => q => {
  let m = (q.model || '').trim(), r;
  if ((r = m.match(/^([A-Z]{1,3})-Class$/))) m = `${r[1].toLowerCase()} klasse`;
  else if ((r = m.match(/^(\d) Series$/))) m = `${r[1]} serie`;
  const k = encodeURIComponent((q.make ? m : text(q)).toLowerCase()).replace(/%20/g, '+');
  return { got: [q.make && 'марка', m && 'модел (по дума)'].filter(Boolean),
    url: `https://www.${dom}/l/auto-s/${q.make ? slug(q.make) + '/' : ''}${k ? 'q/' + k + '/' : ''}` };
};

const kw = (make) => q => ({ got: [text(q) && 'марка/модел'].filter(Boolean), url: make(q) });

// Сайт без филтри в адреса: търсене в Google само в този домейн
const web = dom => q => {
  const yr = q.yFrom || q.yTo ? ` ${q.yFrom || 1990}..${q.yTo || new Date().getFullYear()}` : '';
  return { got: [text(q) && 'марка/модел', yr && 'година'].filter(Boolean), via: 'Google',
    url: url('https://www.google.com/search', { q: `site:${dom} ${text(q) || 'автомобили'}${yr}`.trim() }) };
};

// --- Каталог ------------------------------------------------------------------
// c: държава, n: име, home: начална страница, b: строител, tier, alert: как се казва
// функцията за известия в сайта (ако има такава), cur: валута на ценовия филтър
const SITES = [
  { c: 'EU', n: 'AutoScout24 Europe', home: 'https://www.autoscout24.com', tier: 'full', alert: 'Save search', b: as24('autoscout24.com', 'D,A,B,E,F,I,L,NL') },
  { c: 'EU', n: 'AutoUncle', home: 'https://www.autouncle.de', tier: 'web', alert: 'Suchagent', b: web('autouncle.de') },
  { c: 'EU', n: 'Autohero', home: 'https://www.autohero.com', tier: 'web', b: web('autohero.com') },

  { c: 'DE', n: 'mobile.de', home: 'https://www.mobile.de', tier: 'full', alert: 'Suche speichern', b: mobileDe },
  { c: 'DE', n: 'AutoScout24.de', home: 'https://www.autoscout24.de', tier: 'full', alert: 'Suchauftrag', b: as24('autoscout24.de', 'D') },
  { c: 'DE', n: 'Kleinanzeigen', home: 'https://www.kleinanzeigen.de', tier: 'full', alert: 'Suchauftrag speichern', b: kleinanzeigen },
  { c: 'DE', n: 'heycar', home: 'https://hey.car', tier: 'web', b: web('hey.car') },

  { c: 'AT', n: 'willhaben', home: 'https://www.willhaben.at', tier: 'full', alert: 'Suchagent', b: willhaben },
  { c: 'AT', n: 'AutoScout24.at', home: 'https://www.autoscout24.at', tier: 'full', alert: 'Suchauftrag', b: as24('autoscout24.at', 'A') },
  { c: 'AT', n: 'gebrauchtwagen.at', home: 'https://www.gebrauchtwagen.at', tier: 'web', b: web('gebrauchtwagen.at') },

  { c: 'BE', n: 'AutoScout24.be', home: 'https://www.autoscout24.be', tier: 'full', alert: 'Zoekopdracht opslaan', b: as24('autoscout24.be', 'B', '/nl') },
  { c: 'BE', n: '2dehands', home: 'https://www.2dehands.be', tier: 'part', alert: 'Zoekopdracht opslaan',
    b: nlCars('2dehands.be') },
  { c: 'BE', n: 'Gocar', home: 'https://www.gocar.be', tier: 'web', b: web('gocar.be') },

  { c: 'BG', n: 'mobile.bg', home: 'https://www.mobile.bg', tier: 'part', alert: 'Бележник / известия', b: mobileBg },
  { c: 'BG', n: 'Cars.bg', home: 'https://www.cars.bg', tier: 'web', b: web('cars.bg') },
  { c: 'BG', n: 'OLX.bg', home: 'https://www.olx.bg', tier: 'full', alert: 'Запази търсенето', b: olxBg },

  { c: 'HR', n: 'Njuškalo', home: 'https://www.njuskalo.hr', tier: 'part', alert: 'Spremi pretragu',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://www.njuskalo.hr/auti', { keywords: text(q), 'price[min]': q.pFrom, 'price[max]': q.pTo }) }) },
  { c: 'HR', n: 'Index Oglasi', home: 'https://www.index.hr/oglasi', tier: 'web', b: web('index.hr/oglasi') },

  { c: 'CY', n: 'Bazaraki', home: 'https://www.bazaraki.com', tier: 'web', alert: 'Save search', b: web('bazaraki.com') },

  { c: 'CZ', n: 'Sauto', home: 'https://www.sauto.cz', tier: 'part', alert: 'Hlídat hledání',
    b: q => ({ got: [q.make && 'марка'].filter(Boolean), url: `https://www.sauto.cz/inzerce/osobni${q.make ? '/' + slug(q.make) : ''}` }) },
  { c: 'CZ', n: 'Bazoš.cz', home: 'https://auto.bazos.cz', tier: 'part', alert: 'Hlídací pes', cur: 'CZK',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://auto.bazos.cz/', { hledat: text(q), cenaod: money(q.pFrom, 'CZK'), cenado: money(q.pTo, 'CZK') }) }) },
  { c: 'CZ', n: 'TipCars', home: 'https://www.tipcars.com', tier: 'web', b: web('tipcars.com') },

  { c: 'DK', n: 'Bilbasen', home: 'https://www.bilbasen.dk', tier: 'part', alert: 'Gem søgning',
    b: q => ({ got: [q.make && 'марка'].filter(Boolean), url: `https://www.bilbasen.dk/brugt/bil${q.make ? '/' + slug(q.make) : ''}` }) },
  { c: 'DK', n: 'DBA', home: 'https://www.dba.dk', tier: 'web', b: web('dba.dk') },

  { c: 'EE', n: 'auto24.ee', home: 'https://www.auto24.ee', tier: 'web', b: web('auto24.ee') },

  { c: 'FI', n: 'Nettiauto', home: 'https://www.nettiauto.com', tier: 'part', alert: 'Hakuvahti',
    b: q => ({ got: [q.make && 'марка'].filter(Boolean), url: `https://www.nettiauto.com/${q.make ? slug(q.make) : ''}` }) },
  { c: 'FI', n: 'Tori', home: 'https://www.tori.fi', tier: 'web', b: web('tori.fi') },

  { c: 'FR', n: 'Leboncoin', home: 'https://www.leboncoin.fr', tier: 'full', alert: 'Sauvegarder la recherche',
    b: q => { const F = { petrol: 1, diesel: 2, lpg: 3, electric: 4, hybrid: 6, hybrid_d: 6, phev: 6 }, G = { manual: 1, auto: 2 };
      const r = (a, b) => (a || b) ? `${a || 'min'}-${b || 'max'}` : '';
      return { got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година', q.kmTo && 'км', q.fuel.length && 'гориво', q.gear && 'скорости'].filter(Boolean),
        url: url('https://www.leboncoin.fr/recherche', { category: 2, text: text(q), price: r(q.pFrom, q.pTo),
          regdate: r(q.yFrom, q.yTo), mileage: q.kmTo ? `min-${q.kmTo}` : '', fuel: [...new Set(q.fuel.map(f => F[f]).filter(Boolean))].join(','), gearbox: G[q.gear] }) }; } },
  { c: 'FR', n: 'La Centrale', home: 'https://www.lacentrale.fr', tier: 'full', alert: 'Créer une alerte',
    b: q => ({ got: [q.make && 'марка', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година', q.kmTo && 'км'].filter(Boolean),
      url: url('https://www.lacentrale.fr/listing', { makesModelsCommercialNames: (q.make || '').toUpperCase(),
        priceMin: q.pFrom, priceMax: q.pTo, yearMin: q.yFrom, yearMax: q.yTo, mileageMax: q.kmTo }) }) },
  { c: 'FR', n: 'AutoScout24.fr', home: 'https://www.autoscout24.fr', tier: 'full', alert: 'Sauvegarder', b: as24('autoscout24.fr', 'F') },
  { c: 'FR', n: 'ParuVendu', home: 'https://www.paruvendu.fr', tier: 'web', b: web('paruvendu.fr') },

  { c: 'GR', n: 'Car.gr', home: 'https://www.car.gr', tier: 'web', alert: 'Αποθήκευση αναζήτησης', b: web('car.gr') },

  { c: 'HU', n: 'Használtautó', home: 'https://www.hasznaltauto.hu', tier: 'web', alert: 'Keresés mentése', b: web('hasznaltauto.hu') },
  { c: 'HU', n: 'Jófogás', home: 'https://www.jofogas.hu', tier: 'web', b: web('jofogas.hu') },

  { c: 'IE', n: 'DoneDeal', home: 'https://www.donedeal.ie', tier: 'full', alert: 'Save search',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена', (q.yFrom || q.yTo) && 'година', q.kmTo && 'км'].filter(Boolean),
      url: url('https://www.donedeal.ie/cars', { words: text(q), price_from: q.pFrom, price_to: q.pTo,
        year_from: q.yFrom, year_to: q.yTo, mileage_to: q.kmTo }) }) },
  { c: 'IE', n: 'Carzone', home: 'https://www.carzone.ie', tier: 'web', b: web('carzone.ie') },

  { c: 'IT', n: 'AutoScout24.it', home: 'https://www.autoscout24.it', tier: 'full', alert: 'Salva ricerca', b: as24('autoscout24.it', 'I') },
  { c: 'IT', n: 'Subito', home: 'https://www.subito.it', tier: 'part', alert: 'Salva ricerca',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://www.subito.it/annunci-italia/vendita/auto/', { q: text(q), ps: q.pFrom, pe: q.pTo }) }) },
  { c: 'IT', n: 'Automobile.it', home: 'https://www.automobile.it', tier: 'web', b: web('automobile.it') },

  { c: 'LV', n: 'SS.com', home: 'https://www.ss.com/lv/transport/cars/', tier: 'part',
    b: q => ({ got: [q.make && 'марка'].filter(Boolean), url: `https://www.ss.com/lv/transport/cars/${q.make ? slug(q.make) + '/' : ''}` }) },
  { c: 'LV', n: 'auto24.lv', home: 'https://www.auto24.lv', tier: 'web', b: web('auto24.lv') },

  { c: 'LT', n: 'Autoplius', home: 'https://www.autoplius.lt', tier: 'web', alert: 'Išsaugoti paiešką', b: web('autoplius.lt') },
  { c: 'LT', n: 'Autogidas', home: 'https://www.autogidas.lt', tier: 'web', b: web('autogidas.lt') },

  { c: 'LU', n: 'AutoScout24.lu', home: 'https://www.autoscout24.lu', tier: 'full', alert: 'Sauvegarder', b: as24('autoscout24.lu', 'L') },
  { c: 'LU', n: 'Luxauto', home: 'https://www.luxauto.lu', tier: 'web', b: web('luxauto.lu') },

  { c: 'MT', n: 'MaltaPark', home: 'https://www.maltapark.com', tier: 'web', b: web('maltapark.com') },

  { c: 'NL', n: 'Marktplaats', home: 'https://www.marktplaats.nl', tier: 'part', alert: 'Zoekopdracht opslaan',
    b: nlCars('marktplaats.nl') },
  { c: 'NL', n: 'AutoScout24.nl', home: 'https://www.autoscout24.nl', tier: 'full', alert: 'Zoekopdracht opslaan', b: as24('autoscout24.nl', 'NL') },
  { c: 'NL', n: 'Gaspedaal', home: 'https://www.gaspedaal.nl', tier: 'full', alert: 'Zoekopdracht opslaan',
    b: gaspedaal },

  { c: 'PL', n: 'Otomoto', home: 'https://www.otomoto.pl', tier: 'full', alert: 'Obserwuj wyszukiwanie', cur: 'PLN', b: olxAuto('otomoto.pl', 'osobowe', 'otomoto', 'PLN') },
  { c: 'PL', n: 'OLX.pl', home: 'https://www.olx.pl', tier: 'part', alert: 'Obserwuj wyszukiwanie', cur: 'PLN', b: olx('olx.pl', 'oferty', 'PLN') },

  { c: 'PT', n: 'Standvirtual', home: 'https://www.standvirtual.com', tier: 'full', alert: 'Guardar pesquisa', b: olxAuto('standvirtual.com', 'carros', 'standvirtual') },
  { c: 'PT', n: 'OLX.pt', home: 'https://www.olx.pt', tier: 'part', alert: 'Guardar pesquisa', b: olx('olx.pt', 'ads', 'EUR') },
  { c: 'PT', n: 'CustoJusto', home: 'https://www.custojusto.pt', tier: 'web', b: web('custojusto.pt') },

  { c: 'RO', n: 'Autovit', home: 'https://www.autovit.ro', tier: 'full', alert: 'Salvează căutarea', b: olxAuto('autovit.ro', 'autoturisme', 'autovit') },
  { c: 'RO', n: 'OLX.ro', home: 'https://www.olx.ro', tier: 'part', alert: 'Salvează căutarea', cur: 'RON', b: olx('olx.ro', 'oferte', 'RON') },

  { c: 'SK', n: 'Autobazar.eu', home: 'https://www.autobazar.eu', tier: 'web', b: web('autobazar.eu') },
  { c: 'SK', n: 'Bazoš.sk', home: 'https://auto.bazos.sk', tier: 'part', alert: 'Strážca',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://auto.bazos.sk/', { hledat: text(q), cenaod: q.pFrom, cenado: q.pTo }) }) },

  { c: 'SI', n: 'Avto.net', home: 'https://www.avto.net', tier: 'web', alert: 'Shrani iskanje', b: web('avto.net') },
  { c: 'SI', n: 'Bolha', home: 'https://www.bolha.com', tier: 'web', b: web('bolha.com') },

  { c: 'ES', n: 'Coches.net', home: 'https://www.coches.net', tier: 'web', alert: 'Guardar búsqueda', b: web('coches.net') },
  { c: 'ES', n: 'AutoScout24.es', home: 'https://www.autoscout24.es', tier: 'full', alert: 'Guardar búsqueda', b: as24('autoscout24.es', 'E') },
  { c: 'ES', n: 'Wallapop', home: 'https://es.wallapop.com', tier: 'part', alert: 'Guardar búsqueda',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://es.wallapop.com/app/search', { keywords: text(q), category_ids: 100,
        min_sale_price: q.pFrom, max_sale_price: q.pTo }) }) },
  { c: 'ES', n: 'Milanuncios', home: 'https://www.milanuncios.com', tier: 'part', alert: 'Guardar búsqueda',
    b: q => ({ got: [text(q) && 'марка/модел', (q.pFrom || q.pTo) && 'цена'].filter(Boolean),
      url: url('https://www.milanuncios.com/coches-de-segunda-mano/', { s: text(q), desde: q.pFrom, hasta: q.pTo }) }) },

  { c: 'SE', n: 'Blocket', home: 'https://www.blocket.se', tier: 'web', alert: 'Bevaka sökning', b: web('blocket.se') },
  { c: 'SE', n: 'Bytbil', home: 'https://www.bytbil.com', tier: 'web', b: web('bytbil.com') },

  { c: 'CH', n: 'AutoScout24.ch', home: 'https://www.autoscout24.ch', tier: 'web', alert: 'Suchabo', b: web('autoscout24.ch') },
  { c: 'CH', n: 'Tutti', home: 'https://www.tutti.ch', tier: 'web', alert: 'Suchabo', b: web('tutti.ch') },
  { c: 'CH', n: 'Comparis', home: 'https://www.comparis.ch/carfinder', tier: 'web', b: web('comparis.ch') }
].map((s, i) => ({ ...s, id: slug(s.n) || 'site' + i }));

// Ръчен списък с популярни модели. Служи само за допълване на каталога (catalog.js).
const MODELS = {
  'Alfa Romeo': ['Giulia', 'Giulietta', 'MiTo', 'Stelvio', 'Tonale', '159'],
  'Audi': ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'e-tron', 'Q2', 'Q3', 'Q4 e-tron', 'Q5', 'Q7', 'Q8', 'TT'],
  'BMW': ['1er', '2er', '3er', '4er', '5er', '6er', '7er', 'i3', 'i4', 'iX', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'Z4'],
  'BYD': ['Atto 3', 'Dolphin', 'Seal', 'Seal U'],
  'Citroen': ['Berlingo', 'C1', 'C3', 'C3 Aircross', 'C4', 'C5 Aircross', 'C5 X'],
  'Cupra': ['Born', 'Formentor', 'Leon', 'Ateca'],
  'Dacia': ['Duster', 'Jogger', 'Logan', 'Sandero', 'Spring'],
  'Fiat': ['500', '500X', 'Doblo', 'Panda', 'Punto', 'Tipo'],
  'Ford': ['EcoSport', 'Fiesta', 'Focus', 'Kuga', 'Mondeo', 'Mustang', 'Mustang Mach-E', 'Puma', 'S-Max', 'Transit'],
  'Honda': ['Civic', 'CR-V', 'HR-V', 'Jazz'],
  'Hyundai': ['i10', 'i20', 'i30', 'Ioniq', 'Ioniq 5', 'Kona', 'Santa Fe', 'Tucson'],
  'Jeep': ['Avenger', 'Compass', 'Grand Cherokee', 'Renegade', 'Wrangler'],
  'Kia': ['Ceed', 'EV6', 'Niro', 'Picanto', 'Rio', 'Sorento', 'Sportage', 'Stonic', 'XCeed'],
  'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Evoque', 'Range Rover Sport', 'Range Rover Velar'],
  'Lexus': ['CT', 'ES', 'IS', 'NX', 'RX', 'UX'],
  'Mazda': ['2', '3', '6', 'CX-3', 'CX-30', 'CX-5', 'CX-60', 'MX-5'],
  'Mercedes-Benz': ['A-Klasse', 'B-Klasse', 'C-Klasse', 'CLA', 'CLS', 'E-Klasse', 'EQA', 'EQC', 'G-Klasse', 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'S-Klasse', 'Sprinter', 'V-Klasse', 'Vito'],
  'MG': ['HS', 'MG4', 'MG5', 'ZS'],
  'Mini': ['Cooper', 'Clubman', 'Countryman', 'One'],
  'Mitsubishi': ['ASX', 'Eclipse Cross', 'Outlander', 'Space Star'],
  'Nissan': ['Juke', 'Leaf', 'Micra', 'Navara', 'Qashqai', 'X-Trail'],
  'Opel': ['Astra', 'Corsa', 'Crossland', 'Grandland', 'Insignia', 'Mokka', 'Zafira'],
  'Peugeot': ['107', '108', '2008', '208', '3008', '308', '5008', '508', 'Partner', 'Rifter'],
  'Porsche': ['911', 'Cayenne', 'Macan', 'Panamera', 'Taycan'],
  'Renault': ['Arkana', 'Austral', 'Captur', 'Clio', 'Kadjar', 'Kangoo', 'Megane', 'Scenic', 'Talisman', 'Zoe'],
  'Seat': ['Arona', 'Ateca', 'Ibiza', 'Leon', 'Tarraco'],
  'Skoda': ['Enyaq', 'Fabia', 'Kamiq', 'Karoq', 'Kodiaq', 'Octavia', 'Scala', 'Superb'],
  'Smart': ['fortwo', 'forfour', '#1'],
  'Subaru': ['Forester', 'Impreza', 'Outback', 'XV'],
  'Suzuki': ['Ignis', 'Jimny', 'S-Cross', 'Swift', 'Vitara'],
  'Tesla': ['Model 3', 'Model S', 'Model X', 'Model Y'],
  'Toyota': ['Auris', 'Aygo', 'C-HR', 'Corolla', 'Land Cruiser', 'RAV4', 'Yaris', 'Yaris Cross'],
  'Volkswagen': ['Arteon', 'Caddy', 'Golf', 'ID.3', 'ID.4', 'Passat', 'Polo', 'T-Cross', 'T-Roc', 'Tiguan', 'Touareg', 'Touran', 'Transporter', 'Up'],
  'Volvo': ['EX30', 'S60', 'S90', 'V40', 'V60', 'V90', 'XC40', 'XC60', 'XC90']
};

// Опростени знамена като CSS фон.
const S3 = (a, b, c, dir = '180deg') => `linear-gradient(${dir},${a} 0 33.3%,${b} 33.3% 66.6%,${c} 66.6%)`;
const CROSS = (bg, cr, x = '36%') => `linear-gradient(90deg,transparent calc(${x} - 9%),${cr} calc(${x} - 9%) calc(${x} + 9%),transparent calc(${x} + 9%)),linear-gradient(180deg,${bg} 41%,${cr} 41% 59%,${bg} 59%)`;
const FLAGS = {
  EU: 'radial-gradient(circle,transparent 0 30%,#ffcc00 31% 37%,transparent 38%),#003399',
  AT: S3('#ed2939', '#fff', '#ed2939'), BE: S3('#000', '#fdda24', '#ef3340', '90deg'),
  BG: S3('#fff', '#00966e', '#d62612'), HR: S3('#ff0000', '#fff', '#171796'),
  CY: 'radial-gradient(ellipse 30% 18% at 50% 45%,#d57800 98%,transparent),#fff',
  CZ: 'linear-gradient(135deg,#11457e 0 30%,transparent 30%),linear-gradient(45deg,#11457e 0 30%,transparent 30%),linear-gradient(180deg,#fff 50%,#d7141a 50%)',
  DK: CROSS('#c8102e', '#fff'), EE: S3('#0072ce', '#000', '#fff'), FI: CROSS('#fff', '#002f6c'),
  FR: S3('#002395', '#fff', '#ed2939', '90deg'), DE: S3('#000', '#dd0000', '#ffce00'),
  GR: 'repeating-linear-gradient(180deg,#0d5eaf 0 11.1%,#fff 11.1% 22.2%)', HU: S3('#ce2939', '#fff', '#477050'),
  IE: S3('#169b62', '#fff', '#ff883e', '90deg'), IT: S3('#009246', '#fff', '#ce2b37', '90deg'),
  LV: 'linear-gradient(180deg,#9e3039 40%,#fff 40% 60%,#9e3039 60%)', LT: S3('#fdb913', '#006a44', '#c1272d'),
  LU: S3('#ed2939', '#fff', '#00a1de'), MT: 'linear-gradient(90deg,#fff 50%,#cf142b 50%)',
  NL: S3('#ae1c28', '#fff', '#21468b'), PL: 'linear-gradient(180deg,#fff 50%,#dc143c 50%)',
  PT: 'linear-gradient(90deg,#046a38 40%,#da291c 40%)', RO: S3('#002b7f', '#fcd116', '#ce1126', '90deg'),
  SK: S3('#fff', '#0b4ea2', '#ee1c25'), SI: S3('#fff', '#005da4', '#ed1c24'),
  ES: 'linear-gradient(180deg,#aa151b 25%,#f1bf00 25% 75%,#aa151b 75%)', SE: CROSS('#006aa7', '#fecc00'),
  CH: 'linear-gradient(90deg,transparent 42%,#fff 42% 58%,transparent 58%) center/100% 60% no-repeat,linear-gradient(180deg,transparent 42%,#fff 42% 58%,transparent 58%) center/60% 100% no-repeat,#da291c'
};
