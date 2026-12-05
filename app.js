(() => {
'use strict';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const pad = n => String(n).padStart(2, '0');
const keyOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const todayKey = () => { const d = new Date(); return keyOf(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return { y, m, d }; };
const longDate = k => { const { y, m, d } = parseKey(k); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const bdt = n => '৳' + fmt(n);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const daysIn = (y, m) => new Date(y, m, 0).getDate();

/* ---------- toast ---------- */
function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'success' ? '' : type);
  el.textContent = (type === 'success' ? '✅ ' : type === 'error' ? '❌ ' : '⚠️ ') + msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

/* ---------- storage (localStorage + optional Firebase Firestore) ---------- */
const LS_KEY = c => 'e152_' + c + '_v1';
const state = { targets: {}, reports: {} };
for (const c of Object.keys(state)) {
  try { state[c] = JSON.parse(localStorage.getItem(LS_KEY(c)) || '{}'); } catch { state[c] = {}; }
}
const persist = c => { try { localStorage.setItem(LS_KEY(c), JSON.stringify(state[c])); } catch (e) { toast('ফোনের স্টোরেজ ফুল বা বন্ধ', 'error'); } };
let cloud = false;

function setSync(mode) {
  const b = $('#syncBadge');
  b.className = 'sync ' + (mode === 'cloud' ? 'cloud' : mode === 'error' ? 'error' : '');
  b.textContent = mode === 'cloud' ? '☁ Synced' : mode === 'error' ? 'Offline' : 'Local';
}

async function initCloud() {
  if (!window.SHEET_URL) { setSync('local'); return; }
  cloud = true;
  try { await pull(); setSync('cloud'); route(); }
  catch (e) { console.error(e); setSync('error'); }
}

async function post(c, id, data) {
  const r = await fetch(window.SHEET_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ col: c, id, data })
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
}

async function pull() {
  const r = await fetch(window.SHEET_URL);
  const remote = await r.json();
  if (remote.error) throw new Error(remote.error);
  for (const c of Object.keys(state)) {
    const rem = remote[c] || {}, local = state[c];
    for (const k of new Set([...Object.keys(rem), ...Object.keys(local)])) {
      const a = rem[k], l = local[k];
      if (a && (!l || (Number(a.updatedAt) || 0) >= (l.updatedAt || 0))) local[k] = a;
      else if (l) await post(c, k, l); // শিটে নেই বা লোকাল নতুন → শিটে পাঠান
    }
    persist(c);
  }
}

function put(c, key, obj) {
  obj.updatedAt = Date.now();
  state[c][key] = obj;
  persist(c);
  if (cloud) post(c, key, obj).then(() => setSync('cloud')).catch(() => setSync('error'));
}

const getTarget = k => { const t = state.targets[k]; return t && !t.deleted ? t : null; };

/* ---------- router / drawer ---------- */
const TITLES = { home: 'E152', sales: 'Sales Report', target: 'Monthly Target' };
const openDrawer = () => { $('#drawer').classList.add('open'); $('#overlay').classList.add('show'); };
const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#overlay').classList.remove('show'); };
$('#menuBtn').onclick = openDrawer;
$('#overlay').onclick = closeDrawer;

function route() {
  const h = (location.hash || '#home').slice(1);
  const p = TITLES[h] ? h : 'home';
  $$('.page').forEach(s => { s.hidden = s.id !== 'page-' + p; });
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === p));
  $('#pageTitle').textContent = TITLES[p];
  closeDrawer();
  if (p === 'home') renderHome();
  if (p === 'target') renderTarget();
  if (p === 'sales') initSales();
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

/* ---------- home ---------- */
function renderHome() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, today = now.getDate();
  $('#homeMonthTitle').textContent = `${MONTHS[m - 1]} ${y}`;
  let mt = 0, tt = 0, ts = 0;
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = keyOf(y, m, d), t = getTarget(k);
    if (t) { mt += t.sales || 0; if (d <= today) tt += t.sales || 0; }
    if (d <= today && state.reports[k]) ts += state.reports[k].sales || 0;
  }
  $('#hMonthTarget').textContent = mt ? bdt(mt) : '–';
  $('#hTillTarget').textContent = tt ? bdt(tt) : '–';
  $('#hTillSales').textContent = ts ? bdt(ts) : '–';
  $('#hTillAch').textContent = tt > 0 ? (ts / tt * 100).toFixed(2) + '%' : 'N/A';
}

/* ---------- monthly target ---------- */
function initTargetControls() {
  const now = new Date();
  $('#tMonth').innerHTML = MONTHS.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
  let yo = '';
  for (let y = now.getFullYear() - 1; y <= now.getFullYear() + 3; y++) yo += `<option value="${y}">${y}</option>`;
  $('#tYear').innerHTML = yo;
  $('#tMonth').value = now.getMonth() + 1;
  $('#tYear').value = now.getFullYear();
  $('#tMonth').onchange = $('#tYear').onchange = renderTarget;
}

function renderTarget() {
  const m = +$('#tMonth').value, y = +$('#tYear').value, n = daysIn(y, m);
  let html = '', opts = '';
  for (let d = 1; d <= n; d++) {
    const k = keyOf(y, m, d), t = getTarget(k), wd = new Date(y, m - 1, d).getDay();
    html += `<tr class="${wd === 5 ? 'fri' : ''}" data-d="${d}">
      <td>${MONTHS[m - 1]} ${d}, ${y}<br><small style="font-weight:500;color:#888">${DAYS[wd]}</small></td>
      <td><input class="ts" type="number" inputmode="numeric" min="0" value="${t ? t.sales : ''}"></td>
      <td><input class="tf" type="number" inputmode="numeric" min="0" value="${t ? t.ff : ''}"></td>
      <td><input class="tb" type="number" inputmode="numeric" min="0" value="${t ? t.basket : ''}"></td></tr>`;
    opts += `<option value="${d}">${d}</option>`;
  }
  $('#tBody').innerHTML = html;
  $('#fillFrom').max = n;
  if (!$('#fillFrom').value || +$('#fillFrom').value > n) $('#fillFrom').value = 1;
  $$('#tBody input').forEach(i => i.addEventListener('input', updateSummary));
  updateSummary();
}

function updateSummary() {
  let s = 0, days = 0, f = 0, fc = 0, b = 0, bc = 0;
  $$('#tBody tr').forEach(tr => {
    const sv = num($('.ts', tr).value), fv = num($('.tf', tr).value), bv = num($('.tb', tr).value);
    if (sv > 0) { s += sv; days++; }
    if (fv > 0) { f += fv; fc++; }
    if (bv > 0) { b += bv; bc++; }
  });
  $('#sumSales').textContent = bdt(s);
  $('#sumDays').textContent = days;
  $('#sumFF').textContent = fc ? fmt(Math.round(f / fc)) : '0';
  $('#sumBasket').textContent = bc ? fmt(Math.round(b / bc)) : '0';
}

$('#fillBtn').onclick = () => {
  const n = daysIn(+$('#tYear').value, +$('#tMonth').value), from = parseInt($('#fillFrom').value, 10);
  if (!(from >= 1 && from <= n)) return toast(`তারিখ ১ থেকে ${n}-এর মধ্যে লিখুন`, 'error');
  const vals = { ts: num($('#fillSales').value), tf: num($('#fillFF').value), tb: num($('#fillBasket').value) };
  if (vals.ts === null && vals.tf === null && vals.tb === null) return toast('Sales, FF বা Basket অন্তত একটি লিখুন', 'error');
  if (Object.values(vals).some(v => v !== null && v < 0)) return toast('ঋণাত্মক সংখ্যা দেওয়া যাবে না', 'error');
  $$('#tBody tr').forEach(tr => {
    if (+tr.dataset.d < from) return;
    for (const c of Object.keys(vals)) if (vals[c] !== null) $('.' + c, tr).value = vals[c];
  });
  updateSummary();
  toast(`${from} তারিখ থেকে মাসের শেষ পর্যন্ত বসানো হয়েছে — Save Targets চাপুন`, 'warn');
};

$('#saveTargets').onclick = () => {
  const m = +$('#tMonth').value, y = +$('#tYear').value;
  let saved = 0, bad = false;
  const batch = [];
  $$('#tBody tr').forEach(tr => {
    const d = +tr.dataset.d, k = keyOf(y, m, d);
    const s = num($('.ts', tr).value), f = num($('.tf', tr).value), b = num($('.tb', tr).value);
    if ([s, f, b].some(v => v !== null && v < 0)) bad = true;
    batch.push({ k, s, f, b });
  });
  if (bad) return toast('ঋণাত্মক সংখ্যা দেওয়া যাবে না', 'error');
  for (const { k, s, f, b } of batch) {
    const old = getTarget(k);
    if (s === null && f === null && b === null) {
      if (old) { put('targets', k, { deleted: true }); saved++; }
      continue;
    }
    const obj = { sales: s || 0, ff: f || 0, basket: b || 0 };
    if (old && old.sales === obj.sales && old.ff === obj.ff && old.basket === obj.basket) continue;
    put('targets', k, obj); saved++;
  }
  toast(saved ? `${MONTHS[m - 1]} ${y}-এর টার্গেট সংরক্ষিত হয়েছে (${saved} দিন আপডেট)` : 'কোনো পরিবর্তন নেই', saved ? 'success' : 'warn');
};

/* ---------- calculations ---------- */
const pct = (a, t) => (t > 0 ? (a / t * 100).toFixed(2) : null);

function calc(dateKey, actual) {
  const { y, m, d } = parseKey(dateKey);
  const t = getTarget(dateKey) || { sales: 0, ff: 0, basket: 0 };
  let tillT = 0, tillS = 0, missT = 0, missR = 0;
  for (let i = 1; i <= d; i++) {
    const k = keyOf(y, m, i), tt = getTarget(k);
    if (tt && tt.sales > 0) tillT += tt.sales; else if (i < d) missT++;
    if (k === dateKey) tillS += actual.sales;
    else if (state.reports[k]) tillS += state.reports[k].sales || 0;
    else missR++;
  }
  return {
    dateKey, actual, target: t, tillT, tillS, missT, missR,
    ach: { sales: pct(actual.sales, t.sales), ff: pct(actual.ff, t.ff), basket: pct(actual.basket, t.basket), till: pct(tillS, tillT) }
  };
}

const COMPACT = false; // true করলে রিপোর্টে লাইনগুলোর মাঝে ফাঁকা লাইন কমবে
function buildText(c) {
  const A = v => (v === null ? 'N/A' : v + '%');
  const T = v => (v > 0 ? fmt(v) : 'N/A');
  const { target: t, actual: a, ach } = c;
  const lines = [
    'Dear Sir,', '',
    'Sales Report E152 – Chachra Check Post, Jashore', '',
    'Date: ' + longDate(c.dateKey), '',
    'Sales Target: ' + T(t.sales), 'Actual Sale: ' + fmt(a.sales), 'Ach: ' + A(ach.sales), '',
    'FF Target: ' + T(t.ff), 'FF Actual: ' + fmt(a.ff), 'Ach: ' + A(ach.ff), '',
    'Basket Target: ' + T(t.basket), 'Actual Basket: ' + fmt(a.basket), 'Ach: ' + A(ach.basket), '',
    'Till Date Target: ' + T(c.tillT), 'Till Date Sales: ' + fmt(c.tillS), 'Ach: ' + A(ach.till), '',
    'Regards,', '', 'Shohel Rana'
  ];
  return COMPACT ? lines.join('\n') : lines.filter((l, i) => l !== '' || false).join('\n\n');
}

/* ---------- sales report ---------- */
let current = null;

function initSales() {
  const r = $('#rDate');
  r.max = todayKey();
  if (!r.value) r.value = todayKey();
  renderHistory();
}

function loadSaved(show) {
  const k = $('#rDate').value, rep = state.reports[k], info = $('#rInfo');
  if (rep) {
    $('#rSales').value = rep.sales; $('#rFF').value = rep.ff; $('#rBasket').value = rep.basket;
    info.hidden = false; info.textContent = `ℹ️ ${longDate(k)}-এর সংরক্ষিত রিপোর্ট লোড হয়েছে। এডিট করে আবার Submit → Save করুন।`;
    if (show) showResult(calc(k, { sales: rep.sales, ff: rep.ff, basket: rep.basket }));
  } else { info.hidden = true; }
}
$('#rDate').addEventListener('change', () => { $('#result').hidden = true; loadSaved(false); });

$('#salesForm').addEventListener('submit', e => {
  e.preventDefault();
  const k = $('#rDate').value;
  const s = num($('#rSales').value), f = num($('#rFF').value), b = num($('#rBasket').value);
  if (!k) return toast('তারিখ নির্বাচন করুন', 'error');
  if (k > todayKey()) return toast('ভবিষ্যতের তারিখের রিপোর্ট দেওয়া যাবে না', 'error');
  if (s === null || f === null || b === null) return toast('Sales, Footfall ও Basket — তিনটিই দিন', 'error');
  if (s < 0 || f < 0 || b < 0) return toast('ঋণাত্মক সংখ্যা দেওয়া যাবে না', 'error');
  showResult(calc(k, { sales: s, ff: f, basket: b }));
  toast('রিপোর্ট তৈরি হয়েছে — Save Report চাপতে ভুলবেন না', 'warn');
});

function showResult(c) {
  current = c;
  const w = [];
  const t = c.target;
  if (!(t.sales > 0)) w.push('এই তারিখের Sales Target দেওয়া নেই বা শূন্য — Sales Achievement হিসাব করা যায়নি।');
  if (!(t.ff > 0)) w.push('এই তারিখের FF Target দেওয়া নেই বা শূন্য — FF Achievement হিসাব করা যায়নি।');
  if (!(t.basket > 0)) w.push('এই তারিখের Basket Target দেওয়া নেই বা শূন্য — Basket Achievement হিসাব করা যায়নি।');
  if (c.missT > 0) w.push(`মাসের আগের ${c.missT} দিনের Sales Target দেওয়া নেই — Till Date Target কম আসতে পারে।`);
  if (!(c.tillT > 0)) w.push('Till Date Target শূন্য — Till Date Achievement হিসাব করা যায়নি। আগে Monthly Target এন্ট্রি করুন।');
  if (c.missR > 0) w.push(`মাসের আগের ${c.missR} দিনের রিপোর্ট সংরক্ষিত নেই — Till Date Sales-এ ধরা হয়নি।`);
  $('#warnings').innerHTML = w.map(x => `<div class="notice warn">⚠️ ${esc(x)}</div>`).join('');

  const tiles = [
    ['Sales', c.ach.sales, `${bdt(c.actual.sales)} / ${t.sales > 0 ? bdt(t.sales) : 'N/A'}`],
    ['Footfall', c.ach.ff, `${fmt(c.actual.ff)} / ${t.ff > 0 ? fmt(t.ff) : 'N/A'}`],
    ['Basket', c.ach.basket, `${fmt(c.actual.basket)} / ${t.basket > 0 ? fmt(t.basket) : 'N/A'}`],
    ['Till Date', c.ach.till, `${bdt(c.tillS)} / ${c.tillT > 0 ? bdt(c.tillT) : 'N/A'}`]
  ];
  $('#achGrid').innerHTML = tiles.map(([n, p, sub]) => {
    const cls = p === null ? '' : p >= 100 ? '' : p >= 80 ? 'mid' : 'low';
    return `<div class="ach"><div class="ach-top"><span>${n}</span><span>${p === null ? 'N/A' : p + '%'}</span></div>
      <div class="bar"><i class="${cls}" style="width:${p === null ? 0 : Math.min(100, p)}%"></i></div><small>${sub}</small></div>`;
  }).join('');

  $('#reportText').textContent = buildText(c);
  $('#result').hidden = false;
  setTimeout(() => $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { }
    ta.remove(); return ok;
  }
}

$('#copyBtn').onclick = async () => {
  if (!current) return;
  (await copyText(buildText(current))) ? toast('রিপোর্ট কপি হয়েছে') : toast('কপি করা যায়নি', 'error');
};
$('#waBtn').onclick = () => {
  if (!current) return;
  window.open('https://wa.me/?text=' + encodeURIComponent(buildText(current)), '_blank');
};
$('#editBtn').onclick = () => {
  $('#result').hidden = true;
  $('#salesForm').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => $('#rSales').focus(), 350);
};
$('#saveBtn').onclick = () => {
  if (!current) return;
  const c = current, old = state.reports[c.dateKey];
  put('reports', c.dateKey, {
    date: c.dateKey, sales: c.actual.sales, ff: c.actual.ff, basket: c.actual.basket,
    salesTarget: c.target.sales, ffTarget: c.target.ff, basketTarget: c.target.basket,
    text: buildText(c), createdAt: old ? old.createdAt : Date.now()
  });
  toast(old ? `${longDate(c.dateKey)}-এর রিপোর্ট আপডেট হয়েছে` : `${longDate(c.dateKey)}-এর রিপোর্ট সংরক্ষিত হয়েছে`);
  renderHistory();
};

function renderHistory() {
  const keys = Object.keys(state.reports).sort().reverse().slice(0, 60);
  const box = $('#history');
  if (!keys.length) { box.innerHTML = '<div class="empty">এখনো কোনো রিপোর্ট সংরক্ষিত নেই</div>'; return; }
  box.innerHTML = keys.map(k => {
    const r = state.reports[k], p = pct(r.sales, (getTarget(k) || {}).sales);
    return `<div class="h-item" data-k="${k}"><div><b>${longDate(k)}</b>
      <small>${bdt(r.sales)} · FF ${fmt(r.ff)} · Basket ${fmt(r.basket)}</small></div>
      <span class="h-pill">${p === null ? 'N/A' : p + '%'}</span></div>`;
  }).join('');
  $$('.h-item', box).forEach(el => el.onclick = () => {
    $('#rDate').value = el.dataset.k;
    loadSaved(true);
  });
}

/* ---------- PWA ---------- */
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
$('#installBtn').onclick = async () => {
  if (!deferred) return;
  deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true;
};
window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('অ্যাপ ইনস্টল হয়েছে'); });
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* ---------- start ---------- */
initTargetControls();
setSync('local');
route();
initCloud();
})();
