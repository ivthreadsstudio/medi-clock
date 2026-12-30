const { SLOTS, FOOD, TIMES, byId, esc, num, amount, decode, pack, icon, store, ymd } = MC;
const $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
MC.custom = store.get('pmeds', []).map(r => MC.cleanMed(r, true)).filter(Boolean); MC.photos = store.get('pphotos', {});
let S = store.get('patient', null) || { rx: [], taken: {}, times: [...TIMES], ne: 0 };
let tab = 'today', open = null, sim = null, alerted = {}, stream = null, lastMin = '';
const save = () => store.set('patient', S);
const T = (en, ne) => S.ne ? ne : en, L = p => p[S.ne], N = n => num(n, S.ne);
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), hhmm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
function clock(t) { const m = mins(t), h = Math.floor(m / 60), x = N((h % 12 || 12) + ':' + String(m % 60).padStart(2, '0')); return S.ne ? x : x + (h < 12 ? ' AM' : ' PM'); }
const addDay = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return ymd(x); };
const nowMin = () => sim ? sim.min : new Date().getHours() * 60 + new Date().getMinutes();
const taken = () => sim ? sim.taken : S.taken;

// Every dose of one medicine, from the first time after it was scanned until the course is finished
function doses(rx, i) {
  const it = rx.items[i], total = it.slots.length * it.days, out = [];
  for (let d = 0; out.length < total; d++) for (const s of it.slots) {
    if ((d === 0 && s < rx.s0) || out.length >= total) continue;
    const day = addDay(rx.d0, d);
    out.push({ it, day, s, key: [rx.code, i, day, s].join(':') });
  }
  return out;
}
const all = () => S.rx.flatMap(rx => rx.items.flatMap((_, i) => doses(rx, i)));
function today() {
  if (sim) return S.rx.flatMap(rx => rx.items.flatMap((it, i) => it.slots.map(s => ({ it, s, key: 'sim' + rx.code + i + s }))));
  const d = ymd(new Date()); return all().filter(x => x.day === d);
}
const groups = () => [0, 1, 2, 3].map(s => ({ s, list: today().filter(d => d.s === s) })).filter(g => g.list.length);
const foodTxt = it => L(FOOD[it.food]);

function doseCard(d) {
  const m = byId(d.it.id), t = taken()[d.key], late = !t && nowMin() - mins(S.times[d.s]) > 60;
  return `<div class="dose"><button class="pic" data-open="${d.it.id}" aria-label="${T('About', 'विवरण')} ${m.name}">${pack(m)}</button><div><h3>${m.name} ${m.mg}</h3><div class="amt">${amount(m, d.it.amt, S.ne)}</div><div>${foodTxt(d.it)}</div></div>
    ${late ? `<p class="warn late">${T('This one is late. Never take a double dose. Ask your pharmacist if unsure.', 'यो ढिलो भयो। दोब्बर मात्रा कहिल्यै नखानुहोस्। शङ्का लागे फार्मासिस्टलाई सोध्नुहोस्।')}</p>` : ''}
    ${t ? `<div class="took"><span>${T('Taken at', 'खाएको समय')} ${clock(t)}</span><button data-undo="${d.key}">${T('Undo', 'फिर्ता')}</button></div>` : `<button class="btn" data-take="${d.key}">${T('I took it', 'मैले खाएँ')}</button>`}</div>`;
}
const sample = () => `<div class="sample">${T('Sample only. Not for real medicine.', 'नमुना मात्र। साँचो औषधिको लागि होइन।')}</div>`;
const top_ = () => `${sample()}${sim ? `<div class="sim"><b id="simT">${clock(hhmm(sim.min))}</b><span>${T('Sample day', 'नमुना दिन')}</span><button data-a="simEnd">${T('Stop', 'रोक्नुहोस्')}</button></div>` : ''}
  <div class="top"><b>Medi-Clock</b><button class="lang" data-a="lang" lang="${S.ne ? 'en' : 'ne'}">${S.ne ? 'English' : 'नेपाली'}</button></div>`;

const VIEWS = {
  start: () => `<div class="pad"><h1>${T('Scan the QR on your bill', 'बिलको QR स्क्यान गर्नुहोस्')}</h1><p style="margin:10px 0 14px">${T('Your medicines and reminder times will appear by themselves.', 'तपाईंका औषधि र खाने समय आफैँ देखिनेछन्।')}</p>
    <div id="cam"></div><button class="btn wide" data-a="scan">${T('Scan with camera', 'क्यामेराले स्क्यान गर्नुहोस्')}</button>
    <label class="btn alt wide file">${T('Use a photo of the QR', 'QR को फोटो छान्नुहोस्')}<input type="file" accept="image/*" id="photo"></label>
    <button class="btn alt wide" data-a="try">${T('Try with sample medicines', 'नमुना औषधिले हेर्नुहोस्')}</button>${S.rx.length ? `<button class="lnk wide" data-tab="today">${T('Back', 'पछाडि')}</button>` : ''}</div>`,
  today() {
    const g = groups(), pend = g.filter(x => x.list.some(d => !taken()[d.key])), n = pend[0], t = today();
    let hero;
    if (n) hero = `<div class="hero h${n.s}"><div style="display:flex;gap:9px;align-items:center;font-weight:600">${icon(n.s)}${nowMin() > mins(S.times[n.s]) ? T('Take now or check', 'अहिले खाने वा जाँच्ने') : T('Next medicine', 'अर्को औषधि')}</div><div class="clock">${clock(S.times[n.s])}</div><div>${L(SLOTS[n.s])}, ${N(n.list.filter(d => !taken()[d.key]).length)} ${T('to take', 'औषधि')}</div></div>`;
    else {
      const next = all().filter(d => d.day > ymd(new Date())).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.s - b.s)[0];
      const when = next && (next.day === addDay(ymd(new Date()), 1) ? T('tomorrow', 'भोलि') : N(next.day));
      hero = `<div class="hero"><h1>${t.length ? T('All done for today', 'आजको सबै सकियो') : T('Nothing to take today', 'आज खानुपर्ने छैन')}</h1><p>${next ? `${T('Next', 'अर्को')}: ${when}, ${L(SLOTS[next.s])} ${clock(S.times[next.s])}` : T('Your medicines are finished.', 'तपाईंका औषधि सकिए।')}</p></div>`;
    }
    return hero + `<div class="pad" style="padding-top:0">${g.map(x => `<section class="slot"><h2>${icon(x.s)}${L(SLOTS[x.s])}<small>${clock(S.times[x.s])}</small></h2>${x.list.map(doseCard).join('')}</section>`).join('')}</div>`;
  },
  meds: () => open ? detail(open) : `<div class="pad"><h1>${T('My medicines', 'मेरा औषधि')}</h1>${S.rx.flatMap(rx => rx.items.map((it, i) => { const m = byId(it.id), leftN = doses(rx, i).filter(d => !S.taken[d.key] && d.day >= ymd(new Date())).length; return `<button class="item" data-open="${m.id}"><div>${pack(m)}</div><div><b>${m.name} ${m.mg}</b>${m.co}<br>${info(m.use)}<br><span style="color:var(--soft)">${N(leftN)} ${T('doses to go', 'पटक खान बाँकी')}</span></div></button>`; })).join('')}
    <button class="btn wide" data-a="add">${T('Scan another bill', 'अर्को बिल स्क्यान गर्नुहोस्')}</button></div>`,
  set: () => `<div class="pad"><h1>${T('Reminder times', 'सम्झाउने समय')}</h1><p style="margin:6px 0">${T('Change these to fit your day.', 'आफ्नो दिनअनुसार मिलाउनुहोस्।')}</p>
    ${SLOTS.map((s, i) => `<label class="time">${icon(i)}${L(s)}<input type="time" data-time="${i}" value="${S.times[i]}" required></label>`).join('')}
    <div class="box"><h3>${T('Reminders on a locked phone', 'फोन बन्द हुँदा पनि सम्झाउने')}</h3><p style="font-size:18px">${T('This sample rings only while it is open. Add the times to your phone calendar to be reminded anytime.', 'यो नमुना खुला हुँदा मात्र बज्छ। जुनसुकै बेला सम्झाउन समय फोनको क्यालेन्डरमा राख्नुहोस्।')}</p><button class="btn alt wide" data-a="ics">${T('Add to phone calendar', 'क्यालेन्डरमा राख्नुहोस्')}</button></div>
    <div class="box"><h3>${T('See how a day works', 'एक दिन कस्तो हुन्छ हेर्नुहोस्')}</h3><button class="btn wide" data-a="sim">${T('Play the day', 'दिन चलाउनुहोस्')}</button></div>
    <button class="lnk wide" data-a="wipe">${T('Remove all my medicines', 'मेरा सबै औषधि हटाउनुहोस्')}</button></div>`
};
const items = id => S.rx.flatMap(r => r.items).filter(i => i.id === id);
const sched = it => `${amount(byId(it.id), it.amt, S.ne)}: ${it.slots.map(s => L(SLOTS[s]) + ' ' + clock(S.times[s])).join(', ')}. ${foodTxt(it)}. ${N(it.days)} ${T(it.days > 1 ? 'days' : 'day', 'दिन')}.`;
const info = p => L(p) || p[0] || T('Ask your pharmacist.', 'फार्मासिस्टलाई सोध्नुहोस्।');
function detail(id) {
  const m = byId(id);
  return `<div class="pad"><button class="lnk" data-a="back" style="padding-left:0">${T('Back', 'पछाडि')}</button><div class="big">${pack(m)}</div><h1>${m.name} ${m.mg}</h1><p style="color:var(--soft)">${m.gen}<br>${T('Made by', 'बनाउने कम्पनी')}: ${m.co}</p>
    <div class="box"><h3>${T('What it is for', 'केको लागि हो')}</h3><p>${info(m.use)}</p></div><div class="box"><h3>${T('How to take it', 'कसरी खाने')}</h3>${items(id).map(i => `<p>${sched(i)}</p>`).join('')}</div>
    <div class="box careful"><h3>${T('Be careful', 'ध्यान दिनुहोस्')}</h3><p>${info(m.care)}</p></div>${'speechSynthesis' in window ? `<button class="btn alt wide" data-read="${id}">${T('Read aloud', 'पढेर सुनाउनुहोस्')}</button>` : ''}</div>`;
}
function render() {
  document.documentElement.lang = S.ne ? 'ne' : 'en';
  if (!S.rx.length) tab = 'start';
  if (tab !== 'start') stopCam();
  main.innerHTML = top_() + VIEWS[tab]();
  $('#tabs').innerHTML = S.rx.length ? [['today', T('Today', 'आज')], ['meds', T('Medicines', 'औषधि')], ['set', T('Times', 'समय')]].map(([k, t]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${t}</button>`).join('') : '';
}
let sayT; function say(t) { $('#say').textContent = t; clearTimeout(sayT); sayT = setTimeout(() => $('#say').textContent = '', 5000); }

// ---- Adding a prescription
let incoming = null;
// Copy the details and photos of medicines a pharmacy added itself. They come with the
// message from the billing side, or from this same browser. A real launch gets them from a server.
function learn(text, x) {
  const ids = [...String(text).matchAll(/[._](\d+)-\d+-\d+-\d-\d+/g)].map(m => +m[1]), list = v => Array.isArray(v) ? v : [];
  const ph = { ...store.get('photos', {}), ...(x?.photos || {}) };
  for (const r of [...list(store.get('meds', [])), ...list(x?.meds)]) { const m = MC.cleanMed(r); if (m && ids.includes(m.id) && !S.rx.some(p => p.items.some(i => i.id === m.id))) MC.custom = MC.custom.filter(c => c.id !== m.id).concat(m); }
  for (const id of ids) if (MC.okPhoto(ph[id])) MC.photos[id] = ph[id];
  store.set('pmeds', MC.custom); store.set('pphotos', MC.photos);
}
// Online QR: the code opens one prescription in the database, and this phone keeps a copy
let waiting = null;
async function receiveOnline(token) {
  stopCam(); waiting = token;
  if (S.rx.some(r => r.code === token)) { tab = 'today'; render(); return say(T('This bill is already added.', 'यो बिल पहिल्यै राखिएको छ।')); }
  say(T('Getting your medicines...', 'तपाईंका औषधि ल्याउँदै...'));
  let d;
  try {
    const r = await fetch(MC_CONFIG.url + '/rest/v1/rpc/get_prescription', { method: 'POST', headers: { apikey: MC_CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: token }) });
    if (!r.ok) throw 0; d = await r.json();
  } catch (e) {
    $('#say').textContent = ''; dlg.dataset.kind = 'net';
    dlg.innerHTML = `<h1 id="dlgT">${T('No connection', 'इन्टरनेट जोडिएन')}</h1><p>${T('Check your internet and try again. You can also follow the printed bill.', 'इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्। छापिएको बिल पनि हेर्न सक्नुहुन्छ।')}</p><button class="btn wide" data-a="retry">${T('Try again', 'फेरि प्रयास गर्नुहोस्')}</button><button class="lnk wide" data-a="close">${T('Close', 'बन्द गर्नुहोस्')}</button>`;
    if (!dlg.open) dlg.showModal(); return;
  }
  const old = T('This QR has expired or is not right. Ask your pharmacist.', 'यो QR को म्याद सकियो वा मिलेन। फार्मासिस्टलाई सोध्नुहोस्।');
  if (!d || !Array.isArray(d.items) || !Array.isArray(d.medicines)) return say(old);
  for (const r of d.medicines) {
    const m = MC.fromDb(r); if (!m || S.rx.some(p => p.items.some(i => i.id === m.id))) continue;
    MC.custom = MC.custom.filter(c => c.id !== m.id).concat(m);
    // Keep the photo on the phone, so it still shows without internet
    if (MC.okPath(r.photo)) { const url = MC.photoBase + r.photo; MC.photos[m.id] = url;
      try { const b = await (await fetch(url)).blob(), t = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); if (MC.okPhoto(t)) MC.photos[m.id] = t; } catch (e) {} }
  }
  store.set('pmeds', MC.custom); store.set('pphotos', MC.photos);
  let rx = null; try { rx = decode(MC.encode('aaaaaaaa', d.items)); } catch (e) {}
  if (!rx || rx.unknown) return say(old);
  $('#say').textContent = ''; if (sim) endSim();
  incoming = { code: token, items: rx.items }; showIncoming();
}
function receive(text, extra) {
  const tk = /(?:^|[#?&])t=([A-Za-z0-9_-]{22})$/.exec(String(text).trim()); if (tk) return receiveOnline(tk[1]);
  learn(text, extra); const rx = decode(text); stopCam();
  if (rx?.unknown) return say(T('This bill has a medicine this phone does not know yet. Follow the printed bill.', 'यो बिलमा फोनले नचिनेको औषधि छ। छापिएको बिल हेर्नुहोस्।'));
  if (!rx) return say(T('This is not a Medi-Clock QR.', 'यो Medi-Clock को QR होइन।'));
  if (S.rx.some(r => r.code === rx.code)) { tab = 'today'; render(); return say(T('This bill is already added.', 'यो बिल पहिल्यै राखिएको छ।')); }
  if (sim) endSim();
  incoming = rx; showIncoming();
}
function showIncoming() {
  dlg.dataset.kind = 'in';
  dlg.innerHTML = `<h1 id="dlgT">${T('Are these your medicines?', 'यी तपाईंका औषधि हुन्?')}</h1><p style="margin:6px 0 12px">${T('Check each picture with the packet in your hand.', 'हातको बट्टासँग हरेक तस्बिर मिलाउनुहोस्।')}</p>
    ${incoming.items.map(it => { const m = byId(it.id); return `<div class="dose"><div>${pack(m)}</div><div><h3>${m.name} ${m.mg}</h3><div>${m.co}</div><div>${sched(it)}</div></div></div>`; }).join('')}
    <button class="btn wide" data-a="accept">${T('Yes, set my reminders', 'हो, समय सम्झाउनुहोस्')}</button><button class="lnk wide" data-a="reject">${T('No, something is different', 'होइन, फरक छ')}</button>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
function accept() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), s = S.times.findIndex(t => mins(t) > m);
  S.rx.push({ ...incoming, d0: s < 0 ? addDay(ymd(n), 1) : ymd(n), s0: Math.max(0, s) });
  incoming = null; save(); dlg.close(); tab = 'today'; render(); scrollTo(0, 0);
  say(T('Reminders are set.', 'सम्झाउने समय राखियो।'));
  if ('Notification' in window && Notification.permission === 'default') try { Notification.requestPermission()?.catch?.(() => {}); } catch (e) {}
}

// ---- Camera and photo scanning
const lib = () => window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../vendor/jsQR.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
function readQR(src, w, h) { const k = Math.min(1, 1000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.drawImage(src, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height); return jsQR(d.data, d.width, d.height)?.data; }
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; const c = $('#cam'); if (c) c.innerHTML = ''; }
async function scan() {
  try {
    await lib(); stopCam();
    const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (!$('#cam')) return got.getTracks().forEach(t => t.stop());
    stream = got; $('#cam').innerHTML = '<video playsinline muted></video>'; const v = $('#cam video'); v.srcObject = got; await v.play();
    const loop = () => { if (stream !== got) return; const t = v.videoWidth && readQR(v, v.videoWidth, v.videoHeight); if (t) receive(t); else setTimeout(loop, 200); }; loop();
  } catch (e) { stopCam(); say(T('The camera could not open. Use your phone\'s own camera, or a photo of the QR.', 'क्यामेरा खुलेन। फोनकै क्यामेरा वा QR को फोटो प्रयोग गर्नुहोस्।')); }
}
async function photo(f) { try { await lib(); const b = await createImageBitmap(f), t = readQR(b, b.width, b.height); t ? receive(t) : say(T('No QR found in that photo.', 'त्यो फोटोमा QR भेटिएन।')); } catch (e) { say(T('That photo could not be opened.', 'त्यो फोटो खुलेन।')); } }

// ---- Reminders
let audio;
function chime() { try { audio ??= new AudioContext(); audio.resume(); [660, 880, 990].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .22; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5); }); } catch (e) {} }
function remind(s) {
  const list = today().filter(d => d.s === s && !taken()[d.key]); if (!list.length) return;
  dlg.dataset.kind = 'r'; dlg.dataset.s = s;
  dlg.innerHTML = `<div class="hero h${s}"><div style="display:flex;gap:9px;align-items:center;font-weight:600">${icon(s)}${L(SLOTS[s])}</div><div class="clock">${clock(S.times[s])}</div><h1 id="dlgT">${T('Time for your medicine', 'औषधि खाने समय भयो')}</h1></div>${today().filter(d => d.s === s).map(doseCard).join('')}
    <button class="btn alt wide" data-a="snooze">${T('Remind me in 10 minutes', '१० मिनेटपछि सम्झाउनुहोस्')}</button>`;
  if (!dlg.open) { dlg.showModal(); chime(); if (!sim && 'Notification' in window && Notification.permission === 'granted') try { new Notification('Medi-Clock', { body: T('Time for your medicine', 'औषधि खाने समय भयो') }); } catch (e) {} }
}
function check() {
  if (dlg.open) return;
  const day = sim ? 'sim' : ymd(new Date()), m = nowMin();
  for (const g of groups()) {
    const k = day + g.s, due = alerted[k] ?? mins(S.times[g.s]);
    if (m >= due && m - due < 60 && g.list.some(d => !taken()[d.key])) { alerted[k] = Infinity; return remind(g.s); }
  }
}
function tick() { if (sim) return; const t = ymd(new Date()) + nowMin(); if (t !== lastMin) { lastMin = t; if (tab === 'today' && S.rx.length && !dlg.open) render(); } check(); }
setInterval(tick, 5000);

// ---- "Play the day": a fast pretend day. Its ticks are never saved.
function startSim() {
  const f = Math.min(...groupsAll().map(s => mins(S.times[s])));
  sim = { min: Math.max(0, f - 40), taken: {} }; Object.keys(alerted).filter(k => k.startsWith('sim')).forEach(k => delete alerted[k]);
  sim.last = Math.max(...groupsAll().map(s => mins(S.times[s]))) + 20; tab = 'today'; open = null; render(); scrollTo(0, 0);
  sim.t = setInterval(() => {
    if (dlg.open) return;
    if (sim.min >= sim.last) { clearInterval(sim.t); return say(T('That was one full day. Press Stop to go back.', 'एक दिन पूरा भयो। फर्कन रोक्नुहोस् थिच्नुहोस्।')); }
    sim.min += 2; const c = $('#simT'); if (c) c.textContent = clock(hhmm(sim.min)); check();
  }, 40);
}
const groupsAll = () => [...new Set(S.rx.flatMap(r => r.items.flatMap(i => i.slots)))];
function endSim() { clearInterval(sim.t); sim = null; if (dlg.open) dlg.close(); $('#say').textContent = ''; render(); }

function calendar() {
  const e = t => t.replace(/[\\;,]/g, '\\$&'), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const by = {}; all().filter(d => !S.taken[d.key] && new Date(d.day + 'T' + S.times[d.s]) > new Date()).forEach(d => (by[d.day + '|' + d.s] ??= []).push(d));
  const ev = Object.entries(by).map(([k, l]) => { const [day, s] = k.split('|'), txt = l.map(d => { const m = byId(d.it.id); return `${m.name} ${m.mg}: ${amount(m, d.it.amt, S.ne)}, ${foodTxt(d.it)}`; });
    return ['BEGIN:VEVENT', `UID:${day}-${s}-${S.rx[0].code}@mediclock`, 'DTSTAMP:' + stamp, `DTSTART:${day.replace(/-/g, '')}T${S.times[s].replace(':', '')}00`, 'DURATION:PT10M', 'SUMMARY:' + e(T('Medicine time (sample)', 'औषधि खाने समय (नमुना)')), 'DESCRIPTION:' + txt.map(e).join('\\n'), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Medi-Clock', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'); });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Medi-Clock//Sample//EN', ...ev, 'END:VCALENDAR', ''].join('\r\n');
}
function read(id) {
  const m = byId(id), u = new SpeechSynthesisUtterance([m.name + ' ' + m.mg, info(m.use), ...items(id).map(sched), info(m.care)].join('. '));
  const v = speechSynthesis.getVoices(), pick = S.ne ? v.find(x => /^ne/.test(x.lang)) || v.find(x => /^hi/.test(x.lang)) : v.find(x => /^en/.test(x.lang));
  if (S.ne && !pick) return say('यो फोनमा नेपाली आवाज छैन।');
  if (pick) u.voice = pick; u.lang = pick?.lang || 'en-US'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const refresh = () => { render(); if (dlg.open && dlg.dataset.kind === 'r') { const s = +dlg.dataset.s; if (today().some(d => d.s === s && !taken()[d.key])) remind(s); else dlg.close(); } };
const ACT = {
  lang() { S.ne ^= 1; save(); render(); }, scan, back() { open = null; render(); }, add() { tab = 'start'; render(); },
  try() { receive('r=1.sample22.1-10-9-1-5_2-10-11-1-7_6-10-1-3-30'); }, accept, reject() { incoming = null; dlg.close(); say(T('Nothing was added. Show the packets to your pharmacist.', 'केही राखिएन। बट्टा फार्मासिस्टलाई देखाउनुहोस्।')); },
  snooze() { alerted[(sim ? 'sim' : ymd(new Date())) + dlg.dataset.s] = nowMin() + 10; dlg.close(); }, sim: startSim, simEnd: endSim,
  ics() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([calendar()], { type: 'text/calendar' })); a.download = 'medi-clock.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  wipe() { if (sim) endSim(); dlg.dataset.kind = 'w'; dlg.innerHTML = `<h1 id="dlgT">${T('Remove all medicines?', 'सबै औषधि हटाउने?')}</h1><p>${T('Reminders and history will be erased.', 'सम्झाउने समय र विवरण मेटिनेछ।')}</p><button class="btn wide" data-a="wipeYes">${T('Remove', 'हटाउनुहोस्')}</button><button class="btn alt wide" data-a="close">${T('Keep them', 'राख्नुहोस्')}</button>`; dlg.showModal(); },
  wipeYes() { MC.custom = []; MC.photos = {}; store.set('pmeds', []); store.set('pphotos', {}); S.rx = []; S.taken = {}; alerted = {}; save(); dlg.close(); render(); }, close() { dlg.close(); }, retry() { dlg.close(); receiveOnline(waiting); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.a) ACT[d.a]();
  else if (d.tab) { tab = d.tab; open = null; render(); scrollTo(0, 0); }
  else if (d.take) { taken()[d.take] = hhmm(nowMin()); if (!sim) save(); refresh(); }
  else if (d.undo) { delete taken()[d.undo]; if (!sim) save(); refresh(); }
  else if (d.open) { if (dlg.open) return; open = +d.open; tab = 'meds'; render(); scrollTo(0, 0); }
  else if (d.read) read(+d.read);
});
document.addEventListener('change', e => {
  if (e.target.id === 'photo' && e.target.files[0]) photo(e.target.files[0]);
  if (e.target.dataset.time) { const t = [...S.times]; t[e.target.dataset.time] = e.target.value;
    if (e.target.value && t.every((x, i) => !i || mins(x) > mins(t[i - 1]))) { S.times = t; alerted = {}; save(); say(T('Saved.', 'राखियो।')); } else { e.target.value = S.times[e.target.dataset.time]; say(T('Times must go in order from morning to night.', 'समय बिहानदेखि रातिसम्म क्रमैले हुनुपर्छ।')); } }
});
const hash = () => { if (location.hash.length > 1) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); receive(h); } };
addEventListener('hashchange', hash);
addEventListener('message', e => { if (e.source === parent && parent !== window && typeof e.data?.mediclock === 'string') receive(e.data.mediclock, e.data); });
render(); hash(); tick();
