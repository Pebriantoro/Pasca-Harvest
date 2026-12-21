/* RKT 2027 — fungsi murni (browser: window.RKT27, Node: require) */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RKT27 = f(); })(this, function () {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const ALIAS = { may: 'Mei', aug: 'Agu', oct: 'Okt', dec: 'Des' };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const nk = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const text = v => { if (v == null) return null; const s = String(v).trim(); return (s === '' || s === '-') ? null : s; };
  const num = v => { const s = text(v); if (s == null) return null; const n = Number(String(s).replace(',', '.')); return isFinite(n) ? n : NaN; };
  function month(v) {
    const s = text(v); if (!s) return null;
    if (/non\s*rkt/i.test(s)) return 'Non RKT';
    const t = s.slice(0, 3).toLowerCase();
    const m = MON.find(x => x.toLowerCase() === t); return m || ALIAS[t] || s;
  }
  function date(v) {
    if (v == null || v === '' || v === '-') return null;
    if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); if (m) return m[0];
    const d = new Date(v); return isNaN(d) ? null : d.toISOString().slice(0, 10);
  }
  const HEAD = { petak: 'petak', estate: 'estate', blok: 'blok', size_ha: 'size rkt', planting_date: 'planting date', status_awal: 'status awal',
    note_2026: 'note 2026', note_hvt27: 'note plan hvt 27', action_plan_1: 'action plan 1 2027', phasing_1: 'phasing 1 2027', koreksi_1: 'koreksi 1 2027',
    action_plan_2: 'action plan 2 2027', phasing_2: 'phasing 2 2027', koreksi_2: 'koreksi 2 2027', phasing_hvt: 'phasing hvt 2027',
    koreksi_hvt: 'koreksi hvt 2027', umur_tebang: 'umur tebang 2027', varietas: 'varietas', kemasakan: 'kemasakan' };
  const REQUIRED = ['petak', 'size_ha', 'action_plan_1'];
  const LABEL = { petak: 'Petak', size_ha: 'Size RKT', action_plan_1: 'Action Plan 1 2027' };

  function parseSheet(aoa) {
    const hi = aoa.findIndex(r => (r || []).some(c => nk(c) === 'petak'));
    if (hi < 0) return { rows: [], errors: [], missing: ['Petak', 'Size RKT', 'Action Plan 1 2027'] };
    const idx = {}; (aoa[hi] || []).forEach((c, i) => { const n = nk(c); for (const k in HEAD) if (HEAD[k] === n && !(k in idx)) idx[k] = i; });
    const missing = REQUIRED.filter(k => !(k in idx)).map(k => LABEL[k]);
    if (missing.length) return { rows: [], errors: [], missing };
    const errors = [], rows = [], seen = new Set();
    for (let i = hi + 1; i < aoa.length; i++) {
      const raw = aoa[i] || []; const g = k => (k in idx ? raw[idx[k]] : null);
      const petak = text(g('petak')); if (!petak) continue;
      const P = petak.toUpperCase(), line = i + 1, bad = [];
      if (!/^(PNS|KDS)\d{6}$/.test(P)) bad.push('kode petak tidak sesuai');
      if (seen.has(P)) bad.push('petak dobel'); seen.add(P);
      const size = num(g('size_ha')); if (!(size > 0)) bad.push('Size bukan angka positif');
      const ap1 = text(g('action_plan_1')); if (!ap1) bad.push('Action Plan 1 kosong');
      if (bad.length) { errors.push({ line, petak: P, msg: bad.join('; ') }); continue; }
      let vr = text(g('varietas')); if (vr && /^mix\s*varietas$/i.test(vr)) vr = 'Mix Varietas';
      let km = text(g('kemasakan')); if (km == null || /^false$/i.test(km)) km = 'Belum Ada';
      const ut = num(g('umur_tebang')), es = num(g('estate'));
      rows.push({ petak: P, estate: isNaN(es) ? null : es, blok: text(g('blok')), size_ha: size, planting_date: date(g('planting_date')),
        status_awal: text(g('status_awal')), note_2026: text(g('note_2026')), note_hvt27: text(g('note_hvt27')),
        action_plan_1: ap1, phasing_1: month(g('phasing_1')), koreksi_1: date(g('koreksi_1')),
        action_plan_2: text(g('action_plan_2')), phasing_2: month(g('phasing_2')), koreksi_2: date(g('koreksi_2')),
        phasing_hvt: month(g('phasing_hvt')), koreksi_hvt: date(g('koreksi_hvt')),
        umur_tebang: (ut == null || isNaN(ut)) ? null : ut, varietas: vr, kemasakan: km });
    }
    return { rows, errors, missing: [] };
  }

  const ha = rows => r2(rows.reduce((s, r) => s + Number(r.size_ha || 0), 0));
  function group(rows, key) {
    const m = new Map(); rows.forEach(r => { const k = r[key] == null ? '(kosong)' : String(r[key]); const o = m.get(k) || { k, petak: 0, ha: 0 }; o.petak++; o.ha += Number(r.size_ha || 0); m.set(k, o); });
    return [...m.values()].map(o => ({ ...o, ha: r2(o.ha) })).sort((a, b) => b.ha - a.ha);
  }
  function matrix(rows, rk, ck, cols) {
    const rs = [...new Set(rows.map(r => r[rk] == null ? '(kosong)' : String(r[rk])))].sort();
    const cs = cols || [...new Set(rows.map(r => r[ck]).filter(Boolean))];
    return { cols: cs, rows: rs.map(k => ({ k, cells: cs.map(c => ha(rows.filter(r => (r[rk] == null ? '(kosong)' : String(r[rk])) === k && r[ck] === c))) })) };
  }
  const PH = ['Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep'];
  function phasing(rows, key) {
    const m = group(rows.filter(r => r[key] && r[key] !== 'Non RKT'), key); const extra = m.map(x => x.k).filter(k => !PH.includes(k) && MON.includes(k));
    const cols = [...PH, ...extra.sort((a, b) => MON.indexOf(a) - MON.indexOf(b))];
    return { cols, ha: cols.map(c => (m.find(x => x.k === c) || { ha: 0 }).ha), petak: cols.map(c => (m.find(x => x.k === c) || { petak: 0 }).petak) };
  }
  function kpi(rows) {
    const by = k => rows.filter(r => r.action_plan_1 === k);
    const nonrkt = rows.filter(r => /non\s*rkt/i.test(r.action_plan_1));
    const tg = rows.filter(r => /tebang giling/i.test(r.action_plan_1));
    const rp = rows.filter(r => /replanting|new plant cane|tebang bibit/i.test(r.action_plan_1));
    const u = rows.filter(r => r.umur_tebang != null);
    return { petak: rows.length, ha: ha(rows), tebangGiling: ha(tg), replanting: ha(rp), nonRkt: ha(nonrkt), nonRktPetak: nonrkt.length,
      umurAvg: u.length ? r2(u.reduce((s, r) => s + r.umur_tebang, 0) / u.length) : null };
  }
  function insights(rows) {
    const out = [], P = phasing(rows, 'phasing_1'); const mx = Math.max(...P.ha, 0);
    if (mx > 0) { const i = P.ha.indexOf(mx); out.push(`Beban tebang puncak: ${P.cols[i]} (${mx.toLocaleString('id-ID')} Ha, ${P.petak[i]} petak) berdasarkan Phasing 1.`); }
    const d = rows.filter(r => r.phasing_1 && r.phasing_hvt && r.phasing_1 !== r.phasing_hvt);
    out.push(d.length ? `${d.length} petak (${ha(d).toLocaleString('id-ID')} Ha) Phasing 1 berbeda dengan Phasing HVT.` : 'Phasing 1 dan Phasing HVT sama untuk semua petak.');
    const mud = rows.filter(r => r.umur_tebang != null && r.umur_tebang < 10);
    if (mud.length) out.push(`${mud.length} petak (${ha(mud).toLocaleString('id-ID')} Ha) umur tebang < 10 bulan.`);
    const tdk = rows.filter(r => (/akhir/i.test(r.kemasakan || '') && ['Mar', 'Apr', 'Mei'].includes(r.phasing_1)) || (/awal/i.test(r.kemasakan || '') && ['Agu', 'Sep'].includes(r.phasing_1)));
    if (tdk.length) out.push(`${tdk.length} petak (${ha(tdk).toLocaleString('id-ID')} Ha) kemasakan tidak sinkron dengan jadwal tebang (Akhir di awal musim / Awal di akhir musim).`);
    const k = kpi(rows); if (k.nonRktPetak) out.push(`Non RKT: ${k.nonRktPetak} petak, ${k.nonRkt.toLocaleString('id-ID')} Ha (dipisah dari target tebang).`);
    return out;
  }
  function filter(rows, f) { return rows.filter(r => Object.keys(f).every(k => !f[k] || String(r[k]) === f[k])); }
  return { MON, parseSheet, group, matrix, phasing, kpi, insights, filter, ha, month, date };
});
