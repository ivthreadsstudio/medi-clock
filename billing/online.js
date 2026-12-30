/* Online version: log in, and keep stock, bills and shared medicines in the database. */
const sb = supabase.createClient(MC_CONFIG.url, MC_CONFIG.key);
let me = null;
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (!error) return data;
  if (error.code === 'P0001') throw new Error(error.message); // a clear message written by our own database
  console.error(name, error);
  throw new Error(error.code ? 'The database refused this. Check what you typed and try again.' : 'No connection. Check your internet and try again.');
}
async function sync() {
  me = await rpc('my_data');
  shop = me.pharmacy?.name || ''; batches = {}; MC.photos = {};
  MC.custom = me.medicines.map(r => { const m = MC.fromDb(r); if (m) Object.assign(m, { status: r.status, mine: !!r.mine, sold: !!r.sold }); if (m && MC.okPath(r.photo)) MC.photos[m.id] = MC.photoBase + r.photo; return m; }).filter(Boolean);
  me.batches.forEach(b => (batches[b.med] ??= []).push(b));
  sales = me.bills.map(shape);
  NAV = [['new', 'New bill'], ['today', 'Today'], ['stock', 'Stock'], ...(me.reviewer ? [['review', `Review (${me.review.medicines.length + me.review.pharmacies.length})`]] : [])];
}
const shape = b => { const t = new Date(b.at); return { ...b, date: ymd(t), time: t.toTimeString().slice(0, 5) }; };
// After a save has worked, a failed refresh must not look like a failed save
const refreshed = async v => { try { await sync(); } catch (e) { console.error(e); } return v; };
Data = {
  async addBatch(id, b, sell) { await rpc('add_batch', { p_med: id, p_no: b.no, p_exp: b.exp, p_qty: b.qty, p_cost: b.cost, p_price: sell }); return refreshed(true); },
  async removeBatch(id, k) { await rpc('remove_batch', { p_batch: batchesOf(id)[k].id }); return refreshed(true); },
  async saveMed(id, r, shot, price) {
    if (!r) { await rpc('set_price', { p_med: id, p_price: price }); return refreshed(id); }
    let photo = shot.startsWith(MC.photoBase) ? shot.slice(MC.photoBase.length) : null;
    if (!photo) {
      photo = me.pharmacy.id + '/' + crypto.randomUUID() + '.jpg';
      const bin = Uint8Array.from(atob(shot.split(',')[1]), c => c.charCodeAt(0));
      const { error } = await sb.storage.from('packets').upload(photo, new Blob([bin], { type: 'image/jpeg' }), { contentType: 'image/jpeg' });
      if (error) { console.error(error); throw new Error('The photo could not be uploaded. Check your internet and try again.'); }
    }
    return refreshed(await rpc('save_medicine', { p_id: id || null, p: { name: r.name, co: r.co, gen: r.gen, mg: r.mg, form: r.form, bottle: r.bottle ?? null, price, use_en: r.use[0], use_ne: r.use[1], care_en: r.care[0], care_ne: r.care[1], photo } }));
  },
  async bill(items, disc, request) {
    const b = await rpc('make_bill', { p_request: request, p_items: items.map(({ id, amt, slots, food, days }) => ({ id, amt, slots, food, days })), p_disc: disc });
    return refreshed({ ...shape(b), hash: 't=' + b.token, d: Math.round((b.sub - b.total) * 100) / 100 });
  }
};
VIEWS.review = () => `<h1>Review</h1><p class="sub">Nothing here reaches other pharmacies until you approve it. Compare every word with the photo, most of all the strength.</p>
  ${me.review.pharmacies.map(p => `<div class="panel" style="margin-top:14px"><b>${esc(p.name)}</b> wants to join.<div style="margin-top:10px"><button class="btn" data-join="${esc(p.id)}">Switch on this pharmacy</button></div></div>`).join('')}
  ${me.review.medicines.map(r => { const m = MC.fromDb(r); if (!m) return ''; const p = MC.okPath(r.photo) ? `<img class="pack photo" src="${MC.photoBase + r.photo}" alt="Packet photo">` : ''; return `<div class="panel rev"><div>${p}</div><div><h2>${m.name} ${m.mg}</h2><p>Made by ${m.co}</p><p>${m.gen}, ${m.form}${m.bottle ? ', ' + m.bottle + ' ml bottle' : ''}</p><p class="sub">Sent by ${esc(r.from)}</p>
    <p style="margin-top:10px"><b>What it is for:</b> ${m.use[0] || 'Missing'}<br>${m.use[1]}</p><p><b>Be careful:</b> ${m.care[0] || 'Missing'}<br>${m.care[1]}</p>
    <div class="opts" style="margin-top:14px"><button class="btn" data-ok="${m.id}">Approve for all pharmacies</button><button class="btn alt" data-no="${m.id}">Reject</button></div></div></div>`; }).join('')}
  ${me.review.medicines.length + me.review.pharmacies.length ? '' : '<div class="panel" style="margin-top:14px">Nothing is waiting.</div>'}`;

const gate = h => { $('#nav').innerHTML = ''; main.innerHTML = `<div class="panel gate">${h}<p id="gerr" class="low" role="alert" style="margin-top:12px"></p></div>`; };
const gerr = t => { const e = $('#gerr'); if (e) e.textContent = t; };
async function start() {
  const { data: { session } } = await sb.auth.getSession(); $('#logout').hidden = !session;
  if (!session) return gate(`<h1>Log in</h1><form id="login"><label class="f">Email<input name="email" type="email" autocomplete="username" required></label><label class="f">Password<input name="pw" type="password" autocomplete="current-password" required></label><button class="btn wide">Log in</button></form>`);
  try { await sync(); } catch (e) { gate(`<h1>Could not load your shop</h1><button class="btn wide" id="again2">Try again</button>`); return gerr(e.message); }
  if (!me.pharmacy) return gate(`<h1>Name your pharmacy</h1><form id="mk"><label class="f">Pharmacy name<input name="name" minlength="2" maxlength="80" required></label><button class="btn wide">Continue</button></form>`);
  if (!me.pharmacy.active) return gate(`<h1>${esc(me.pharmacy.name)}</h1><p>Your pharmacy is waiting to be switched on by Medi-Clock.</p><button class="btn wide" id="again2">Check again</button>`);
  fresh(); view = MC.all().some(sellable) ? 'new' : 'stock'; render();
}
main.addEventListener('submit', async e => {
  if (!['login', 'mk'].includes(e.target.id)) return; e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector('.btn'); b.disabled = true; gerr('');
  try {
    if (e.target.id === 'login') { const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('pw') }); if (error) throw new Error(error.status === 400 ? 'The email or password is not right.' : 'Could not log in. Check your internet and try again.'); }
    else await rpc('create_pharmacy', { p_name: f.get('name') });
    await start();
  } catch (x) { gerr(x.message); b.disabled = false; }
});
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (t.id === 'logout') { await sb.auth.signOut(); fresh(); me = null; location.reload(); }
  else if (t.id === 'again2') start();
  else if (t.id === 'sampleStock') { if (await busy(t, async () => { await rpc('load_sample_stock'); await sync(); })) render(); }
  else if (d.join) { if (await busy(t, async () => { await rpc('activate_pharmacy', { p_id: d.join }); await sync(); })) render(); }
  else if (d.ok || d.no) { const id = +(d.ok || d.no), seen = me.review.medicines.find(m => m.id === id).updated_at; if (await busy(t, async () => { try { await rpc('review_medicine', { p_id: id, p_ok: !!d.ok, p_seen: seen }); } finally { await sync(); } }) || true) render(); }
});
start();
