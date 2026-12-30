/* Medi-Clock shared part: medicines, packet drawings and the QR format.
   SAMPLE DATA: brand names, prices and packets are invented, and the medicine
   text has not been checked by a pharmacist. Never use it for real patients. */
(function (w) {
  // t = [English, Nepali]
  const MEDS = [
    { id: 1, name: 'Jworin', co: 'Momo Pharma', mg: '500 mg', gen: 'Paracetamol', form: 'tablet', price: 2, stock: 400, c: '#d6402f', c2: '#ffe3dc',
      use: ['For fever and pain.', 'ज्वरो र दुखाइको लागि।'],
      care: ['Many cold and flu medicines also contain paracetamol. Do not take them together.', 'रुघाखोकीका धेरै औषधिमा पनि पारासिटामोल हुन्छ। सँगै नखानुहोस्।'] },
    { id: 2, name: 'Kitanu-X', co: 'Dhaka Topi Labs', mg: '500 mg', gen: 'Amoxicillin', form: 'capsule', price: 12, stock: 180, c: '#7a2f86', c2: '#f4e2f6',
      use: ['An antibiotic. It fights infection from bacteria.', 'एन्टिबायोटिक। ब्याक्टेरियाको सङ्क्रमणसँग लड्छ।'],
      care: ['Do not take it if you are allergic to penicillin. Take it for all the days you were told.', 'पेनिसिलिनको एलर्जी भए नखानुहोस्। भनिएको सबै दिन खानुहोस्।'] },
    { id: 3, name: 'Hachyin', co: 'Momo Pharma', mg: '10 mg', gen: 'Cetirizine', form: 'tablet', price: 4, stock: 250, c: '#1579a8', c2: '#dcf1fa',
      use: ['For allergy: sneezing, runny nose and itching.', 'एलर्जीको लागि: हाच्छ्युँ, सिँगान र चिलाउने।'],
      care: ['It can make you sleepy. Do not drive if you feel sleepy.', 'निद्रा लाग्न सक्छ। निद्रा लागे सवारी नचलाउनुहोस्।'] },
    { id: 4, name: 'Petara', co: 'Lalupate Remedies', mg: '20 mg', gen: 'Omeprazole', form: 'capsule', price: 8, stock: 200, c: '#c2467e', c2: '#fde4ef',
      use: ['Lowers acid in the stomach.', 'पेटको अम्ल घटाउँछ।'],
      care: ['Swallow it whole. Do not chew or crush it.', 'सिङ्गै निल्नुहोस्। नचपाउनुहोस्, नपिस्नुहोस्।'] },
    { id: 5, name: 'Mithora', co: 'Dhaka Topi Labs', mg: '500 mg', gen: 'Metformin', form: 'tablet', price: 5, stock: 300, c: '#2f7d3b', c2: '#e1f3e2',
      use: ['For diabetes. It helps control blood sugar.', 'मधुमेहको लागि। रगतको चिनी नियन्त्रणमा मद्दत गर्छ।'],
      care: ['Do not stop it without asking your doctor.', 'डाक्टरलाई नसोधी बन्द नगर्नुहोस्।'] },
    { id: 6, name: 'Muturin', co: 'Lalupate Remedies', mg: '5 mg', gen: 'Amlodipine', form: 'tablet', price: 6, stock: 240, c: '#23418f', c2: '#e0e8fb',
      use: ['For high blood pressure.', 'उच्च रक्तचापको लागि।'],
      care: ['It can cause dizziness or swollen ankles. Do not stop it without asking your doctor.', 'रिँगटा लाग्न वा गोलीगाँठो सुन्निन सक्छ। डाक्टरलाई नसोधी बन्द नगर्नुहोस्।'] },
    { id: 7, name: 'Muturin', co: 'Lalupate Remedies', mg: '10 mg', gen: 'Amlodipine', form: 'tablet', price: 9, stock: 24, c: '#23418f', c2: '#e0e8fb',
      use: ['For high blood pressure.', 'उच्च रक्तचापको लागि।'],
      care: ['It can cause dizziness or swollen ankles. Do not stop it without asking your doctor.', 'रिँगटा लाग्न वा गोलीगाँठो सुन्निन सक्छ। डाक्टरलाई नसोधी बन्द नगर्नुहोस्।'] },
    { id: 8, name: 'Dukhnil', co: 'Momo Pharma', mg: '400 mg', gen: 'Ibuprofen', form: 'tablet', price: 3, stock: 260, c: '#d9720b', c2: '#ffecd6',
      use: ['For pain and swelling.', 'दुखाइ र सुन्निएकोको लागि।'],
      care: ['Ask first if you have a stomach ulcer or kidney problem, or are pregnant.', 'पेटको अल्सर, मिर्गौलाको समस्या वा गर्भवती भए पहिले सोध्नुहोस्।'] },
    { id: 9, name: 'Khokira', co: 'Dhaka Topi Labs', mg: '100 ml bottle', str: '30 mg/5 ml', gen: 'Ambroxol syrup', form: 'syrup', price: 120, stock: 30, bottle: 100, c: '#8c3b1b', c2: '#fae5da',
      use: ['For cough with phlegm. It makes the phlegm thinner.', 'खकार आउने खोकीको लागि। खकार पातलो बनाउँछ।'],
      care: ['Measure with the cup that comes in the box, not a kitchen spoon.', 'भान्साको चम्चाले होइन, बट्टामा आएको कपले नाप्नुहोस्।'] },
    { id: 10, name: 'Raktiva', co: 'Lalupate Remedies', mg: 'Iron + Folic', nomatch: 1, gen: 'Iron and folic acid', form: 'tablet', price: 3, stock: 320, c: '#9d1f3a', c2: '#fbdfe5',
      use: ['For low iron in the blood.', 'रगतमा आइरन कम भएकोको लागि।'],
      care: ['Do not take it with tea or milk. Dark stool is common.', 'चिया वा दूधसँग नखानुहोस्। कालो दिसा हुनु सामान्य हो।'] }
  ];
  // The same medicines from other (invented) companies, so there is something to compare
  [[11, 'Tatojau', 1, 'Lalupate Remedies', 1.5, 220, '#0c7c74', '#d9f3f0'], [12, 'Jwarbye', 1, 'Dhaka Topi Labs', 3, 90, '#5a3fa0', '#e9e3f8'],
   [13, 'Kiranash', 2, 'Momo Pharma', 9, 150, '#1b6fb5', '#dfeefa'], [14, 'Chhinkband', 3, 'Dhaka Topi Labs', 3, 160, '#b0531a', '#fbe8da']]
    .forEach(([id, name, from, co, price, stock, c, c2]) => MEDS.push({ ...MEDS.find(m => m.id === from), id, name, co, price, stock, c, c2 }));
  const AMTS = { tablet: [0.5, 1, 1.5, 2], capsule: [1, 2], syrup: [2.5, 5, 10, 15] };
  const SLOTS = [['Morning', 'बिहान'], ['Afternoon', 'दिउँसो'], ['Evening', 'साँझ'], ['Night', 'राति']];
  const FOOD = [['Before food', 'खाना खानुअघि'], ['After food', 'खाना खाएपछि'], ['With food', 'खानासँगै'], ['With or without food', 'खाना खाएर वा नखाई']];
  const TIMES = ['08:00', '13:00', '18:00', '21:00'];
  // Medicines and photos a pharmacy adds. Each side fills these in for itself.
  const all = () => MEDS.concat(w.MC.custom);
  const byId = id => all().find(m => m.id === +id);
  const photoBase = w.MC_CONFIG ? w.MC_CONFIG.url + '/storage/v1/object/public/packets/' : null;
  const okPath = p => typeof p === 'string' && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(p);
  const okPhoto = p => typeof p === 'string' && p.length < 400000 && (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p) || (!!photoBase && p.startsWith(photoBase) && okPath(p.slice(photoBase.length))));
  const text = (v, n) => String(v ?? '').replace(/[<>]/g, '').replace(/'/g, '’').replace(/"/g, '”').replace(/\s+/g, ' ').trim().slice(0, n);
  // Turns anything typed or received into a safe medicine record, or null
  // db: the record comes from the online database, where a shared medicine may have no price here yet
  function cleanMed(r, db) {
    if (!r || typeof r !== 'object') return null;
    const m = { id: +r.id, name: text(r.name, 40), co: text(r.co, 50), gen: text(r.gen, 60), mg: text(r.mg, 30), form: r.form, price: db && r.price == null ? null : +r.price, stock: 0,
      c: '#08694f', c2: '#dff1ea', use: [text(r.use?.[0], 250), text(r.use?.[1], 250)], care: [text(r.care?.[0], 250), text(r.care?.[1], 250)] };
    if (db) { m.str = r.str ? text(r.str, 30) : undefined; m.nomatch = !!r.nomatch; for (const k of ['c', 'c2']) if (/^#[0-9a-f]{6}$/i.test(r[k])) m[k] = r[k]; }
    if (!Number.isInteger(m.id) || (db ? m.id < 1 || m.id > 2e9 : m.id < 100000 || m.id > 999999) || !m.name || !m.co || !m.gen || !m.mg || !Object.hasOwn(AMTS, m.form) || !(m.price >= 0 && m.price < 1e6)) return null;
    if (m.form === 'syrup') { m.bottle = +r.bottle; if (!(Number.isInteger(m.bottle) && m.bottle >= 10 && m.bottle <= 1000)) return null; }
    return m;
  }
  const fromDb = r => cleanMed({ ...r, use: [r.use_en, r.use_ne], care: [r.care_en, r.care_ne] }, true);
  const norm = t => String(t).toLowerCase().replace(/\s+/g, '');
  // Only an exact match counts: same ingredient, same strength, same form
  const same = (a, b) => a.id !== b.id && !a.nomatch && !b.nomatch && a.form === b.form && norm(a.gen) === norm(b.gen) && norm(a.str || a.mg) === norm(b.str || b.mg);
  const lookalike = m => all().find(x => x.id !== m.id && norm(x.name) === norm(m.name) && norm(x.mg) !== norm(m.mg));
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = (n, l) => l ? String(n).replace(/\d/g, d => '०१२३४५६७८९'[d]) : String(n);
  const frac = a => ({ 0.5: '½', 1.5: '1½' }[a] || String(a));
  function amount(m, a, l) {
    const n = num(frac(a), l);
    if (m.form === 'syrup') return n + (l ? ' मिलि' : ' ml');
    if (l) return n + (m.form === 'tablet' ? ' चक्की' : ' क्याप्सुल');
    return n + ' ' + m.form + (a > 1 ? 's' : '');
  }
  // How many tablets, capsules or bottles to hand over
  function qty(it) {
    const m = byId(it.id), t = it.amt * it.slots.length * it.days;
    return Math.ceil(m.bottle ? t / m.bottle : t);
  }

  /* QR format: r=1.<prescription code>.<id-amount*10-slots-food-days>_...
     It never holds the patient's name or phone. A real launch should replace
     this with a random link that looks the details up on a server. */
  const encode = (code, items) => 'r=1.' + code + '.' + items.map(i =>
    [i.id, i.amt * 10, i.slots.reduce((a, s) => a | 1 << s, 0), i.food, i.days].join('-')).join('_');
  function decode(text) {
    const m = /r=1\.([a-z0-9]{8})\.([0-9_-]+)$/.exec(String(text).trim());
    if (!m) return null;
    const items = [];
    for (const p of m[2].split('_')) {
      const v = /^(\d+)-(\d+)-(\d+)-(\d)-(\d+)$/.exec(p); if (!v) return null;
      const [id, a, mask, food, days] = v.slice(1).map(Number), med = byId(id);
      if (!med) return { unknown: true };
      if (!AMTS[med.form].includes(a / 10) || mask < 1 || mask > 15 || food > 3 || days < 1 || days > 90) return null;
      items.push({ id, amt: a / 10, slots: [0, 1, 2, 3].filter(s => mask & 1 << s), food, days });
    }
    return { code: m[1], items };
  }

  function pack(m) {
    const fs = Math.min(27, 165 / m.name.length), label = esc(m.name + ' ' + m.mg + ' packet');
    if (okPhoto(w.MC.photos[m.id])) return `<img class="pack photo" src="${w.MC.photos[m.id]}" alt="${label}">`;
    const head = `<svg class="pack" viewBox="0 0 200 130" role="img" aria-label="${label}">`;
    if (m.form === 'syrup') return head +
      `<ellipse cx="100" cy="121" rx="48" ry="5" fill="#0002"/><rect x="82" y="5" width="36" height="17" rx="3" fill="#f4f4f1" stroke="#b9c2be"/>
      <path d="M86 22h28v8q22 5 22 20v64q0 7-7 7H71q-7 0-7-7V50q0-15 22-20z" fill="#6b2d12"/><rect x="64" y="54" width="72" height="54" fill="#fff"/><rect x="64" y="54" width="72" height="9" fill="${m.c}"/>
      <text x="100" y="80" text-anchor="middle" font-weight="800" font-size="17" fill="${m.c}">${m.name}</text><text x="100" y="92" text-anchor="middle" font-size="8.5" fill="#333">${m.gen}</text><text x="100" y="104" text-anchor="middle" font-weight="800" font-size="11" fill="#222">${m.mg}</text></svg>`;
    let pills = '';
    for (let i = 0; i < 4; i++) pills += m.form === 'capsule'
      ? `<rect x="${108 + i * 20}" y="9" width="10" height="17" rx="5" fill="${m.c}"/><path d="M${108 + i * 20} 17.500h10v3.500a5 5 0 0 1-10 0z" fill="#fff"/>`
      : `<circle cx="${113 + i * 20}" cy="17" r="7" fill="${m.c2}" stroke="${m.c}" stroke-width="1.500"/>`;
    return head + `<ellipse cx="100" cy="122" rx="90" ry="5" fill="#0002"/><rect x="100" y="3" width="86" height="45" rx="5" fill="#c9d1d4" stroke="#a5b0b4"/>${pills}
      <path d="M10 42l10-12h170l-8 12z" fill="${m.c}" opacity=".75"/><path d="M182 42l8-12v76l-8 14z" fill="${m.c}"/><path d="M182 42l8-12v76l-8 14z" fill="#0003"/>
      <rect x="10" y="42" width="172" height="78" fill="#fff"/><rect x="10" y="42" width="172" height="78" fill="${m.c2}"/><path d="M10 96h172v24H10z" fill="${m.c}"/>
      <text x="19" y="70" font-weight="800" font-size="${fs}" fill="${m.c}">${m.name}</text><text x="19" y="86" font-size="11" fill="#333">${m.gen}</text>
      <text x="19" y="113" font-weight="800" font-size="16" fill="#fff">${m.mg}</text><text x="174" y="112" text-anchor="end" font-size="10" fill="#fff">SAMPLE</text></svg>`;
  }
  const ICON = [
    '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 5v4M4.500 9.500l2.500 2M19.500 9.500l-2.500 2"/>',
    '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M18.700 5.300L17 7M7 17l-1.700 1.700"/>',
    '<path d="M3 17h18M7 17a5 5 0 0 1 10 0M6 21h12M12 4v5M9.500 6.500L12 9l2.500-2.500"/>',
    '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'];
  const icon = s => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[s]}</svg>`;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('mediclock.' + k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mediclock.' + k, JSON.stringify(v)); return true; } catch (e) { return false; /* private window or full */ } }
  };
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  w.MC = { custom: [], photos: {}, photoBase, okPath, all, okPhoto, cleanMed, fromDb, same, norm, lookalike, MEDS, AMTS, SLOTS, FOOD, TIMES, byId, esc, num, frac, amount, qty, encode, decode, pack, icon, store, ymd };
})(typeof window === 'undefined' ? globalThis : window);
