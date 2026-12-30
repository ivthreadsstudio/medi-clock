/* Stock: batches with expiry dates, new medicines with real photos, and the
   "same medicine, other companies" comparison. Loaded before billing.js. */
if (!MC.online) {
MC.custom = MC.store.get('meds', []).map(MC.cleanMed).filter(Boolean);
MC.photos = MC.store.get('photos', {});
Object.entries(MC.store.get('prices', {})).forEach(([id, p]) => { const m = MC.MEDS.find(x => x.id === +id); if (m && p >= 0) m.price = p; });
}
let batches = MC.online ? {} : MC.store.get('batches', {});
const sellable = m => m.price != null && m.status !== 'rejected';
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const saveBatches = () => MC.store.set('batches', batches);
const ym = (n = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return MC.ymd(d).slice(0, 7); };
const expTxt = e => MON[+e.slice(5) - 1] + ' ' + e.slice(0, 4);
const daysTo = e => Math.ceil((new Date(+e.slice(0, 4), +e.slice(5), 1) - new Date()) / 864e5); // good until the month ends
// Sample medicines begin with sample batches. Hachyin has one close to expiry, to show the warning.
function batchesOf(id) {
  if (MC.online) return batches[id] || [];
  if (!batches[id]) { const m = byId(id), n = MC.store.get('stock', {})[id] ?? m.stock;
    batches[id] = !n ? [] : id === 3 && n > 40 ? [{ no: 'S3-A', exp: ym(1), qty: 40 }, { no: 'S3-B', exp: ym(16), qty: n - 40 }] : [{ no: 'S' + id + '-A', exp: ym(12 + id), qty: n }]; }
  return batches[id];
}
const good = id => batchesOf(id).filter(b => b.qty > 0 && daysTo(b.exp) > 0).sort((a, b) => a.exp < b.exp ? -1 : a.exp > b.exp ? 1 : 0);
const left = id => good(id).reduce((a, b) => a + b.qty, 0);
// Only batches that last the whole course count; of those, the first to expire is used first
const lasting = (id, days) => good(id).filter(b => daysTo(b.exp) > days);
const leftFor = (id, days) => lasting(id, days).reduce((a, b) => a + b.qty, 0);
function takeFrom(id, n, days, commit) {
  const out = [];
  for (const b of lasting(id, days)) { if (!n) break; const q = Math.min(n, b.qty); out.push({ no: b.no, exp: b.exp, qty: q }); n -= q; if (commit) b.qty -= q; }
  if (commit) batches[id] = batchesOf(id).filter(b => b.qty > 0);
  return out;
}

const extras = b => { const ids = b.items.map(i => i.id); return { meds: MC.custom.filter(m => ids.includes(m.id)), photos: Object.fromEntries(ids.filter(i => MC.photos[i]).map(i => [i, MC.photos[i]])) }; };
const addedHere = b => { if (MC.online) return ''; const e = extras(b); return e.meds.length || Object.keys(e.photos).length ? '<p class="warn" style="margin-top:10px">Medicines and photos you added show only on this computer for now. Other phones need the online version.</p>' : ''; };

function compare(m, others, n) {
  const card = (x, now) => { const used = cart.some((i, k) => i.id === x.id && k !== n); return `<div class="alt-c ${now ? 'now' : ''}"><div>${pack(x)}</div><b>${x.name} ${x.mg}</b><span>${x.co}</span><strong>${rs(x.price)}</strong><span>${left(x.id) ? left(x.id) + ' left' : 'Out of stock'}</span>
    ${now ? '<em>Chosen now</em>' : `<button type="button" class="btn alt" data-swap="${x.id}" ${used || !left(x.id) ? 'disabled' : ''}>${used ? 'On this bill' : 'Use this'}</button>`}</div>`; };
  return `<div id="others" hidden><p class="sub">Same ingredient (${m.gen}), strength and form. You decide with the patient. Ask the doctor first if this medicine should not be switched.</p><div class="alts">${card(m, 1)}${others.map(x => card(x)).join('')}</div></div>`;
}

// ---- Stock screen
let sfind = '';
const stockView = () => `<div class="sh"><h1>Stock</h1><button class="btn" id="newMed">Add a new medicine</button></div><div id="soon"></div>
  <input class="search" id="sq" type="search" placeholder="Search a medicine or company" aria-label="Search stock" value="${esc(sfind)}"><div id="sl"></div>
  ${MC.online ? '' : '<button class="lnk" style="margin-top:18px" id="reset">Reset the sample</button>'}`;
function stockList() {
  const q = sfind.trim().toLowerCase(), warn = [];
  MC.all().forEach(m => batchesOf(m.id).forEach(b => { const d = daysTo(b.exp); if (d < 90) warn.push(`${m.name} ${m.mg}, batch ${b.no}: ${b.qty} ${d > 0 ? 'expire at the end of ' + expTxt(b.exp) : 'have expired. Do not sell them'}`); }));
  if (MC.online && !Object.keys(batches).length) $('#soon').innerHTML = '<div class="panel" style="margin-bottom:14px"><p>Your shop has no stock yet. Add your own below, or fill it with sample stock to try things out.</p><button class="btn alt" id="sampleStock" style="margin-top:10px">Load sample stock</button></div>';
  else $('#soon').innerHTML = warn.length ? `<div class="warn" style="margin-bottom:14px">${warn.join('<br>')}</div>` : '';
  $('#sl').innerHTML = MC.all().filter(m => [m.name, m.mg, m.gen, m.co].join(' ').toLowerCase().includes(q)).map(m => { const n = left(m.id), f = good(m.id)[0], low = n < (m.bottle ? 5 : 30);
    return `<div class="srow"><div>${pack(m)}</div><div><b>${m.name} ${m.mg}</b><div>${m.co}</div><div class="sub">${m.gen}${m.price == null ? '' : ', ' + rs(m.price) + ' each'}</div>${m.status === 'pending' ? '<div class="low">Waiting for approval. Only your shop can see it.</div>' : m.status === 'rejected' ? '<div class="low">Not approved. It cannot be sold.</div>' : ''}</div>
      <div>${m.price == null ? '<span class="sub">Not in your shop yet</span>' : `<b class="${low ? 'low' : ''}">${n} left${low ? ' (low)' : ''}</b>`}<div class="sub">${f ? 'First expiry ' + expTxt(f.exp) : ''}</div></div><div class="sb"><button class="btn" data-add="${m.id}" ${m.status === 'rejected' ? 'disabled' : ''}>Add stock</button><button class="btn alt" data-info="${m.id}">Details</button></div></div>`; }).join('') || '<p>Nothing found.</p>';
}
const show = h => { dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
const headOf = m => `<div class="dh"><div>${pack(m)}</div><div><h2 id="dlgT">${m.name} ${m.mg}</h2><p>${m.co}</p><p class="sub">${m.gen}, ${left(m.id)} left</p></div></div>`;
const bad = t => { $('#err').textContent = t; return false; };

function addStock(id) {
  const m = byId(id), y = new Date().getFullYear();
  show(`<form id="sf">${headOf(m)}<label class="f">How many ${m.bottle ? 'bottles' : m.form + 's'} came in?<input name="qty" type="number" min="1" max="100000" step="1" required></label>
    <label class="f">Batch number on the packet<input name="no" maxlength="25" autocomplete="off" required></label>
    <fieldset><legend>Expiry date on the packet</legend><div class="opts"><select name="mm" class="sel" aria-label="Expiry month" required><option value="">Month</option>${MON.map((x, i) => `<option value="${String(i + 1).padStart(2, '0')}">${i + 1} (${x})</option>`).join('')}</select>
    <select name="yy" class="sel" aria-label="Expiry year" required><option value="">Year</option>${Array.from({ length: 8 }, (_, i) => `<option>${y + i}</option>`).join('')}</select></div></fieldset>
    <label class="f">Buying price for one (optional)<input name="cost" type="number" min="0" step="0.01"></label>
    ${m.price == null ? '<label class="f">Your selling price for one<input name="sell" type="number" min="0" max="999999" step="0.01" required></label>' : ''}
    <p id="err" class="low" role="alert" style="margin-top:12px"></p><div class="foot" style="margin-top:8px"><button type="button" class="btn alt" data-close>Cancel</button><button class="btn">Save stock</button></div></form>`);
  $('#sf').onsubmit = async e => { e.preventDefault(); const d = new FormData(e.target), exp = d.get('yy') + '-' + d.get('mm'), qty = +d.get('qty'), no = d.get('no').replace(/[<>"'&]/g, '').trim();
    if (!no) return bad('Type the batch number.');
    if (daysTo(exp) <= 0) return bad('This batch has already expired. Do not add it.');
    const list = batchesOf(id), old = list.find(b => b.no.toLowerCase() === no.toLowerCase());
    if (old && old.exp !== exp) return bad(`Batch ${old.no} is already saved with expiry ${expTxt(old.exp)}. Check the packet.`);
    await busy(e.submitter, () => Data.addBatch(id, { no, exp, qty, cost: d.get('cost') ? +d.get('cost') : null }, d.has('sell') ? +d.get('sell') : null)) && (dlg.close(), render()); };
}
function details(id) {
  const m = byId(id);
  show(`${headOf(m)}<table><thead><tr><th>Batch</th><th>Expires</th><th class="num">Left</th><th class="num">Bought at</th><th></th></tr></thead><tbody>${batchesOf(id).map((b, k) => `<tr><td>${b.no}</td><td class="${daysTo(b.exp) < 90 ? 'low' : ''}">${expTxt(b.exp)}${daysTo(b.exp) > 0 ? '' : ' (expired)'}</td><td class="num">${b.qty}</td><td class="num">${b.cost == null ? '–' : rs(b.cost)}</td><td class="num"><button class="lnk" data-rm="${k}" data-id="${id}">Remove</button></td></tr>`).join('') || '<tr><td colspan="5">No stock yet.</td></tr>'}</tbody></table>
    <div class="foot"><button class="btn alt" data-close>Close</button><button class="btn" data-change="${id}" ${m.status === 'rejected' ? 'disabled' : ''}>${MC.online && !(m.mine && m.status === 'pending') ? 'Change my price' : 'Change photo or details'}</button></div>`);
}

// ---- New medicine, or changes to one
let shot, cam;
const camOff = () => { cam?.getTracks().forEach(t => t.stop()); cam = null; };
function medForm(id) {
  const m = id ? byId(id) : null, v = k => m ? esc(m[k] ?? '') : '', built = !!id && (MC.online ? !(m.mine && m.status === 'pending') : id < 100000);
  // Once sold, the name and strength stay fixed so a patient's reminder never changes meaning
  const lock = built || (id && (m.sold || sales.some(s => s.items.some(i => i.id === id)) || cart.some(i => i.id === id))) ? 'disabled' : '';
  shot = id ? MC.photos[id] || null : null;
  const f = (k, t, x = '') => `<label class="f">${t}<input name="${k}" autocomplete="off" value="${v(k)}" ${x}></label>`;
  const area = (k, n, t) => `<label class="f">${t}<textarea name="${k}${n}" rows="2" maxlength="250" ${built ? 'disabled' : ''}>${m ? esc(m[k][n]) : ''}</textarea></label>`;
  show(`<form id="mf"><h2 id="dlgT">${m ? m.name + ' ' + m.mg : 'Add a new medicine'}</h2>
    <div class="ph-box"><div id="pv"></div><div><p style="font-weight:600">Photo of the real packet</p><p class="sub">${built && MC.online ? 'Shared by all pharmacies, so only your price can change here.' : 'Show the front, with the name and strength easy to read.'}</p><div class="opts" ${built && MC.online ? 'hidden' : ''} style="margin-top:8px"><button type="button" class="btn alt" id="camBtn">Use camera</button><label class="btn alt file">Choose a photo<input type="file" accept="image/*" id="pic"></label></div></div></div>
    <div class="f2">${f('name', 'Brand name', `maxlength="40" required ${lock}`)}${f('co', 'Company', `maxlength="50" list="cos" required ${lock}`)}${f('gen', 'Medicine inside (ingredient)', `maxlength="60" list="gens" required ${lock}`)}${f('mg', 'Strength, like 500 mg', `maxlength="30" required ${lock}`)}
    <label class="f">Form<select name="form" class="sel" ${lock}>${Object.keys(MC.AMTS).map(x => `<option value="${x}" ${m?.form === x ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
    <label class="f" id="bt">Bottle size in ml<input name="bottle" type="number" min="10" max="1000" step="1" value="${v('bottle')}" ${lock}></label>${f('price', 'Selling price for one', 'type="number" min="0" max="999999" step="0.01" required')}</div>
    <h3 style="margin-top:20px">What the patient reads</h3><p class="sub" id="copied">A pharmacist should check this text.</p><div class="f2">${area('use', 0, 'What it is for (English)')}${area('use', 1, 'What it is for (Nepali)')}${area('care', 0, 'Be careful (English)')}${area('care', 1, 'Be careful (Nepali)')}</div>
    <datalist id="cos">${[...new Set(MC.all().map(x => x.co))].map(x => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="gens">${[...new Set(MC.all().map(x => x.gen))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <p id="err" class="low" role="alert" style="margin-top:12px"></p><div class="foot" style="margin-top:8px"><button type="button" class="btn alt" data-close>Cancel</button><button class="btn">${m ? 'Save' : 'Save, then add stock'}</button></div></form>`);
  const form = $('#mf'), el = form.elements;
  const prev = () => $('#pv').innerHTML = shot ? `<img class="pack photo" src="${shot}" alt="Packet photo">` : m ? pack(m) : '<div class="nopic">No photo yet</div>';
  const kind = () => { const s = el.form.value === 'syrup'; $('#bt').hidden = !s; el.bottle.required = s; };
  const grab = (src, w, h) => { const k = Math.min(1, 560 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); shot = c.toDataURL('image/jpeg', .8); $('#err').textContent = ''; prev(); };
  prev(); kind(); el.form.onchange = kind;
  // Same ingredient already in the list: copy its patient text into empty boxes
  el.gen.onchange = () => { const s = MC.all().find(x => x.id !== id && MC.norm(x.gen) === MC.norm(el.gen.value) && x.use[0]); if (s && ['use0', 'use1', 'care0', 'care1'].every(k => !el[k].value)) { [0, 1].forEach(n => { el['use' + n].value = s.use[n]; el['care' + n].value = s.care[n]; }); $('#copied').textContent = `Copied from ${s.name}. A pharmacist should check this text.`; } };
  $('#pic').onchange = async e => { const p = e.target.files[0]; if (!p) return; camOff(); $('#camBtn').textContent = 'Use camera'; try { const b = await createImageBitmap(p); grab(b, b.width, b.height); } catch (x) { bad('That photo could not be opened. Try a JPG or PNG.'); } e.target.value = ''; };
  $('#camBtn').onclick = async () => {
    const v = $('#pv video');
    if (cam && v) { if (v.videoWidth) { grab(v, v.videoWidth, v.videoHeight); camOff(); $('#camBtn').textContent = 'Take again'; } return; }
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); if (!form.isConnected || !dlg.open) return s.getTracks().forEach(t => t.stop());
      cam = s; $('#pv').innerHTML = '<video class="pack photo" playsinline muted></video>'; $('#pv video').srcObject = s; await $('#pv video').play(); $('#camBtn').textContent = 'Take photo'; } catch (x) { camOff(); prev(); bad('The camera could not open. Choose a photo instead.'); }
  };
  form.onsubmit = async e => { e.preventDefault();
    if (!shot && !built) return bad('Add a photo of the packet first.');
    const price = +el.price.value;
    let r = null;
    if (!built) {
      r = MC.cleanMed({ id: id || 1, name: el.name.value, co: el.co.value, gen: el.gen.value, mg: el.mg.value, form: el.form.value, bottle: el.bottle.value, price: el.price.value, use: [el.use0.value, el.use1.value], care: [el.care0.value, el.care1.value] }, true);
      if (!r) return bad('Fill in the name, company, ingredient, strength and price.');
      if (MC.all().some(x => x.id !== id && [x.name, x.mg, x.co, x.form, x.bottle].map(MC.norm).join('|') === [r.name, r.mg, r.co, r.form, r.bottle].map(MC.norm).join('|'))) return bad('This medicine is already in your stock. Use Add stock instead.');
    }
    const nid = await busy(e.submitter, () => Data.saveMed(id, r, shot, price)); if (!nid) return;
    camOff(); render(); id ? dlg.close() : addStock(nid); };
}

// Runs a save with the button switched off, and shows the reason if it fails
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return (await fn()) || true; }
  catch (e) { const m = e.message || 'Something went wrong.'; if (dlg.open && $('#err')) bad(m); else show(`<h2 id="dlgT">That did not work</h2><p>${esc(m)}</p><div class="foot"><button class="btn" data-close>OK</button></div>`); return false; }
  finally { if (btn) btn.disabled = false; }
}
// Where things are saved. This is the offline sample (this browser only); online.js replaces it.
const FULL = 'Could not save. This browser\'s storage is full or blocked.';
let Data = {
  async addBatch(id, b, sell) {
    const list = batchesOf(id), old = list.find(x => x.no.toLowerCase() === b.no.toLowerCase());
    if (old) old.qty += b.qty; else list.push(b);
    if (!saveBatches()) throw new Error(FULL);
  },
  async removeBatch(id, k) { batchesOf(id).splice(k, 1); saveBatches(); },
  async saveMed(id, r, shot, price) {
    let nid = id; if (!nid) do nid = 100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000; while (byId(nid));
    const oldC = MC.custom, oldP = MC.photos, prices = MC.store.get('prices', {});
    if (r) { const x = MC.cleanMed({ ...r, id: nid }); MC.custom = id ? oldC.map(c => c.id === id ? x : c) : oldC.concat(x); } else prices[id] = price;
    if (shot) MC.photos = { ...oldP, [nid]: shot };
    if (!(MC.store.set('photos', MC.photos) && MC.store.set('meds', MC.custom) && MC.store.set('prices', prices))) { MC.custom = oldC; MC.photos = oldP; MC.store.set('photos', oldP); MC.store.set('meds', oldC); throw new Error(FULL); }
    if (!r) byId(id).price = price;
    return nid;
  },
  async bill(items, disc) {
    const now = new Date(), a = crypto.getRandomValues(new Uint8Array(8)), code = [...a].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
    const b = { no: (sales.at(-1)?.no ?? 1000) + 1, hash: encode(code, items), date: ymd(now), time: now.toTimeString().slice(0, 5), items, disc, ...sums() };
    items.forEach(i => i.from = takeFrom(i.id, qty(i), i.days, true)); sales.push(b);
    saveBatches(); MC.store.set('sales', sales); return b;
  }
};
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.add) addStock(+d.add);
  else if (d.info) details(+d.info);
  else if (d.change) medForm(+d.change);
  else if (d.rm) { if (!d.sure) { d.sure = 1; t.textContent = 'Really remove?'; return; } busy(t, () => Data.removeBatch(+d.id, +d.rm)).then(ok => { if (ok) { matched.clear(); render(); details(+d.id); } }); }
  else if ('close' in d) dlg.close();
  else if (t.id === 'newMed') medForm();
  else if (t.id === 'reset') show('<h2 id="dlgT">Reset the sample?</h2><p>This deletes the bills, stock, and every medicine and photo you added on this computer.</p><div class="foot"><button class="btn alt" data-close>Keep everything</button><button class="btn" id="resetYes">Delete and reset</button></div>');
  else if (t.id === 'resetYes') { Object.entries({ stock: {}, batches: {}, sales: [], meds: [], photos: {}, prices: {} }).forEach(([k, v]) => MC.store.set(k, v)); location.reload(); }
});
document.querySelector('#dlg').addEventListener('close', camOff);
document.querySelector('#main').addEventListener('input', e => { if (e.target.id === 'sq') { sfind = e.target.value; stockList(); } });
