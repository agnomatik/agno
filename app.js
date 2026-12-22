// AGNO: tamamen tarayıcıda çalışır, sunucu gerekmez.
// data/universities.js      üniversite kuralları + program listesi
// data/<uni>/<program>.js   o programın dersleri (sadece seçilince yüklenir)
// Kullanıcının notları tarayıcının localStorage'ında durur.
(function () {
  'use strict';
  const D = window.AGNO_DATA, KEY = 'agno.v2';
  const TERMS = [];
  for (let y = 1; y <= 4; y++) { TERMS.push([y + '-1', y + '. Sınıf · Güz']); TERMS.push([y + '-2', y + '. Sınıf · Bahar']); }
  const TINT = ['#C7C3F7', '#D0CDF8', '#D9D6FA', '#E2E0FB', '#EAE8FC', '#F1F0FE', '#ECEEF4', '#E6E8EF', '#DFE2EA'];
  const app = document.getElementById('app');
  let S = load(), edit = { id: null, val: '' }, drag = null, prog = null, loadErr = false;
  const cache = {};
  let q = ''; // bölüm arama kutusu
  let armed = 0; // Sıfırla ilk basışta onay ister
  const mq = window.matchMedia('(max-width:1000px)'); // telefonda dersler açılır satır
  let openRow = false, how = false, pick = false;
  try { pick = !localStorage.getItem(KEY); } catch (e) {} // ilk girişte bölüm seçimi açık gelir
  const fold = t => t.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function found() {
    const w = fold(q).split(/\s+/).filter(Boolean);
    return w.length ? uni().programs.filter(p => { const h = fold(p.name + ' ' + p.fac); return w.every(x => h.includes(x)); })
      .sort((a, b) => w.every(x => fold(b.name).includes(x)) - w.every(x => fold(a.name).includes(x))).slice(0, 8) : [];
  }
  function searchBox() {
    const r = found();
    return '<div class="srch"><input type="search" data-fid="q" data-k="q" value="' + esc(q) + '" placeholder="Bölüm ara…" aria-label="Bölüm ara" autocomplete="off" enterkeyhint="go">' +
      (fold(q).trim() ? '<div class="res">' + (r.length ? r.map(p => '<button data-act="go" data-id="' + esc(p.id) + '">' + esc(p.name) + '<small>' + esc(p.fac) + '</small></button>').join('') : '<div class="sm">Bulunamadı</div>') + '</div>' : '') + '</div>';
  }
  // Sayfayı baştan kurmak yerine sadece değişen yerleri günceller; yazılan kutu yerinde kalır, telefonda klavye kapanıp açılmaz.
  function paint(html) {
    const t = document.createElement('template'); t.innerHTML = html;
    patchKids(app, t.content);
  }
  function patchKids(o, n) {
    const a = Array.from(o.childNodes), b = Array.from(n.childNodes);
    b.forEach((y, i) => {
      const x = a[i];
      if (!x) o.appendChild(y);
      else if (x.nodeName !== y.nodeName) o.replaceChild(y, x);
      else if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; }
      else {
        Array.from(x.attributes).forEach(at => { if (!y.hasAttribute(at.name)) x.removeAttribute(at.name); });
        Array.from(y.attributes).forEach(at => { if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value); });
        const pick = x.nodeName === 'SELECT' ? (y.querySelector('option[selected]') || y.querySelector('option')) : null, val = pick && pick.value;
        patchKids(x, y);
        if (x.nodeName === 'INPUT') { const v = x.getAttribute('value') || ''; if (x.value !== v) x.value = v; }
        else if (pick) x.value = val;
      }
    });
    for (let i = b.length; i < a.length; i++) o.removeChild(a[i]);
  }

  function load() {
    const d = { uni: D.universities[0].id, prog: null, term: '1-1', target: '', prevG: '', prevK: '', prevT: null, old: {}, sel: 0, saved: {}, slots: {}, extra: {} };
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { for (const k in s) d[k] = s[k]; if (!s.tv) d.target = ''; } } catch (e) {}
    d.tv = 1; // hedef boş başlar
    return d;
  }
  // bölüm ya da dönem değişince eski AGNO ve hedef sıfırlanır
  function clearOld() { S.prevG = ''; S.prevK = ''; S.prevT = null; S.target = ''; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = s => { const x = parseFloat(String(s).replace(',', '.')); return isNaN(x) ? null : x; };
  const r2 = x => Math.round(x * 100) / 100;
  const pos = v => Math.max(0, Math.min(100, v));

  const uni = () => D.universities.find(u => u.id === S.uni) || D.universities[0];
  const pinfo = () => uni().programs.find(p => p.id === S.prog) || uni().programs[0];
  const pkey = () => uni().id + '/' + pinfo().id;
  const tIdx = t => TERMS.findIndex(x => x[0] === t);

  // ---- veri yükleme ----
  // Ders satırı: [kod, ad, yerel kredi, AKTS, sınav şablonu no]   Seçmeli yeri: [kod, ad, kredi, AKTS, -1, [havuz no...]]
  window.AGNO_PROG = function (key, p) {
    p.by = {};
    TERMS.forEach(t => (p.terms[t[0]] || []).forEach(r => { if (r[4] !== -1 && !p.by[r[0]]) p.by[r[0]] = { r: r, term: t[0] }; }));
    p.pools.forEach(q => q[1].forEach(r => { if (!p.by[r[0]]) p.by[r[0]] = { r: r, term: null }; }));
    cache[key] = p;
  };
  function loadProg() {
    const k = pkey(); prog = cache[k] || null; loadErr = false;
    if (prog) return render();
    render();
    const s = document.createElement('script');
    s.src = 'data/' + k + '.js';
    s.onload = () => { if (pkey() === k) { prog = cache[k]; render(); } };
    s.onerror = () => { if (pkey() === k) { loadErr = true; render(); } };
    document.head.appendChild(s);
  }

  // ---- dersler ----
  function courses(term) {
    if (!prog) return [];
    const pk = pkey(), out = [];
    (prog.terms[term] || []).forEach((r, i) => {
      if (r[4] === -1) {
        const sk = pk + '/' + term + '#' + i, c = S.slots[sk], hit = c && prog.by[c];
        out.push(hit ? { key: pk + '/' + c + '@' + term, code: c, r: hit.r, slot: r, sk: sk } : { key: sk, code: sk, r: r, slot: r, sk: sk });
      } else out.push({ key: pk + '/' + r[0], code: r[0], r: r });
    });
    (S.extra[pk + '/' + term] || []).forEach(x => {
      if (x.id) out.push({ key: pk + '/' + x.id, code: x.id, r: ['', 'Yeni ders', 3, 0, null], extra: x, tag: 'elle eklendi' });
      else if (prog.by[x.code]) {
        const h = prog.by[x.code];
        out.push({ key: pk + '/' + x.code + '@' + term, code: x.code, r: h.r, extra: x, tag: h.term === null ? 'seçmeli' : tIdx(h.term) > tIdx(term) ? 'üstten' : 'alttan' });
      }
    });
    return out.filter(c => !(S.saved[c.key] && S.saved[c.key].hidden));
  }
  const vizeler = ex => ex.filter(e => e.t === 'v');
  const sumW = a => a.reduce((s, e) => s + (num(e.w) || 0), 0);
  // toplamı (total) listeye mevcut oranlarla, oran yoksa eşit böler
  function spread(list, total, equal) {
    if (!list.length) return;
    total = Math.max(0, total);
    const s = sumW(list); let left = total;
    list.forEach((e, i) => {
      const w = i === list.length - 1 ? left : r2(!equal && s > 0 ? total * (num(e.w) || 0) / s : total / list.length);
      e.w = String(r2(w)); left = r2(left - w);
    });
  }
  function renumber(ex) { vizeler(ex).forEach((e, i) => { if (/^Vize \d+$/.test(e.n)) e.n = 'Vize ' + (i + 1); }); }
  // şablon: [vize sayısı, vize toplam %, [[ad, %]...], final %]
  function makeExams(tp) {
    const u = uni(); tp = tp || u.defaultExams;
    const ex = [];
    for (let i = 0; i < tp[0]; i++) ex.push({ t: 'v', n: 'Vize ' + (i + 1), w: '0', v: '' });
    spread(ex, tp[1], true);
    tp[2].forEach(o => ex.push({ t: 'o', n: o[0], w: String(o[1]), v: '' }));
    if (tp[3]) ex.push({ t: 'f', n: 'Final', w: String(tp[3]), v: '' });
    return ex;
  }
  const tpl = c => (c.r[4] === null || c.r[4] === -1 || c.r[4] === undefined) ? null : prog.exams[c.r[4]];
  function cstate(c) {
    return S.saved[c.key] || (S.saved[c.key] = { name: c.r[1], k: String(c.r[2]), ex: makeExams(tpl(c)), cuts: uni().defaultCuts.slice() });
  }
  function info(c) {
    const u = uni(), s = S.saved[c.key] || { name: c.r[1], k: String(c.r[2]), ex: makeExams(tpl(c)), cuts: u.defaultCuts };
    let sum = 0, We = 0, W = 0, fin = null;
    s.ex.forEach(e => { const w = num(e.w) || 0, v = num(e.v); W += w; if (v !== null && w > 0) { sum += w * v; We += w; } if (e.t === 'f') fin = e; });
    W = r2(W); We = r2(We);
    const avg = We > 0 ? sum / We : null, fv = fin ? num(fin.v) : null;
    const finFail = fv !== null && fv < u.finalMin;
    let li = null;
    if (avg !== null) {
      li = s.cuts.length;
      for (let i = 0; i < s.cuts.length; i++) if (avg >= s.cuts[i]) { li = i; break; }
      if (finFail || avg < u.avgMin) li = Math.max(li, u.lastPass + 1);
    }
    return { c, s, sum, We, W, R: r2(W - We), avg, li, k: num(s.k) || 0, fin, fv, finFail };
  }
  const onlyFinal = x => !!x.fin && x.fv === null && Math.abs(x.R - (num(x.fin.w) || 0)) < 0.01;
  // i. harf için kalan sınavlardan gereken ortalama (100'den büyükse artık mümkün değil)
  function needFor(x, i) {
    const u = uni(), pass = i <= u.lastPass;
    if (pass && x.finFail) return Infinity;
    const q = (x.s.cuts[i] * x.W - x.sum) / x.R;
    return pass && onlyFinal(x) ? Math.max(q, u.finalMin) : q;
  }
  function setCut(s, i, x) {
    const n = s.cuts.length, u = uni();
    let lo = i < n - 1 ? s.cuts[i + 1] + 1 : 1; if (i <= u.lastPass) lo = Math.max(lo, u.avgMin);
    const hi = i > 0 ? s.cuts[i - 1] - 1 : 100;
    s.cuts[i] = Math.round(Math.max(lo, Math.min(hi, x)) * 10) / 10;
  }

  // ---- çizim ----
  const opt = (v, t, cur) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>';
  const cOpt = (r, cur) => opt(r[0], r[0] + ' · ' + r[1] + ' (' + r[2] + ' kr)', cur);
  const grp = (l, inner) => inner ? '<optgroup label="' + esc(l) + '">' + inner + '</optgroup>' : '';

  function render() {
    const ae = document.activeElement, fid = ae && ae.dataset ? ae.dataset.fid : null;
    const ss = fid && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
    const u = uni(), P = pinfo(), L = u.scale.map(x => x[0]), GP = u.scale.map(x => x[1]);

    const fac = []; u.programs.forEach(p => { let f = fac.find(x => x[0] === p.fac); if (!f) fac.push(f = [p.fac, '']); f[1] += opt(p.id, p.name, P.id); });
    const tName = TERMS[tIdx(S.term)][1].replace('. Sınıf · ', '. sınıf ');
    const top = '<div class="top' + (pick ? ' open' : '') + '"><div class="logo">agnomatik<span>.</span></div>' +
      '<button class="sum" data-act="pills" aria-expanded="' + pick + '"><span><b>' + esc(P.name) + '</b><small>' + esc(tName) + '</small></span><i>' + (pick ? 'Kapat' : 'Değiştir') + '</i></button><div class="pills">' +
      '<select data-sel="uni" data-fid="s-uni" aria-label="Üniversite">' + D.universities.map(x => opt(x.id, x.name, u.id)).join('') + '</select>' + searchBox() +
      '<select data-sel="prog" data-fid="s-prog" aria-label="Bölüm">' + fac.map(f => grp(f[0], f[1])).join('') + '</select>' +
      '<select data-sel="term" data-fid="s-term" aria-label="Sınıf ve dönem">' + TERMS.map(t => opt(t[0], t[1], S.term)).join('') + '</select>' +
      '<button class="btn reset' + (armed ? ' del' : '') + '" data-act="reset">' + (armed ? 'Emin misin? Tekrar bas' : 'Sıfırla') + '</button></div></div>';
    if (!prog) {
      paint('<div class="wrap">' + top + '<div class="card"><div class="sm" style="padding:40px 0;text-align:center">' +
        (loadErr ? 'Bu bölümün ders dosyası açılamadı (data/' + esc(pkey()) + '.js).' : 'Dersler yükleniyor…') + '</div></div></div>');
      return;
    }

    const cl = courses(S.term);
    if (S.sel >= cl.length) S.sel = Math.max(0, cl.length - 1);
    const inf = cl.map(info);

    // AGNO: eski AGNO girildiyse kapsadığı dönemler oradan alınır (kredi müfredattan otomatik),
    // sonraki dönemler tek tek; aynı ders tekrar alındıysa son alınan geçerli
    const pg = num(S.prevG);
    if (pg !== null && S.prevT === null && tIdx(S.term) > 0) S.prevT = tIdx(S.term);
    const pt = S.prevT === null ? tIdx(S.term) : S.prevT;
    const done = new Map(), oldC = new Map(), retake = new Map();
    TERMS.forEach((t, ti) => courses(t[0]).forEach(c => {
      if (pg !== null && ti < pt) { oldC.set(c.code, info(c).k); return; }
      const h = prog.by[c.code];
      if (pg !== null && h && h.term !== null && tIdx(h.term) < pt) retake.set(c.code, info(c).k);
      if (!S.saved[c.key]) return; const x = info(c); if (x.li !== null) done.set(c.code, { g: GP[x.li], k: x.k, t: ti });
    }));
    let auto = 0; oldC.forEach(k => { auto += k; });
    const oldOf = code => { const v = S.old[pkey() + '/' + code]; return v === undefined ? String(GP.length - 1) : v; };
    const manual = num(S.prevK) !== null;
    if (!manual) retake.forEach((k, code) => { if (oldOf(code) === 'yok') auto -= k; });
    const pk = manual ? num(S.prevK) : r2(auto), hasPrev = pg !== null && pk > 0;
    let pts = hasPrev ? pg * pk : 0, cr = hasPrev ? pk : 0;
    const pend = new Map(); // tekrar alınan ama yeni notu henüz olmayan dersler
    if (hasPrev) retake.forEach((k, code) => {
      const v = oldOf(code); if (v === 'yok') return;
      const o = { g: GP[+v], k: k };
      if (done.has(code)) { pts -= o.g * k; cr -= k; } else pend.set(code, o);
    });
    done.forEach(d => { pts += d.g * d.k; cr += d.k; });
    const agno = cr ? pts / cr : 0;
    let yp = 0, yc = 0;
    inf.forEach(x => { if (x.li !== null) { yp += GP[x.li] * x.k; yc += x.k; } });
    const goal = hasPrev && tIdx(S.term) < pt
      ? { msg: 'Bu dönem eski AGNO’na dahil. Hedef planı için şu anki dönemini seç.', rows: '' }
      : plan(inf, done, pend, pts, cr, L, GP, u);
    const sc = cl[S.sel];
    const oldSel = sc && hasPrev && tIdx(S.term) >= pt && retake.has(sc.code)
      ? '<label class="slot"><span>Bu dersin eski AGNO’ndaki notu neydi?</span><select class="in" data-sel="old" data-fid="old">' +
        L.map((l, i) => opt(String(i), l, oldOf(sc.code))).join('') + opt('yok', 'Hiç almadım', oldOf(sc.code)) + '</select></label>' : '';

    // sol liste
    const list = cl.map((c, i) => {
      const x = inf[i], on = i === S.sel && (!mq.matches || openRow), tag = c.tag || (c.slot && c.code === c.sk ? 'ders seç' : c.slot ? 'seçmeli' : '');
      return '<button class="crs' + (on ? ' on' : '') + '" data-act="pick" data-i="' + i + '"' + (mq.matches ? ' aria-expanded="' + on + '"' : '') + '><div class="grow"><div class="nm">' + esc(x.s.name) + (tag ? ' <span class="tag">' + tag + '</span>' : '') +
        '</div><div class="sb">' + (c.r[0] && c.code !== c.sk ? esc(c.r[0]) + ' · ' : '') + esc(x.s.k) + ' kredi · ' + (x.avg === null ? 'not yok' : 'ort. ' + x.avg.toFixed(1)) +
        '</div></div><div class="badge' + (x.li === null ? '' : x.li > u.lastPass ? ' bad' : ' on') + '">' + (x.li === null ? '–' : L[x.li]) + '</div></button>';
    });
    const ti = tIdx(S.term), used = new Set(cl.map(c => c.code));
    const termOpts = t => grp(t[1], (prog.terms[t[0]] || []).filter(r => r[4] !== -1 && !used.has(r[0])).map(r => cOpt(r)).join(''));
    const up = TERMS.slice(ti + 1).map(termOpts).join(''), down = TERMS.slice(0, ti).map(termOpts).join('');
    const poolO = a => a.map(i => grp(prog.pools[i][0], prog.pools[i][1].map(r => cOpt(r)).join(''))).join('');
    const addSel = (id, t, inner) => '<select class="add" data-sel="add" data-fid="' + id + '" aria-label="' + t + '"' + (inner ? '' : ' disabled') + '><option value="">+ ' + t + '</option>' + inner + '</select>';
    const nHid = countHidden();
    const adders = addSel('a-up', 'Üstten ders ekle', up) + addSel('a-down', 'Alttan ders ekle', down) +
      addSel('a-oth', 'Seçmeli / başka ders ekle', opt('*', 'Listede yok, elle ekleyeceğim') + poolO(prog.pools.map((_, i) => i))) +
      (nHid ? '<button class="btn" data-act="unhide">Silinen ' + nHid + ' dersi geri getir</button>' : '');

    const rows = list.map((h, i) => h + (mq.matches && openRow && i === S.sel ? '<div class="card inline' + (cl[i].extra && cl[i].extra.id ? ' manual' : '') + '">' + detail(inf[i], L, u, poolO, oldSel) + '</div>' : '')).join('');
    const yano = yc ? (yp / yc).toFixed(2) : '–', gen = cr ? agno.toFixed(2) : '–';
    const goalCard = '<div class="card side" id="hedef"><div class="row" style="justify-content:space-between"><b class="h">Hedef AGNO</b><input class="tg" data-fid="target" data-k="target" value="' + esc(S.target) + '" placeholder="yaz" inputmode="decimal" aria-label="Hedef AGNO"></div><div class="msg">' + esc(goal.msg) + '</div>' + goal.rows + '</div>';
    const oldCard = '<div class="card side"><b class="h">Eski dönemler</b><div class="row"><input class="in c" style="width:90px" data-fid="prevG" data-k="prevG" value="' + esc(S.prevG) + '" placeholder="AGNO" inputmode="decimal" aria-label="Önceki AGNO"><input class="in c" style="width:90px" data-fid="prevK" data-k="prevK" value="' + esc(S.prevK) + '" placeholder="' + (pt ? r2(auto) : 'kredi') + '" inputmode="decimal" aria-label="Önceki toplam kredi"><span class="sm">kredi</span></div>' +
      (pg !== null && !pt ? '<div class="alert">Henüz hesaba katılmadı. Bu AGNO hangi döneme kadar, aşağıdan seç.</div>' : '') +
      '<select class="in" data-sel="prevT" data-fid="prevT" aria-label="Bu AGNO hangi döneme kadar">' + (pt ? '' : opt('0', 'Bu AGNO hangi döneme kadar?', '0')) + TERMS.slice(0, 7).map((t, i) => opt(String(i + 1), t[1] + ' sonu itibarıyla', String(pt))).join('') + '</select>' +
      '<div class="sm">AGNO’nu yaz, kredi otomatik gelir.</div></div>';
    const howBox = '<div class="how"><button class="link" data-act="how" aria-expanded="' + how + '">Nasıl hesaplanıyor?</button>' + (how ? '<div class="sm"><p>' + u.note + '</p><p>Harf çubuğunun altındaki “≥” sayıları, o harf için kalan sınavlardan ortalama kaç gerektiğidir. Geçmek için finalden en az ' + u.finalMin + ' şart. Sınırlar tahmini, hocanın çanına göre kaydır. Bütünlemeye girersen final yerine büt notunu yaz.</p><p>Eski dönemlerde kredi müfredattan hesaplanır; transkriptin farklıysa elle yaz. Kapsanan dönemlere tek tek girdiğin notlar ayrıca sayılmaz.</p></div>' : '') + '</div>';
    const listCol = '<div class="col"><div class="list">' + rows + '</div><div class="adds">' + adders + '</div></div>';
    paint('<div class="wrap">' + top + (mq.matches
      ? '<div class="grid">' + listCol + '<div class="col side-col">' + goalCard + oldCard + '</div></div>'
      : '<div class="grid">' + listCol + '<div class="card">' + (cl[S.sel] ? detail(inf[S.sel], L, u, poolO, oldSel) : '<div class="sm" style="padding:40px 0;text-align:center">Bu dönemde ders yok. Soldan ders ekleyebilirsin.</div>') + '</div>' +
        '<div class="col side-col"><div class="hero"><div>Genel ortalama (AGNO)</div><div class="n">' + gen + '</div><div class="h2">Bu dönem (YANO): <b>' + yano + '</b></div><div class="h2">' + r2(cr) + ' kredi hesaba katıldı</div></div>' + goalCard + oldCard + '</div></div>') +
      howBox + (mq.matches ? '<div class="bar" id="bar"><div><small>AGNO</small><b class="bn">' + gen + '</b></div><div><small>Bu dönem</small><b>' + yano + '</b></div><button data-act="goal">Hedef' + (num(S.target) === null ? '' : ' ' + esc(S.target)) + '</button></div>' : '') + '</div>');
    lift();

    if (fid) {
      const el = app.querySelector('[data-fid="' + fid + '"]');
      if (el && el !== document.activeElement) { el.focus(); if (ss && el.setSelectionRange) { try { el.setSelectionRange(ss[0], ss[1]); } catch (e) {} } }
    }
  }

  // Hedef AGNO için plan: sınavı eksik olan (hiç girilmemiş ya da örn. finali kalmış) her derse en az gereken harf ve not
  function plan(inf, done, pend, pts, cr, L, GP, u) {
    if (num(S.target) === null) return { msg: 'Hedefini yaz, kalan derslerden en az ne alman gerektiğini göstereyim.', rows: '' };
    const T = num(S.target), now = tIdx(S.term), f2 = v => v.toFixed(2), EPS = 1e-9;
    const open = inf.filter(x => { const d = done.get(x.c.code); return x.k > 0 && (x.li === null || x.R > 0) && !x.finFail && !(d && d.t > now); });
    let bp = pts, bc = cr; // eksik dersler dışındaki kesin durum
    open.forEach(x => { const o = done.get(x.c.code) || pend.get(x.c.code); if (o) { bp -= o.g * o.k; bc -= o.k; } });
    const oc = open.reduce((a, x) => a + x.k, 0), tot = bc + oc;
    // sonraki dönemlerin notu girilmemiş kredileri
    let fut = 0; const seen = new Set(inf.map(x => x.c.code));
    TERMS.slice(now + 1).forEach(t => courses(t[0]).forEach(c => { if (done.has(c.code) || seen.has(c.code)) return; seen.add(c.code); fut += info(c).k; }));
    const later = (p, c) => {
      if (!fut) return '';
      const n = (T * (c + fut) - p) / fut;
      return n > GP[0] + EPS ? ' Sonraki dönemlerin hepsi ' + L[0] + ' olsa bile yetmiyor, hedefi biraz düşür ya da ders tekrarı düşün.'
        : ' Sonraki dönemlerde (' + r2(fut) + ' kredi) ortalama ' + f2(Math.max(0, n)) + ' yaparsan hedefe ulaşırsın.';
    };
    if (!open.length) {
      if (!cr) return { msg: 'Sınav notlarını girmeye başla.', rows: '' };
      const a = pts / cr;
      return { msg: a >= T - EPS ? 'Hedefe ulaştın.' : 'Hedefin ' + f2(T - a) + ' altındasın, bu dönem girilecek not da kalmadı.' + later(pts, cr), rows: '' };
    }
    const F = GP.length - 1; // en kötü harf
    open.forEach(x => { x.best = F; for (let i = 0; i < F; i++) if (needFor(x, i) <= 100 + EPS) { x.best = i; break; } });
    const total = () => bp + open.reduce((a, x) => a + GP[x.t] * x.k, 0);
    let ok = false;
    for (let g = u.lastPass; g >= 0 && !ok; g--) { open.forEach(x => { x.t = Math.max(g, x.best); }); ok = total() >= T * tot - EPS; }
    let msg;
    if (!ok) msg = 'Kalan sınavların hepsinden 100 alsan bile bu dönem en fazla ' + f2(total() / tot) + ' oluyor.' + later(total(), tot) + ' En iyi ihtimal:';
    else {
      // fazlalığı en zor derslerden başlayarak birer harf geri al
      open.slice().sort((a, b) => needFor(b, b.t) - needFor(a, a.t)).forEach(x => { if (x.t < u.lastPass) { x.t++; if (total() < T * tot - EPS) x.t--; } });
      msg = open.every(x => x.t >= u.lastPass) ? 'Kalan dersleri geçmen hedef için yeterli:'
        : (cr && pts / cr < T - EPS ? 'Şu an hedefin ' + f2(T - pts / cr) + ' altındasın. ' : '') + 'Hedef için kalanlardan en az şunları al:';
    }
    const rows = open.map(x => {
      const q = x.t < F ? needFor(x, x.t) : 0, n = Math.max(0, Math.ceil(q - EPS));
      const what = x.t > u.lastPass ? 'geçmek artık mümkün değil' : onlyFinal(x) ? 'finalden en az ' + n : x.li === null ? 'ders ortalaman en az ' + x.s.cuts[x.t] : 'kalan sınavlardan ortalama en az ' + n;
      return '<div class="rest"><span>' + esc(x.s.name) + '<small>' + what + '</small></span><b>' + L[x.t] + '</b></div>';
    }).join('');
    return { msg: msg, rows: rows };
  }

  function detail(x, L, u, poolO, oldSel) {
    const s = x.s, c = x.c, n = s.cuts.length;
    const slot = c.slot ? '<label class="slot"><span>' + esc(c.slot[1]) + ' için hangi dersi aldın?</span><select class="in" data-sel="slot" data-fid="slot"><option value="">Ders seç…</option>' +
      poolO(c.slot[5]).replace('value="' + esc(c.code) + '"', 'value="' + esc(c.code) + '" selected') + '</select></label>' : '';
    const exams = s.ex.map((e, j) =>
      '<div class="row"><input class="in" style="flex:1;min-width:0;font-weight:600" data-fid="ex-' + j + '-n" data-k="exn" data-j="' + j + '" value="' + esc(e.n) + '" aria-label="Sınav adı">' +
      '<input class="in c" style="width:72px" data-fid="ex-' + j + '-w" data-k="exw" data-j="' + j + '" value="' + esc(e.w) + '" aria-label="Ağırlık yüzdesi" inputmode="decimal">' +
      '<input class="in c score" style="width:80px" data-fid="ex-' + j + '-v" data-k="exv" data-j="' + j + '" value="' + esc(e.v) + '" placeholder="—" aria-label="' + esc(e.n) + ' notu" inputmode="decimal">' +
      '<button class="btn x" data-act="delEx" data-j="' + j + '" aria-label="' + esc(e.n) + ' satırını kaldır">×</button></div>').join('');
    const edges = [100].concat(s.cuts).concat([0]); let bands = '', hand = '', cols = '';
    for (let i = 0; i <= n; i++) bands += '<div class="band" style="left:' + pos(edges[i + 1]) + '%;width:' + (pos(edges[i]) - pos(edges[i + 1])) + '%;background:' + TINT[Math.min(i, TINT.length - 1)] + '"></div>';
    s.cuts.forEach((v, i) => {
      hand += '<div class="hd" style="left:' + pos(v) + '%"><div class="l">' + L[i] + '</div><div class="dot"></div></div>';
      let nd = '', nc = '';
      if (x.R > 0) { const q = needFor(x, i); if (q <= 0) { nd = '✓'; nc = 'ok'; } else if (q > 100 + 1e-9) { nd = '✗'; nc = 'no'; } else nd = '≥ ' + Math.ceil(q - 1e-9); }
      else if (x.avg !== null) { const no = x.avg < v || (i <= u.lastPass && x.finFail); nd = no ? '✗' : '✓'; nc = no ? 'no' : 'ok'; }
      const id = 'cut-' + i;
      cols += '<div><div class="l">' + L[i] + '</div><input class="in c" data-fid="' + id + '" data-k="cut" data-i="' + i + '" value="' + esc(edit.id === id ? edit.val : v) + '" inputmode="decimal" aria-label="' + L[i] + ' alt sınırı"><div class="nd ' + nc + '">' + nd + '</div></div>';
    });
    const mark = x.avg === null ? '' : '<div class="mark" style="left:' + pos(x.avg) + '%">▲ ' + x.avg.toFixed(1) + '</div>';
    let need = ''; // tek satırlık özet
    if (x.avg !== null && x.R > 0 && !x.finFail) need = '<div class="need"><span>' + (onlyFinal(x) ? 'Finalden gereken' : 'Kalan sınavlardan gereken ortalama') + '</span>' + [4, 2, 0].map(i => { const q = needFor(x, i); return '<b>' + L[i] + ' ' + (q <= 0 ? '✓' : q > 100 + 1e-9 ? '✗' : Math.ceil(q - 1e-9)) + '</b>'; }).join('') + '</div>';
    const warn = Math.abs(x.W - 100) > 0.05 ? 'Ağırlıklar toplamı %' + x.W + ', oranlanarak hesaplanır.' : '';
    const src = c.r[5] === 1 ? 'Bologna’daki ağırlıklar YTÜ kuralına (dönem içi %60, final %40) uymuyordu, orantılı düzeltildi; hocandan teyit et.' : c.r[4] === null || c.r[4] === undefined ? (c.extra && c.extra.id ? '' : 'Bologna’da bu dersin ağırlığı girilmemiş; YTÜ kuralı (dönem içi %60, final %40) uygulandı.')
      : c.r[4] === -1 ? 'Dersi seçince ağırlıkları otomatik gelir.' : '';
    return slot + oldSel + '<div class="row wrapr meta"><input class="ttl" data-fid="name" data-k="name" value="' + esc(s.name) + '" aria-label="Ders adı">' +
      '<input class="in c" style="width:52px;font-weight:600" data-fid="kredi" data-k="kredi" value="' + esc(s.k) + '" aria-label="Kredi" inputmode="decimal"><span class="sm">kredi</span>' +
      '<button class="btn del" data-act="delCourse">Dersi sil</button></div>' +
      (x.k ? '' : '<div class="sm">Yerel kredisi 0 olduğu için AGNO’yu etkilemez.</div>') +
      '<div style="display:flex;flex-direction:column;gap:6px"><div class="exh lbl"><div style="flex:1">SINAV</div><div style="width:72px">AĞIRLIK %</div><div style="width:80px">NOT</div><div style="width:40px"></div></div>' + exams +
      '<div class="row wrapr"><button class="btn" data-act="addViz">+ Vize</button><button class="btn" data-act="addEx">+ Ödev / quiz / proje</button><span class="warn">' + warn + '</span></div>' +
      (src ? '<div class="sm">' + src + '</div>' : '') + '</div>' +
      '<div class="avg"><span style="font-size:13px;font-weight:600">Ders ortalaması</span><b>' + (x.avg === null ? '—' : x.avg.toFixed(1)) + '</b><i>' + (x.li === null ? '' : L[x.li]) + '</i><small>' +
      (x.avg === null ? 'henüz not girilmedi' : x.R > 0 ? 'girilen sınavlara göre · kalan %' + x.R : 'tüm sınavlar girildi') + '</small></div>' +
      (x.finFail ? '<div class="alert">Final ' + esc(x.fin.v) + ' < ' + u.finalMin + ': YTÜ kuralına göre dönem içi notun ne olursa olsun dersten kalınıyor (DD, FD ya da FF).</div>' : '') +
      need + '<div style="display:flex;flex-direction:column;gap:6px"><div class="row" style="justify-content:space-between"><div class="lbl">Harf sınırları</div><button class="btn" style="height:32px" data-act="resetCuts">Sıfırla</button></div>' +
      '<div class="track" data-track>' + bands + hand + mark + '</div><div class="cuts">' + cols + '</div>' +
      '</div>';
  }

  // ---- olaylar ----
  function cur() { const cl = courses(S.term); return cl[S.sel] ? { c: cl[S.sel], s: cstate(cl[S.sel]) } : null; }
  const tk = () => pkey() + '/' + S.term;
  function termKeys() {
    const pk = pkey();
    return (prog ? prog.terms[S.term] || [] : []).map((r, i) => {
      if (r[4] !== -1) return pk + '/' + r[0];
      const sk = pk + '/' + S.term + '#' + i, c = S.slots[sk]; return c ? pk + '/' + c + '@' + S.term : sk;
    });
  }
  const countHidden = () => termKeys().filter(k => S.saved[k] && S.saved[k].hidden).length;

  app.addEventListener('input', e => {
    const t = e.target, k = t.dataset.k; if (!k) return;
    if (k === 'q') { q = t.value; return render(); }
    if (k === 'target') S.target = t.value;
    else if (k === 'prevG') { S.prevG = t.value; if (num(t.value) === null) S.prevT = null; else if (S.prevT === null && tIdx(S.term) > 0) S.prevT = tIdx(S.term); }
    else if (k === 'prevK') S.prevK = t.value;
    else {
      const cc = cur(); if (!cc) return; const s = cc.s, x = s.ex[+t.dataset.j];
      if (k === 'name') s.name = t.value;
      else if (k === 'kredi') s.k = t.value;
      else if (k === 'exn') x.n = t.value;
      else if (k === 'exv') x.v = t.value;
      else if (k === 'exw') { // toplam 100 kalsın: farkı (diğer) vizeler üstlenir
        x.w = t.value;
        const vs = vizeler(s.ex).filter(y => y !== x);
        spread(vs, 100 - sumW(s.ex.filter(y => vs.indexOf(y) < 0)));
      }
      else if (k === 'cut') { edit.id = t.dataset.fid; edit.val = t.value; const v = num(t.value); if (v !== null) setCut(s, +t.dataset.i, v); }
    }
    save(); render();
  });
  app.addEventListener('focusin', e => { const t = e.target; if (t.dataset && t.dataset.k === 'cut') { edit.id = t.dataset.fid; edit.val = t.value; } });
  app.addEventListener('focusout', e => {
    const t = e.target; if (!(t.dataset && t.dataset.k === 'cut') || !t.isConnected) return;
    edit.id = null; const cc = cur();
    if (cc && String(cc.s.cuts[+t.dataset.i]) !== t.value) setTimeout(render, 200);
  });
  app.addEventListener('change', e => {
    const t = e.target, w = t.dataset && t.dataset.sel; if (!w) return;
    if (w === 'uni' || w === 'prog') { if (w === 'uni') { S.uni = t.value; S.prog = null; } else S.prog = t.value; S.sel = 0; openRow = false; clearOld(); save(); return loadProg(); }
    if (w === 'term') { S.term = t.value; S.sel = 0; openRow = false; clearOld(); }
    else if (w === 'prevT') S.prevT = +t.value || null;
    else if (w === 'old') S.old[pkey() + '/' + courses(S.term)[S.sel].code] = t.value;
    else if (w === 'slot') { const c = courses(S.term)[S.sel]; if (t.value) S.slots[c.sk] = t.value; else delete S.slots[c.sk]; }
    else if (w === 'add' && t.value) {
      const a = S.extra[tk()] = S.extra[tk()] || [];
      if (t.value === '*') a.push({ id: 'c' + Date.now() });
      else if (!a.some(x => x.code === t.value)) a.push({ code: t.value });
      S.sel = courses(S.term).length - 1; openRow = true;
    }
    save(); render();
  });
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'reset') { // notların hepsi silinir, bölüm ve dönem kalır
      clearTimeout(armed);
      if (!armed) { armed = setTimeout(() => { armed = 0; render(); }, 4000); return render(); }
      armed = 0; S = Object.assign(load(), { saved: {}, slots: {}, extra: {}, old: {}, sel: 0 }); clearOld(); save(); return render();
    }
    if (a === 'go') { S.prog = b.dataset.id; S.sel = 0; openRow = false; clearOld(); q = ''; save(); if (document.activeElement) document.activeElement.blur(); return loadProg(); }
    if (a === 'pills') { pick = !pick; return render(); }
    if (a === 'how') { how = !how; return render(); }
    if (a === 'goal') { const el = app.querySelector('#hedef'); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'pick') {
      const i = +b.dataset.i; openRow = !(openRow && S.sel === i); S.sel = i; save();
      const y = b.getBoundingClientRect().top; render();
      if (mq.matches) { const el = app.querySelector('.crs[data-i="' + i + '"]'); window.scrollBy(0, el.getBoundingClientRect().top - y); }
      return;
    }
    if (a === 'unhide') termKeys().forEach(k => { if (S.saved[k]) delete S.saved[k].hidden; });
    else {
      const cc = cur(); if (!cc) return; const ex = cc.s.ex;
      if (a === 'delCourse') {
        openRow = false;
        if (cc.c.extra) { S.extra[tk()] = S.extra[tk()].filter(x => x !== cc.c.extra); delete S.saved[cc.c.key]; }
        else cc.s.hidden = true;
      }
      else if (a === 'addViz') {
        const tot = vizeler(ex).length ? sumW(vizeler(ex)) : 100 - sumW(ex); let at = 0; ex.forEach((x, i) => { if (x.t === 'v') at = i + 1; });
        ex.splice(at, 0, { t: 'v', n: 'Vize ' + (vizeler(ex).length + 1), w: '0', v: '' }); renumber(ex); spread(vizeler(ex), tot, true);
      }
      else if (a === 'addEx') { let at = ex.findIndex(x => x.t === 'f'); if (at < 0) at = ex.length; ex.splice(at, 0, { t: 'o', n: 'Ödev', w: '0', v: '' }); }
      else if (a === 'delEx') { // silinen vize → Vize 1'e; silinen ödev vb. → vizelere eşit (vize yoksa kalan ilk dönem içi nota)
        const d = ex.splice(+b.dataset.j, 1)[0], vs = vizeler(ex), o = ex.find(x => x.t === 'o');
        const to = d.t === 'f' ? [] : d.t === 'o' && vs.length ? vs : vs.length ? [vs[0]] : o ? [o] : [];
        let left = num(d.w) || 0; const pay = r2(left / (to.length || 1));
        to.forEach((x, i) => { const w = i === to.length - 1 ? left : pay; x.w = String(r2((num(x.w) || 0) + w)); left = r2(left - w); });
        renumber(ex);
      }
      else if (a === 'resetCuts') cc.s.cuts = uni().defaultCuts.slice();
    }
    save(); render();
  });

  // klavye açıkken alt şerit klavyenin üstünde kalsın
  function lift() {
    const bar = document.getElementById('bar'), v = window.visualViewport;
    if (bar && v) bar.style.transform = 'translateY(' + -Math.max(0, window.innerHeight - v.height - v.offsetTop) + 'px)';
  }
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', lift); window.visualViewport.addEventListener('scroll', lift); }
  if (mq.addEventListener) mq.addEventListener('change', () => render());

  app.addEventListener('keydown', e => {
    if (e.target.dataset.k !== 'q') return;
    if (e.key === 'Enter') { const b = app.querySelector('.res button'); if (b) b.click(); }
    else if (e.key === 'Escape') { q = ''; render(); }
  });
  document.addEventListener('pointerdown', e => { if (q && !e.target.closest('.srch')) { q = ''; render(); } });

  function dragTo(ev) {
    const cc = cur(); if (!cc || !drag) return;
    const v = Math.max(0, Math.min(1, (ev.clientX - drag.left) / drag.width)) * 100;
    if (drag.i === null) { let b = 0; cc.s.cuts.forEach((c, i) => { if (Math.abs(c - v) < Math.abs(cc.s.cuts[b] - v)) b = i; }); drag.i = b; }
    setCut(cc.s, drag.i, Math.round(v)); save(); render();
  }
  // Fare: tıklanan yere en yakın sınır gelir. Dokunmatik: sadece bir noktadan tutup yana kaydırınca oynar,
  // böylece sayfayı kaydırırken sınırlar yanlışlıkla değişmez.
  app.addEventListener('pointerdown', e => {
    const tr = e.target.closest('[data-track]'); if (!tr) return;
    const f = document.activeElement; if (f && f.tagName === 'INPUT') f.blur(); // klavyeyi kapat
    const r = tr.getBoundingClientRect();
    drag = { left: r.left, width: r.width, i: null, id: e.pointerId, on: e.pointerType === 'mouse', x: e.clientX, y: e.clientY };
    if (drag.on) { e.preventDefault(); try { app.setPointerCapture(e.pointerId); } catch (x) {} return dragTo(e); }
    const cc = cur(); if (!cc) { drag = null; return; }
    let best = 24; // en fazla 24px uzaktaki nokta tutulur
    cc.s.cuts.forEach((c, i) => { const d = Math.abs(r.left + r.width * c / 100 - e.clientX); if (d < best) { best = d; drag.i = i; } });
    if (drag.i === null) drag = null;
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      if (dy > 8 && dy >= dx) { drag = null; return; }
      if (dx < 5 || dx <= dy) return;
      drag.on = true; try { app.setPointerCapture(e.pointerId); } catch (x) {}
    }
    dragTo(e);
  });
  window.addEventListener('pointerup', () => { drag = null; });
  window.addEventListener('pointercancel', () => { drag = null; });

  if (!uni().programs.some(p => p.id === S.prog)) S.prog = uni().programs[0].id;
  loadProg();
})();
