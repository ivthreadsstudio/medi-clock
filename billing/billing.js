const { MEDS, AMTS, SLOTS, FOOD, byId, esc, frac, amount, qty, encode, pack, icon, store, ymd } = MC;
const $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const rs = n => 'Rs ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let sales = MC.online ? [] : store.get('sales', []), shop = 'Sample Pharmacy', NAV = [['new', 'New bill'], ['today', 'Today'], ['stock', 'Stock']];
let view = 'new', cart, who, disc, matched, bill, request, find = '';
const fresh = () => { cart = []; who = ''; disc = 0; matched = new Set(); bill = null; find = ''; request = crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)); };
fresh();
const unit = (m, n) => m.bottle ? (n > 1 ? 'bottles' : 'bottle') : m.form + (n > 1 ? 's' : '');
const sums = () => { const sub = cart.reduce((a, i) => a + qty(i) * byId(i.id).price, 0), d = Math.round(sub * disc) / 100; return { sub, d, total: sub - d }; };
const line = i => `${amount(byId(i.id), i.amt)}, ${i.slots.map(s => SLOTS[s][0].toLowerCase()).join(' + ')}, ${FOOD[i.food][0].toLowerCase()}, ${i.days} day${i.days > 1 ? 's' : ''}`;

function render() {
  $('#nav').innerHTML = NAV.map(([k, t]) =>
    `<button data-go="${k}" ${k === view || (k === 'new' && ['check', 'done'].includes(view)) ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  main.innerHTML = VIEWS[view]();
  if (view === 'new') { list(); totals(); }
  if (view === 'stock') stockList();
}
const VIEWS = {
  new: () => `<div class="two"><section><h1 style="margin-bottom:12px">Which medicine?</h1>
    <input class="search" id="q" type="search" placeholder="Type a brand or medicine name" aria-label="Search medicine" value="${esc(find)}"><div class="grid" id="grid"></div></section>
    <aside class="panel side"><h2>This bill</h2>${cart.map((i, n) => { const m = byId(i.id); return `<div class="row"><div>${pack(m)}</div><div><b>${m.name} ${m.mg}</b><div class="sub">${m.co}<br>${line(i)}</div>
      <button class="lnk" data-edit="${n}">Change</button><button class="lnk" data-del="${n}">Remove</button></div><div class="num"><b>${rs(qty(i) * m.price)}</b><div class="sub">${qty(i)} × ${m.price}</div></div></div>`; }).join('') || '<p class="sub" style="margin:10px 0">Pick a medicine to start.</p>'}
    ${twins()}<label class="f">Patient name (${MC.online ? 'printed only, never sent online' : 'optional'})<input id="who" maxlength="60" autocomplete="off" value="${esc(who)}"></label>
    <label class="f">Discount %<input id="disc" type="number" min="0" max="100" step="1" value="${disc}"></label><div id="tot"></div>
    <button class="btn wide" data-go="check" ${cart.length ? '' : 'disabled'}>Next: check the packets</button></aside></div>`,
  check: () => `<h1>Check before giving</h1><p class="sub">Hold each real packet beside its picture. Tick it when the name and strength match.</p>
    ${cart.map((i, n) => { const m = byId(i.id), l = MC.lookalike(m); return `<div class="chk"><div>${pack(m)}</div><div><div class="give">Give ${qty(i)} ${unit(m, qty(i))} of ${m.name} ${m.mg}</div><div>Made by ${m.co}</div><div>${line(i)}</div><div class="sub">Take from ${takeFrom(i.id, qty(i), i.days).map(b => `batch ${b.no} (${b.qty}, expires ${expTxt(b.exp)})`).join(', then ')}</div>
      ${l ? `<p class="warn" style="margin-top:10px">Looks almost the same as ${l.name} ${l.mg}. Read the strength again.</p>` : ''}
      <label class="match"><input type="checkbox" data-match="${n}" ${matched.has(n) ? 'checked' : ''}>The packet matches: ${m.name} ${m.mg}</label></div></div>`; }).join('')}
    <div class="foot"><button class="btn alt" data-go="new">Back</button><button class="btn" id="finish" ${matched.size === cart.length ? '' : 'disabled'}>Make the bill and QR</button></div>`,
  done: () => `<div class="done"><section class="panel"><h1>${esc(shop)}</h1><p class="sub">Sample bill, not a valid tax bill</p>
    <p style="margin-top:8px">Bill ${bill.no} &nbsp; ${bill.date} ${bill.time}${bill.who ? `<br>Patient: <b>${esc(bill.who)}</b>` : ''}</p>
    <table><thead><tr><th>Medicine</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${bill.items.map(i => { const m = byId(i.id), q = qty(i); return `<tr><td><b>${m.name} ${m.mg}</b><br><span class="sub">${m.gen}, ${m.co}</span></td><td class="num">${q}</td><td class="num">${i.price ?? m.price}</td><td class="num">${rs(q * (i.price ?? m.price))}</td></tr>`; }).join('')}</tbody></table>
    ${bill.d ? `<div class="tot"><span>Subtotal</span><span>${rs(bill.sub)}</span></div><div class="tot"><span>Discount ${bill.disc}%</span><span>${rs(bill.d)}</span></div>` : ''}<div class="tot big"><span>Total</span><span>${rs(bill.total)}</span></div>
    <h2 style="margin-top:22px">When to take it</h2><table><thead><tr><th>Medicine</th>${SLOTS.map(s => `<th class="c">${s[0]}<br>${s[1]}</th>`).join('')}<th>Food</th><th class="num">Days</th></tr></thead><tbody>${bill.items.map(i => { const m = byId(i.id); return `<tr><td><b>${m.name} ${m.mg}</b></td>${SLOTS.map((_, s) => `<td class="c">${i.slots.includes(s) ? '<b>' + frac(i.amt) + (m.bottle ? ' ml' : '') + '</b>' : '–'}</td>`).join('')}<td>${FOOD[i.food][0]}<br>${FOOD[i.food][1]}</td><td class="num">${i.days}</td></tr>`; }).join('')}</tbody></table></section>
    <aside class="panel scan"><h2>Scan for your medicine times</h2><p>औषधि खाने समयको लागि स्क्यान गर्नुहोस्</p><div class="qr">${qr(link())}</div>
      <div class="noprint">${reach() ? '' : '<p class="warn">This QR works only on this computer until the app is put online.</p>'}
      ${addedHere(bill)}<button class="btn wide" id="send">Open in the patient app</button><button class="btn alt wide" id="print">Print bill and QR</button><button class="btn alt wide" id="again">Start a new bill</button></div></aside></div>`,
  today: () => { const t = sales.filter(s => s.date === ymd(new Date())); return `<section class="panel"><h1>Today</h1><div class="kpi"><div><b>${rs(t.reduce((a, s) => a + s.total, 0))}</b>Sales</div><div><b>${t.length}</b>Bills</div></div>
    ${t.length ? `<table><thead><tr><th>Bill</th><th>Time</th><th>Medicines</th><th class="num">Total</th></tr></thead><tbody>${[...t].reverse().map(s => `<tr><td>${s.no}</td><td>${s.time}</td><td>${s.items.map(i => byId(i.id).name + ' ' + byId(i.id).mg).join(', ')}</td><td class="num">${rs(s.total)}</td></tr>`).join('')}</tbody></table>` : '<p>No bills yet today.</p>'}</section>`; },
  stock: () => stockView()
};
function twins() {
  const g = cart.map(i => MC.norm(byId(i.id).gen)), n = g.findIndex((x, k) => g.indexOf(x) !== k);
  return n >= 0 ? `<p class="warn" style="margin-top:12px">Two medicines with ${byId(cart[n].id).gen} are on this bill. Is that right?</p>` : '';
}
function list() {
  const q = find.trim().toLowerCase(), r = MC.all().filter(m => sellable(m) && (m.name + ' ' + m.mg + ' ' + m.gen + ' ' + m.co).toLowerCase().includes(q));
  $('#grid').innerHTML = r.map(m => { const inCart = cart.some(i => i.id === m.id); return `<button class="med" data-med="${m.id}">${pack(m)}<b>${m.name} ${m.mg}</b><span>${m.gen}<br>${m.co}<br>${inCart ? 'On this bill' : left(m.id) ? left(m.id) + ' left' : 'Out of stock'}</span></button>`; }).join('') || (MC.online && !MC.all().some(sellable) ? '<p>Your shop is empty. Open Stock to add medicines.</p>' : '<p>No medicine with that name.</p>');
}
function totals() { const s = sums(); $('#tot').innerHTML = `<div class="tot big" style="margin-top:14px"><span>Total</span><span>${rs(s.total)}</span></div>`; }

// Dose card. Nothing is chosen in advance: the pharmacist decides every dose.
function dose(id, n, keep) {
  const m = byId(id), i = keep || cart[n], others = MC.all().filter(x => sellable(x) && MC.same(m, x));
  const opt = (type, name, v, t, on, c = '') => `<label class="opt ${c}"><input type="${type}" name="${name}" value="${v}" ${on ? 'checked' : ''}><span>${t}</span></label>`;
  dlg.innerHTML = `<form id="df"><div class="dh"><div>${pack(m)}</div><div><h2 id="dlgT">${m.name} ${m.mg}</h2><p class="sub">${m.gen}. Made by ${m.co}. ${rs(m.price)} each, ${left(id)} left.</p><p class="sub">${m.use[0]}</p>${others.length ? `<button type="button" class="lnk" id="cmp" aria-expanded="false">Same medicine, other companies (${others.length})</button>` : ''}</div></div>${others.length ? compare(m, others, n) : ''}
    <fieldset><legend>How much each time?</legend><div class="opts">${AMTS[m.form].map(a => opt('radio', 'amt', a, amount(m, a), i?.amt === a)).join('')}</div></fieldset>
    <fieldset><legend>When?</legend><div class="opts">${SLOTS.map((s, x) => opt('checkbox', 'slot', x, icon(x) + s[0], i?.slots.includes(x), 'slot s' + x)).join('')}</div></fieldset>
    <fieldset><legend>Food</legend><div class="opts">${FOOD.map((f, x) => opt('radio', 'food', x, f[0], i?.food === x)).join('')}</div></fieldset>
    <fieldset><legend>How many days?</legend><div class="opts">${[3, 5, 7, 14, 30].map(d => `<button type="button" class="btn alt" data-days="${d}">${d}</button>`).join('')}<input class="days" name="days" type="number" min="1" max="90" step="1" aria-label="Days" value="${i?.days ?? ''}"></div></fieldset>
    <p id="msg" style="margin-top:14px;font-weight:600;min-height:25px" aria-live="polite"></p>
    <div class="foot" style="margin-top:8px"><button type="button" class="btn alt" id="close">Cancel</button><button class="btn" id="add" disabled>${cart[n] ? 'Save' : 'Add to bill'}</button></div></form>`;
  const f = $('#df');
  const read = () => { const d = new FormData(f), it = { id, amt: +d.get('amt'), slots: d.getAll('slot').map(Number), food: d.has('food') ? +d.get('food') : -1, days: +d.get('days') };
    const need = !it.amt ? 'Choose how much' : !it.slots.length ? 'Tick when to take it' : it.food < 0 ? 'Choose the food rule' : !(Number.isInteger(it.days) && it.days > 0 && it.days < 91) ? 'Enter 1 to 90 days' : '';
    const can = leftFor(id, it.days), short = !need && qty(it) > can;
    $('#msg').textContent = need || (short ? `Needs ${qty(it)}, but only ${can} left${can < left(id) ? ' that will not expire during the course' : ' in stock'}` : `Give ${qty(it)} ${unit(m, qty(it))}, ${rs(qty(it) * m.price)}`);
    $('#add').disabled = !!need || short; return it; };
  f.oninput = read;
  f.onclick = e => { const d = e.target.closest('[data-days]'); if (d) { f.days.value = d.dataset.days; read(); } if (e.target.id === 'close') dlg.close();
    if (e.target.id === 'cmp') { const c = $('#others'); c.hidden = !c.hidden; e.target.setAttribute('aria-expanded', !c.hidden); }
    const sw = e.target.closest('[data-swap]'); if (sw) dose(+sw.dataset.swap, n, read()); };
  f.onsubmit = e => { e.preventDefault(); const it = read(); if ($('#add').disabled) return; if (cart[n]) cart[n] = it; else cart.push(it); matched.clear(); dlg.close(); render(); };
  read(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}

const reach = () => /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1)/.test(location.hostname);
const link = () => new URL('../app/index.html', location.href).href.split('#')[0] + '#' + bill.hash;
function qr(t) { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); }
async function finish(btn) {
  const b = await busy(btn, () => Data.bill(cart, disc, request)); if (!b) return;
  bill = { ...b, who: who.trim() }; view = 'done'; render(); scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.go) { if (d.go === 'new' && view === 'done') fresh(); view = d.go; render(); }
  else if (d.med) { const n = cart.findIndex(i => i.id === +d.med); dose(+d.med, n < 0 ? undefined : n); }
  else if (d.edit) dose(cart[d.edit].id, +d.edit);
  else if (d.del) { cart.splice(d.del, 1); matched.clear(); render(); }
  else if (t.id === 'finish') finish(t);
  else if (t.id === 'print') print();
  else if (t.id === 'again') { fresh(); view = 'new'; render(); }
  else if (t.id === 'send') { if (parent !== window) parent.postMessage({ mediclock: bill.hash, ...extras(bill) }, '*'); else open(link(), 'mediclock-app'); }
});
main.addEventListener('input', e => {
  if (e.target.id === 'q') { find = e.target.value; list(); }
  if (e.target.id === 'who') who = e.target.value;
  if (e.target.id === 'disc') { disc = Math.min(100, Math.max(0, +e.target.value || 0)); totals(); }
  if (e.target.dataset.match) { const n = +e.target.dataset.match; e.target.checked ? matched.add(n) : matched.delete(n); $('#finish').disabled = matched.size !== cart.length; }
});
if (!MC.online) render();
