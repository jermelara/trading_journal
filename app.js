(() => {
'use strict';
const KEY = 'pnlly.v1', OUT = ['TP', 'SL', 'BE', 'Other'], $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const r2 = n => Math.round(n * 100) / 100, pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const mk = c => c.y + '-' + pad(c.m + 1);
const cls = n => n > 0 ? 'pos' : n < 0 ? 'neg' : 'flat';
const dcls = n => n > 0 ? 'up' : n < 0 ? 'dn' : 'fl';
const fmtD = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}); };
const validDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = s.split('-').map(Number), dt = new Date(y, m - 1, d); return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d; };

let db = {trades: [], journal: {}, currency: '$'}, view = 'calendar', sel = today(), f = {q: '', o: '', s: 'dd'}, tt, storageBad = false;
let cur = {y: new Date().getFullYear(), m: new Date().getMonth()};

const money = (n, sg) => { n = r2(n); return (n < 0 ? '-' : sg && n > 0 ? '+' : '') + db.currency + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}); };

function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = bad ? 'show bad' : 'show'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 4500); }

function clean(t) {
  if (!t || typeof t !== 'object') return null;
  const sym = String(t.symbol ?? '').trim().toUpperCase(), pnl = Number(t.pnl);
  if (!validDate(String(t.date)) || !sym || !['Long', 'Short'].includes(t.dir) || !OUT.includes(t.outcome) || t.pnl === '' || t.pnl === null || !Number.isFinite(pnl)) return null;
  const n = v => v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : undefined;
  const en = n(t.entry), ex = n(t.exit);
  if (en === undefined || ex === undefined) return null;
  return {id: String(t.id || uid()), date: t.date, symbol: sym, dir: t.dir, outcome: t.outcome, pnl: r2(pnl), setup: String(t.setup || '').trim(), entry: en, exit: ex, notes: String(t.notes || '').trim()};
}

function load() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    if (r && Array.isArray(r.trades)) db = {
      trades: r.trades.map(clean).filter(Boolean),
      journal: r.journal && typeof r.journal === 'object' ? r.journal : {},
      currency: typeof r.currency === 'string' && r.currency ? r.currency : '$'
    };
  } catch (e) { if (!(e instanceof SyntaxError)) storageBad = true; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('Could not save: browser storage is blocked or full. Export a backup.', 1); return false; }
}

function stats(l) {
  const n = l.length, sum = f => r2(l.reduce((a, t) => a + f(t), 0));
  const w = l.filter(t => t.pnl > 0).length, lo = l.filter(t => t.pnl < 0).length, net = sum(t => t.pnl);
  return {n, net, w, lo, be: n - w - lo, gp: sum(t => t.pnl > 0 ? t.pnl : 0), gl: sum(t => t.pnl < 0 ? t.pnl : 0), wr: n ? w / n * 100 : null, avg: n ? net / n : null};
}
function byDay(l) {
  const m = {};
  l.forEach(t => { const o = m[t.date] || (m[t.date] = {net: 0, n: 0, o: {}}); o.net = r2(o.net + t.pnl); o.n++; o.o[t.outcome] = (o.o[t.outcome] || 0) + 1; });
  return m;
}
const kpi = (l, v, c = '', s = '') => `<div class="kpi"><span>${l}</span><b class="${c}">${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
const pct = v => v == null ? '—' : v.toFixed(1) + '%';

function tbl(l, sd) {
  return `<div class="tw"><table><thead><tr>${sd ? '<th>Date</th>' : ''}<th>Symbol</th><th>Side</th><th>Outcome</th><th class="r">P&amp;L</th><th>Details</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${l.map(t => `<tr>${sd ? `<td>${t.date}</td>` : ''}<td><b>${esc(t.symbol)}</b></td><td>${t.dir}</td><td><span class="tag c-${t.outcome}">${t.outcome}</span></td><td class="r ${cls(t.pnl)}">${money(t.pnl, 1)}</td><td class="det">${[t.setup && esc(t.setup), (t.entry != null || t.exit != null) && `${t.entry ?? '?'} → ${t.exit ?? '?'}`, t.notes && esc(t.notes)].filter(Boolean).join(' · ')}</td><td class="act"><button class="btn sm" data-edit="${t.id}" aria-label="Edit ${esc(t.symbol)} trade on ${t.date}">Edit</button><button class="btn sm dng" data-del="${t.id}" aria-label="Delete ${esc(t.symbol)} trade on ${t.date}">Delete</button></td></tr>`).join('')}</tbody></table></div>`;
}

function renderCal() {
  const {y, m} = cur, mt = db.trades.filter(t => t.date.startsWith(mk(cur) + '-')), days = byDay(mt), S = stats(mt);
  const bd = Object.entries(days).filter(([, o]) => o.net > 0).sort((a, b) => b[1].net - a[1].net)[0];
  $('#kpis').innerHTML = kpi('Net P&L', money(S.net, 1), cls(S.net)) + kpi('Win rate', pct(S.wr), '', 'profitable trades ÷ all trades') +
    kpi('Avg P&L per trade', S.avg == null ? '—' : money(S.avg, 1), S.avg == null ? '' : cls(S.avg)) +
    kpi('Best profitable day', bd ? money(bd[1].net, 1) : '—', bd ? 'pos' : '', bd ? fmtD(bd[0]) : 'no profitable day') + kpi('Trades', S.n);
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate(), td = today();
  let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="wd">${d}</div>`).join('');
  for (let i = 0; i < lead; i++) h += '<div class="cell off"></div>';
  for (let d = 1; d <= dim; d++) {
    const ds = mk(cur) + '-' + pad(d), o = days[ds];
    h += `<button class="cell ${o ? dcls(o.net) : 'none'}${ds === td ? ' today' : ''}${ds === sel ? ' sel' : ''}" data-date="${ds}" aria-label="${fmtD(ds)}${o ? `, net ${money(o.net, 1)}, ${o.n} trade${o.n > 1 ? 's' : ''}` : ', no trades'}" aria-pressed="${ds === sel}"><span class="d">${d}</span>${o ? `<span class="p">${money(o.net, 1)}</span><span class="n">${o.n} trade${o.n > 1 ? 's' : ''}</span><span class="chips">${OUT.filter(k => o.o[k]).map(k => `<i class="c-${k}">${o.o[k]} ${k}</i>`).join('')}</span>` : ''}</button>`;
  }
  for (let i = (7 - (lead + dim) % 7) % 7; i > 0; i--) h += '<div class="cell off"></div>';
  $('#cal').innerHTML = h;
  const l = db.trades.filter(t => t.date === sel);
  $('#day').innerHTML = sel ? `<div class="bar"><h2>${fmtD(sel)}</h2><button class="btn pri" data-act="addday">+ Add trade</button></div>` + (l.length ? tbl(l, 0) : '<p class="empty">No trades on this day. Add one to start your log.</p>') : '<p class="empty">Select a day on the calendar to view or add trades.</p>';
}

function renderTrades() {
  const l = db.trades.filter(t => (!f.o || t.outcome === f.o) && (!f.q || [t.symbol, t.setup, t.notes].join(' ').toLowerCase().includes(f.q)));
  const S = {dd: (a, b) => b.date.localeCompare(a.date), da: (a, b) => a.date.localeCompare(b.date), pd: (a, b) => b.pnl - a.pnl, pa: (a, b) => a.pnl - b.pnl, sy: (a, b) => a.symbol.localeCompare(b.symbol)};
  l.sort(S[f.s]);
  $('#tcount').textContent = db.trades.length ? `Showing ${l.length} of ${db.trades.length} trades · net ${money(stats(l).net, 1)}` : '';
  $('#tlist').innerHTML = !db.trades.length ? '<p class="empty">No trades yet. Use “Add trade” to log your first one.</p>' : l.length ? tbl(l, 1) : '<p class="empty">No trades match these filters. Clear the search or choose “All outcomes”.</p>';
}

function renderReports() {
  const S = stats(db.trades);
  $('#rk').innerHTML = kpi('All-time net P&L', money(S.net, 1), cls(S.net)) + kpi('Wins', S.w, 'pos', 'P&L above 0') + kpi('Losses', S.lo, 'neg', 'P&L below 0') + kpi('Break-even', S.be, '', 'P&L exactly 0') +
    kpi('Gross profit', money(S.gp, 1), 'pos') + kpi('Gross loss', money(S.gl, 1), 'neg') + kpi('Win rate', pct(S.wr), '', 'profitable trades ÷ all trades');
  const m = {};
  db.trades.forEach(t => { const o = m[t.symbol] || (m[t.symbol] = {s: t.symbol, n: 0, w: 0, net: 0}); o.n++; o.net = r2(o.net + t.pnl); if (t.pnl > 0) o.w++; });
  const rows = Object.values(m).sort((a, b) => b.net - a.net);
  $('#rs').innerHTML = '<h2>P&amp;L by symbol</h2>' + (rows.length ? `<div class="tw"><table><thead><tr><th>Symbol</th><th class="r">Trades</th><th class="r">Win rate</th><th class="r">Net P&amp;L</th></tr></thead><tbody>${rows.map(o => `<tr><td><b>${esc(o.s)}</b></td><td class="r">${o.n}</td><td class="r">${pct(o.w / o.n * 100)}</td><td class="r ${cls(o.net)}">${money(o.net, 1)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No trades logged yet.</p>') +
    '<p class="mu">Wins, losses and break-even are counted from the sign of each trade’s P&amp;L. These figures only describe what you logged and say nothing about future results.</p>';
}

function show() {
  $$('.view').forEach(v => v.hidden = v.id !== 'v-' + view);
  $$('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false'));
  $$('.ml').forEach(e => e.textContent = new Date(cur.y, cur.m, 1).toLocaleDateString('en-US', {month: 'long', year: 'numeric'}));
  if (view === 'calendar') renderCal();
  else if (view === 'trades') renderTrades();
  else if (view === 'journal') { $('#jt').value = db.journal[mk(cur)] || ''; $('#jst').textContent = 'Notes save automatically in this browser.'; }
  else if (view === 'reports') renderReports();
  else $('#cur').value = db.currency;
}
const go = v => { view = v; show(); window.scrollTo(0, 0); };

const defDate = () => sel && sel.startsWith(mk(cur) + '-') ? sel : mk(cur) === today().slice(0, 7) ? today() : mk(cur) + '-01';
function openForm(t, date) {
  const v = t || {date: date || defDate(), symbol: '', dir: 'Long', outcome: 'TP', pnl: '', setup: '', entry: '', exit: '', notes: ''};
  $('#tf').dataset.id = t ? t.id : '';
  $('#dt').textContent = t ? 'Edit trade' : 'Add trade';
  $('#ferr').textContent = '';
  $('#f-date').value = v.date; $('#f-symbol').value = v.symbol; $('#f-dir').value = v.dir; $('#f-out').value = v.outcome;
  $('#f-pnl').value = v.pnl; $('#f-setup').value = v.setup; $('#f-entry').value = v.entry ?? ''; $('#f-exit').value = v.exit ?? ''; $('#f-notes').value = v.notes;
  $('#dlg').showModal(); $('#f-symbol').focus();
}

$('#tf').addEventListener('submit', e => {
  e.preventDefault();
  const raw = {id: $('#tf').dataset.id, date: $('#f-date').value, symbol: $('#f-symbol').value, dir: $('#f-dir').value, outcome: $('#f-out').value, pnl: $('#f-pnl').value.trim(), setup: $('#f-setup').value, entry: $('#f-entry').value.trim(), exit: $('#f-exit').value.trim(), notes: $('#f-notes').value};
  const err = !validDate(raw.date) ? 'Choose a valid date.' : !raw.symbol.trim() ? 'Enter a symbol or market.' : raw.pnl === '' || !Number.isFinite(Number(raw.pnl)) ? 'Enter the profit or loss amount (use a negative number for a loss).' : null;
  if (err) { $('#ferr').textContent = err; return; }
  const t = clean(raw);
  if (!t) { $('#ferr').textContent = 'Entry and exit prices must be numbers, or left empty.'; return; }
  const i = db.trades.findIndex(x => x.id === raw.id);
  if (i >= 0) db.trades[i] = t; else db.trades.push(t);
  const ok = save();
  $('#dlg').close();
  if (view === 'calendar') { const [y, m] = t.date.split('-').map(Number); cur = {y, m: m - 1}; sel = t.date; }
  show(); if (ok) toast('Trade saved.');
});
$('#fc').onclick = () => $('#dlg').close();

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act;
  if (b.dataset.view) return go(b.dataset.view);
  if (a === 'prev' || a === 'next') { cur.m += a === 'next' ? 1 : -1; if (cur.m < 0) { cur.m = 11; cur.y--; } if (cur.m > 11) { cur.m = 0; cur.y++; } sel = null; show(); }
  else if (a === 'today') { const n = new Date(); cur = {y: n.getFullYear(), m: n.getMonth()}; sel = today(); show(); }
  else if (a === 'add') openForm(null);
  else if (a === 'addday') openForm(null, sel);
  else if (b.dataset.date) { sel = b.dataset.date; renderCal(); const c = $(`[data-date="${sel}"]`); if (c) c.focus(); }
  else if (b.dataset.edit) { const t = db.trades.find(x => x.id === b.dataset.edit); if (t) openForm(t); }
  else if (b.dataset.del) {
    const t = db.trades.find(x => x.id === b.dataset.del);
    if (t && confirm(`Delete this ${t.symbol} trade from ${t.date}? This cannot be undone.`)) { db.trades = db.trades.filter(x => x.id !== t.id); const ok = save(); show(); if (ok) toast('Trade deleted.'); }
  }
});

$('#q').oninput = e => { f.q = e.target.value.trim().toLowerCase(); renderTrades(); };
$('#fo').onchange = e => { f.o = e.target.value; renderTrades(); };
$('#fs').onchange = e => { f.s = e.target.value; renderTrades(); };

$('#jt').addEventListener('input', e => {
  const k = mk(cur), v = e.target.value;
  if (v.trim()) db.journal[k] = v; else delete db.journal[k];
  if (save()) $('#jst').textContent = 'Saved locally at ' + new Date().toLocaleTimeString();
});

$('#savecur').onclick = () => {
  const v = $('#cur').value.trim();
  if (!v || v.length > 4) return toast('Enter a currency symbol of 1–4 characters.', 1);
  db.currency = v; if (save()) toast('Currency symbol saved.');
};

$('#exp').onclick = () => {
  const blob = new Blob([JSON.stringify({app: 'pnlly', version: 1, exported: new Date().toISOString(), ...db}, null, 2)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pnlly-backup-' + today() + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup downloaded.');
};

$('#impb').onclick = () => $('#imp').click();
$('#imp').onchange = e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.size > 10e6) return toast('That file is too large to be a pnll y backup.', 1);
  const r = new FileReader();
  r.onerror = () => toast('Could not read that file.', 1);
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || d.app !== 'pnlly' || !Array.isArray(d.trades)) throw Error('this is not a pnll y backup file.');
      const tr = d.trades.map((t, i) => { const c = clean(t); if (!c) throw Error('trade #' + (i + 1) + ' is invalid.'); return c; });
      const seen = new Set(); tr.forEach(t => { if (seen.has(t.id)) t.id = uid(); seen.add(t.id); });
      const j = {};
      if (d.journal !== undefined) {
        if (!d.journal || typeof d.journal !== 'object' || Array.isArray(d.journal)) throw Error('the journal section is invalid.');
        for (const [k, v] of Object.entries(d.journal)) { if (!/^\d{4}-\d{2}$/.test(k) || typeof v !== 'string') throw Error('journal entry "' + k + '" is invalid.'); j[k] = v; }
      }
      const cu = typeof d.currency === 'string' && d.currency.trim() && d.currency.length <= 4 ? d.currency : db.currency;
      if (!confirm(`Import ${tr.length} trade${tr.length === 1 ? '' : 's'}? This replaces all current data in this browser.`)) return;
      db = {trades: tr, journal: j, currency: cu};
      const ok = save(); show(); if (ok) toast('Backup imported.');
    } catch (x) { toast('Import failed: ' + (x instanceof SyntaxError ? 'the file is not valid JSON.' : x.message), 1); }
  };
  r.readAsText(file);
};

$('#clr').onclick = () => {
  if (confirm('Delete ALL trades and journal notes from this browser? This cannot be undone.') && prompt('Type DELETE to confirm') === 'DELETE') {
    db = {trades: [], journal: {}, currency: '$'};
    try { localStorage.removeItem(KEY); } catch (e) {}
    show(); toast('All data cleared.');
  }
};

load(); show();
if (storageBad) toast('Browser storage is blocked, so nothing will persist. Export backups often.', 1);
})();
