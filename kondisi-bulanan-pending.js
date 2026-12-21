/* =====================================================================
   KONDISI BULANAN — PANEL "PETAK BELUM TERISI" + PENANDA FIELD (akun STAFF)
   ---------------------------------------------------------------------
   Additif. Load SETELAH kondisi-bulanan-multi.js dan
   pasca-harvest-reminder-notif.js. Tidak butuh tabel/kolom baru.

   1) Panel di halaman Kondisi Bulanan: daftar petak milik staff yang
      masih punya bulan kosong, lengkap dengan progres & tombol "Isi".
   2) Form tambah data: field terisi = hijau (centang), field kosong =
      merah tipis, counter "n/6 terisi" per bulan, tombol Simpan terkunci
      sampai semua field hijau.
   3) Bel notifikasi memakai hitungan bulan yang SAMA (dari BAPP), supaya
      angkanya tidak beda dengan form/panel.

   Aturan hitung bulan identik dengan kondisi-bulanan-multi.js:
   bulan BAPP = Bulan 1, maksimal 12. Data hanya yang sudah di-scope
   ensureData() ke akun yang login (zona/nama staff).
   ===================================================================== */
(function () {
  const MONTH_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const MAX_ROWS = 8;
  let showAll = false;
  let token = 0;

  const keyOf = v => (v || '').toString().trim().toUpperCase();
  function parseBapp(v) {
    if (!v) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.toString());
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    return isNaN(d) ? null : d;
  }
  function bulanBerjalan(bapp) {
    const t = new Date();
    const n = (t.getFullYear() - bapp.getFullYear()) * 12 + (t.getMonth() - bapp.getMonth()) + 1;
    return Math.max(0, Math.min(12, n));
  }
  const fmtBapp = d => `${d.getDate()} ${MONTH_ID[d.getMonth()]} ${d.getFullYear()}`;

  /* ---------- hitung petak yang belum lengkap ---------- */
  async function computePending() {
    const master = await ensureData('pasca_harvest');
    const kbRows = await ensureData('kondisi_bulanan');

    const filled = new Map();
    kbRows.forEach(r => {
      const k = keyOf(r.petak);
      if (!k || r.bulan === null || r.bulan === undefined || r.bulan === '') return;
      if (!filled.has(k)) filled.set(k, new Set());
      filled.get(k).add(String(r.bulan));
    });

    // satu entri per petak; BAPP diambil dari baris mana pun yang punya
    const byPetak = new Map();
    master.forEach(r => {
      const k = keyOf(r.petak);
      if (!k) return;
      const old = byPetak.get(k);
      if (!old) byPetak.set(k, { petak: r.petak, zona: r.zona, staff: r.staff, bapp: r.bapp });
      else if (!old.bapp && r.bapp) old.bapp = r.bapp;
    });

    const items = [];
    const noBapp = [];
    byPetak.forEach((info, k) => {
      const bapp = parseBapp(info.bapp);
      if (!bapp) { noBapp.push(info.petak); return; }
      const n = bulanBerjalan(bapp);
      if (n < 1) return; // BAPP di masa depan
      const set = filled.get(k) || new Set();
      const missing = [];
      for (let i = 1; i <= n; i++) if (!set.has(String(i))) missing.push(i);
      items.push({ petak: info.petak, zona: info.zona, staff: info.staff, bapp, n, missing, done: n - missing.length });
    });
    return { items, noBapp };
  }

  /* ---------- 1) panel petak belum terisi ---------- */
  function injectStyleOnce() {
    if (document.getElementById('kbPendingStyle')) return;
    const st = document.createElement('style');
    st.id = 'kbPendingStyle';
    st.textContent = `
      #kbPendingPanel .kbp-row { display:flex; align-items:center; gap:12px; padding:10px 0; border-top:1px solid var(--border-soft, rgba(128,128,128,.2)); flex-wrap:wrap; }
      #kbPendingPanel .kbp-petak { font-weight:700; font-size:13px; min-width:92px; }
      #kbPendingPanel .kbp-bapp { font-size:11.5px; color:var(--text-faint); min-width:104px; }
      #kbPendingPanel .kbp-bar { width:90px; height:6px; border-radius:99px; background:rgba(128,128,128,.25); overflow:hidden; flex:none; }
      #kbPendingPanel .kbp-bar i { display:block; height:100%; background:var(--accent-green); }
      #kbPendingPanel .kbp-frac { font-size:11.5px; color:var(--text-muted); min-width:34px; }
      #kbPendingPanel .kbp-chips { display:flex; gap:5px; flex-wrap:wrap; flex:1; min-width:120px; }
      #kbPendingPanel .kbp-chip { font-size:11px; padding:2px 8px; border-radius:99px; background:rgba(220,60,60,.16); color:var(--accent-red); font-weight:600; }
      #kbPendingPanel .kbp-sum { font-size:12.5px; color:var(--text-muted); margin-bottom:8px; }
      #kbPendingPanel .kbp-more { background:none; border:0; color:var(--accent-gold); font-size:12px; cursor:pointer; padding:8px 0 0; }
      #kbPendingPanel .kbp-ok { font-size:13px; color:var(--accent-green); font-weight:600; }

      .kb-field-ok.kb-v-baik select[data-kb]   { border-color: var(--accent-green) !important; box-shadow: 0 0 0 1px var(--accent-green) inset; color: var(--accent-green); }
      .kb-field-ok.kb-v-cukup select[data-kb]  { border-color: var(--accent-gold) !important;  box-shadow: 0 0 0 1px var(--accent-gold) inset;  color: var(--accent-gold); }
      .kb-field-ok.kb-v-kurang select[data-kb] { border-color: var(--accent-red) !important;   box-shadow: 0 0 0 1px var(--accent-red) inset;   color: var(--accent-red); }
      .kb-field-ok select[data-kb] option { color: initial; }
      .kb-field-ok .field-label::after { content: ' ✓'; color: var(--accent-green); font-weight:700; }
      .kb-field-empty select[data-kb] { border-color: rgba(220,60,60,.5) !important; }
      .kb-block.kb-complete { border-left-color: var(--accent-green); }
      .kb-block:not(.kb-complete) { border-left-color: var(--accent-gold); }
      .kb-count { font-size:11.5px; font-weight:600; margin-left:8px; color:var(--accent-gold); }
      .kb-block.kb-complete .kb-count { color:var(--accent-green); }
      #kbFillSummary { grid-column:1 / -1; font-size:12px; padding:8px 12px; border-radius:10px; margin-top:10px; font-weight:600; cursor:default; }
      #kbFillSummary.kb-sum-bad { background:rgba(220,60,60,.12); color:var(--accent-red); cursor:pointer; }
      #kbFillSummary.kb-sum-ok  { background:rgba(60,170,90,.14); color:var(--accent-green); }
      #modalOverlay .btn-primary:disabled { opacity:.45; cursor:not-allowed; }
      #kbHistory { grid-column:1 / -1; margin:10px 0; border:1px solid var(--border, rgba(128,128,128,.3)); border-radius:12px; padding:8px 12px; }
      #kbHistory summary { cursor:pointer; font-size:12.5px; font-weight:700; }
      #kbHistory summary small { font-weight:500; color:var(--text-faint); margin-left:6px; }
      #kbHistory .kbh-wrap { overflow-x:auto; margin-top:8px; }
      #kbHistory table.kbh { width:100%; border-collapse:collapse; font-size:11px; }
      #kbHistory .kbh th, #kbHistory .kbh td { padding:5px 7px; border-bottom:1px solid rgba(128,128,128,.18); text-align:left; white-space:nowrap; }
      #kbHistory .kbh th { color:var(--text-faint); font-weight:600; }
      #kbHistory .kbh-empty td { color:var(--text-faint); font-style:italic; }
      #kbHistory .kbh-baik   { color:var(--accent-green); font-weight:700; }
      #kbHistory .kbh-cukup  { color:var(--accent-gold);  font-weight:700; }
      #kbHistory .kbh-kurang { color:var(--accent-red);   font-weight:700; }`;
    document.head.appendChild(st);
  }

  function panelHTML(data) {
    const { items, noBapp } = data;
    const pending = items.filter(i => i.missing.length).sort((a, b) => b.missing.length - a.missing.length || String(a.petak).localeCompare(String(b.petak), 'id', { numeric: true }));
    const totalBulan = items.reduce((s, i) => s + i.n, 0);
    const doneBulan = items.reduce((s, i) => s + i.done, 0);
    const kosong = totalBulan - doneBulan;
    const pct = totalBulan ? Math.round(doneBulan / totalBulan * 100) : 100;

    const head = `<div class="card-header" style="display:flex; align-items:center; gap:8px;">
        <span class="card-title">Petak Belum Terisi</span>
        <span class="kbp-chip" style="${pending.length ? '' : 'background:rgba(60,170,90,.16); color:var(--accent-green);'}">${pending.length ? pending.length + ' petak' : 'Lengkap'}</span>
      </div>`;

    let body;
    if (!items.length) {
      body = `<p class="kbp-sum">Belum ada petak dengan tanggal BAPP di akun ini.</p>`;
    } else if (!pending.length) {
      body = `<p class="kbp-ok">✓ Semua ${items.length} petak sudah terisi lengkap sampai bulan berjalan.</p>`;
    } else {
      const shown = showAll ? pending : pending.slice(0, MAX_ROWS);
      body = `<p class="kbp-sum"><b>${pending.length}</b> dari ${items.length} petak belum lengkap &middot; <b>${kosong}</b> bulan kosong &middot; progres keseluruhan <b>${pct}%</b></p>
        <div class="kbp-bar" style="width:100%; height:8px; margin-bottom:6px;"><i style="width:${pct}%"></i></div>
        ${shown.map(i => `
          <div class="kbp-row">
            <span class="kbp-petak">${esc(i.petak)}</span>
            <span class="kbp-bapp">BAPP ${fmtBapp(i.bapp)}</span>
            <span class="kbp-bar"><i style="width:${Math.round(i.done / i.n * 100)}%"></i></span>
            <span class="kbp-frac">${i.done}/${i.n}</span>
            <span class="kbp-chips">${i.missing.map(m => `<span class="kbp-chip">Bln ${m}</span>`).join('')}</span>
            <button type="button" class="btn btn-primary" style="padding:5px 14px; font-size:12px;" onclick="kbPendingOpen('${esc(i.petak)}')">Isi</button>
          </div>`).join('')}
        ${pending.length > MAX_ROWS ? `<button type="button" class="kbp-more" onclick="kbPendingToggle()">${showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${pending.length})`}</button>` : ''}`;
    }
    if (noBapp.length) body += `<p class="kbp-sum" style="margin-top:10px;">${noBapp.length} petak belum punya tanggal BAPP di master, jadi tidak ikut dihitung.</p>`;
    return head + `<div class="card-body">${body}</div>`;
  }

  let lastData = null;
  function renderPanel() {
    document.getElementById('kbPendingPanel')?.remove();
    const grid = document.querySelector('.kpi-grid');
    if (!grid || !lastData) return;
    const el = document.createElement('div');
    el.id = 'kbPendingPanel';
    el.className = 'card';
    el.style.marginBottom = '16px';
    el.innerHTML = panelHTML(lastData);
    grid.insertAdjacentElement('afterend', el);
  }
  async function injectPanel() {
    const my = ++token;
    injectStyleOnce();
    try { lastData = await computePending(); } catch (e) { return; }
    if (my !== token || currentView !== 'kondisi_bulanan') return;
    renderPanel();
  }
  window.kbPendingToggle = function () { showAll = !showAll; renderPanel(); };
  window.kbPendingOpen = async function (petak) {
    await openRecordModal('kondisi_bulanan', null);
    const v = keyOf(petak);
    const p = document.getElementById('kbPetakPrefix');
    const s = document.getElementById('kbPetakSuffix');
    if (!p || !s) return;
    p.value = v.slice(0, 3) === 'KDS' ? 'KDS' : 'PNS';
    s.value = v.slice(3);
    if (typeof kbPetakCombine === 'function') kbPetakCombine();
    s.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof onPetakSelected === 'function') onPetakSelected(v);
  };

  const _prevPaint = paintTablePage;
  paintTablePage = function (table) {
    _prevPaint.apply(this, arguments);
    if (table === 'kondisi_bulanan' && currentProfile?.role === 'staff') injectPanel();
  };

  /* ---------- 2) tanda hijau di form ---------- */
  function refreshFill() {
    const box = document.getElementById('kbMulti');
    if (!box) return;
    const blocks = [...box.querySelectorAll('.kb-block')];
    let empty = 0, total = 0;
    blocks.forEach(b => {
      const sels = [...b.querySelectorAll('select[data-kb]')];
      let ok = 0;
      sels.forEach(s => {
        const f = !!s.value;
        if (f) ok++;
        const w = s.closest('div');
        if (w) {
          w.classList.toggle('kb-field-ok', f);
          w.classList.toggle('kb-field-empty', !f);
          ['baik', 'cukup', 'kurang'].forEach(v => w.classList.toggle('kb-v-' + v, s.value.toLowerCase() === v));
        }
      });
      empty += sels.length - ok;
      total += sels.length;
      b.classList.toggle('kb-complete', ok === sels.length);
      const title = b.querySelector('.kb-block-title');
      let c = b.querySelector('.kb-count');
      if (!c && title) {
        c = document.createElement('span');
        c.className = 'kb-count';
        title.insertBefore(c, title.querySelector('.kb-status'));
      }
      if (c) c.textContent = `${ok}/${sels.length} terisi`;
    });

    const sum = document.getElementById('kbFillSummary');
    if (sum) {
      if (!blocks.length) { sum.style.display = 'none'; }
      else {
        sum.style.display = '';
        sum.className = empty ? 'kb-sum-bad' : 'kb-sum-ok';
        sum.id = 'kbFillSummary';
        sum.textContent = empty
          ? `Masih ${empty} dari ${total} field kosong. Klik untuk loncat ke field pertama yang kosong.`
          : `✓ Semua ${total} field terisi. Siap disimpan.`;
      }
    }
    const btn = document.querySelector('#modalOverlay .btn-primary');
    if (btn) {
      btn.disabled = blocks.length > 0 && empty > 0;
      btn.title = btn.disabled ? `Masih ${empty} field kosong` : '';
    }
  }

  const _prevOpen = openRecordModal;
  openRecordModal = async function (table, id) {
    await _prevOpen.apply(this, arguments);
    if (table !== 'kondisi_bulanan' || id || currentProfile?.role !== 'staff') return;
    const box = document.getElementById('kbMulti');
    if (!box) return;
    injectStyleOnce();
    const sum = document.createElement('div');
    sum.id = 'kbFillSummary';
    sum.style.display = 'none';
    sum.addEventListener('click', () => {
      const t = document.querySelector('#kbMulti .kb-field-empty select');
      if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus(); }
    });
    box.insertAdjacentElement('afterend', sum);
    const hist = document.createElement('details');
    hist.id = 'kbHistory'; hist.open = true; hist.style.display = 'none';
    box.insertAdjacentElement('beforebegin', hist);
    new MutationObserver(refreshFill).observe(box, { childList: true });
    box.addEventListener('change', refreshFill);
    refreshFill();
  };

  /* ---------- 4) riwayat bulan terisi per petak (di dalam form) ---------- */
  const HCOLS = [['kategori_lalang', 'Lalang'], ['kategori_perumpungan', 'Perump.'], ['kategori_rayutan', 'Rayutan'],
    ['kategori_intensitas_hama', 'Hama'], ['kategori_drainage', 'Drainage'], ['kategori_tanggul_berem', 'Tanggul']];
  let histToken = 0, histTimer = null;
  const scoreOf = r => {
    let sc = 0, any = false;
    STATUS_BULAN_TRIGGER_COLS.forEach(c => { const v = STATUS_BULAN_NILAI[r[c]]; if (v !== undefined) { any = true; sc += v * STATUS_BULAN_BOBOT[c]; } });
    return any ? sc : null;
  };
  const labelOf = sc => (sc >= 2.34 ? 'Baik' : sc >= 1.67 ? 'Cukup' : 'Kurang');
  const chip = v => (v ? `<span class="kbh-${String(v).toLowerCase()}">${esc(v)}</span>` : '·');

  async function renderHistory(petakVal) {
    const el = document.getElementById('kbHistory');
    if (!el) return;
    const key = keyOf(petakVal), my = ++histToken;
    const master = (await ensureData('pasca_harvest')).find(r => keyOf(r.petak) === key);
    if (my !== histToken) return;
    if (!master) { el.style.display = 'none'; el.innerHTML = ''; return; }
    let rows = [];
    try { const { data } = await supa.from('kondisi_bulanan').select('*').ilike('petak', key); rows = data || []; } catch (e) { /* pakai data lokal */ }
    if (my !== histToken) return;
    const byB = new Map();
    rows.concat((state.kondisi_bulanan?.data || []).filter(r => keyOf(r.petak) === key)).forEach(r => { const b = String(r.bulan); if (!byB.has(b)) byB.set(b, r); });
    const bapp = parseBapp(master.bapp);
    const filledNums = [...byB.keys()].map(Number).filter(x => x >= 1 && x <= 12);
    const total = Math.min(12, Math.max(bapp ? bulanBerjalan(bapp) : 0, ...filledNums, 0));
    if (!total) { el.style.display = 'none'; el.innerHTML = ''; return; }

    const acc = []; let terisi = 0, body = '';
    for (let k = 1; k <= total; k++) {
      let per = '';
      if (bapp) { const d = new Date(bapp.getFullYear(), bapp.getMonth() + k - 1, 1); per = `${MONTH_ID[d.getMonth()]} ${d.getFullYear()}`; }
      const r = byB.get(String(k));
      if (!r) { body += `<tr class="kbh-empty"><td>${k}</td><td>${per}</td><td colspan="8">belum diisi</td></tr>`; continue; }
      terisi++;
      const sc = scoreOf(r); if (sc !== null) acc.push(sc);
      const cum = acc.length ? acc.reduce((a, b) => a + b, 0) / acc.length : null;
      body += `<tr><td><b>${k}</b></td><td>${per}</td>${HCOLS.map(([c]) => `<td>${chip(r[c])}</td>`).join('')}<td>${chip(r.status_bulan || computeStatusBulan(r))}</td><td>${cum === null ? '·' : `${chip(labelOf(cum))} <small>${cum.toFixed(2)}</small>`}</td></tr>`;
    }
    el.style.display = '';
    el.innerHTML = `<summary>Riwayat ${esc(master.petak)} <small>${terisi} dari ${total} bulan terisi</small></summary>
      <div class="kbh-wrap"><table class="kbh"><tr><th>Bln</th><th>Periode</th>${HCOLS.map(([, l]) => `<th>${l}</th>`).join('')}<th>Status</th><th>Kumulatif</th></tr>${body}</table>
      <p class="kb-hint" style="margin:6px 0 0">Kumulatif = rata-rata skor bulan 1 sampai bulan itu (bobot sama dengan Status Bulan). Skor: Baik ≥ 2,34 · Cukup ≥ 1,67.</p></div>`;
  }

  if (typeof onPetakSelected === 'function') {
    const _prevSel = onPetakSelected;
    onPetakSelected = function (v) {
      const r = _prevSel.apply(this, arguments);
      clearTimeout(histTimer);
      histTimer = setTimeout(() => renderHistory(v), 250);
      return r;
    };
  }

  /* ---------- 3) bel notifikasi: hitungan bulan dari BAPP ---------- */
  if (typeof computePascaHarvestReminders === 'function') {
    const _prevRem = computePascaHarvestReminders;
    computePascaHarvestReminders = async function () {
      const base = await _prevRem.apply(this, arguments);
      if (!base || !reminderIsEligibleRole()) return base;
      let data;
      try { data = await computePending(); } catch (e) { return base; }
      const byKey = new Map();
      base.forEach(it => {
        it.alasan = it.alasan.filter(a => !a.startsWith('Kondisi Bulanan belum dicek'));
        byKey.set(keyOf(it.petak), it);
      });
      data.items.filter(i => i.missing.length).forEach(i => {
        const txt = `Kondisi Bulanan belum dicek: Bulan ${i.missing.join(', ')}`;
        const ex = byKey.get(keyOf(i.petak));
        if (ex) ex.alasan.push(txt);
        else { const it = { petak: i.petak, zona: i.zona, staff: i.staff, alasan: [txt] }; base.push(it); byKey.set(keyOf(i.petak), it); }
      });
      return base.filter(it => it.alasan.length);
    };
  }
})();
