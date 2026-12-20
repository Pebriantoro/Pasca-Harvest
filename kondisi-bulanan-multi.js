/* =====================================================================
   KONDISI BULANAN — MULTI INPUT PER PETAK (akun STAFF, tambah data)
   ---------------------------------------------------------------------
   Begitu staff memilih petak, sistem baca tanggal BAPP petak itu dari master
   (tabel pasca_harvest) lalu menghitung berapa bulan yang SUDAH berjalan sampai
   hari ini (bulan BAPP dihitung sebagai Bulan 1). Contoh: BAPP 2 Nov 2026,
   hari ini 20 Des 2026 -> 2 bulan (Bulan 1 = Nov, Bulan 2 = Des) harus diisi.
   Form menampilkan satu blok kategori per bulan yang BELUM diisi, dan semuanya
   disimpan sekaligus (satu baris kondisi_bulanan per bulan).
   Kalau BAPP petak kosong, form kembali ke input satu bulan seperti biasa.
   ===================================================================== */
(function () {
  const MONTH_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const KB_BASE_COLS = ['bulan', ...STATUS_BULAN_TRIGGER_COLS, 'status_bulan'];
  const kb = { mode: 'single', petak: null, months: [], token: 0 };

  // Peta petak -> master, sekarang ikut membawa tanggal BAPP.
  getPetakZonaMap = async function () {
    const rows = await ensureData('pasca_harvest');
    const map = new Map();
    rows.forEach(r => {
      const key = (r.petak || '').toString().trim().toUpperCase();
      if (!key) return;
      const old = map.get(key);
      if (old) { if (!old.bapp && r.bapp) old.bapp = r.bapp; return; }
      map.set(key, { petak: r.petak, zona: r.zona, superitendent: r.superitendent, supervisor: r.supervisor, staff: r.staff, bapp: r.bapp });
    });
    return map;
  };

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
  function labelBulan(bapp, k) {
    const idx = bapp.getMonth() + (k - 1);
    return MONTH_ID[idx % 12] + ' ' + (bapp.getFullYear() + Math.floor(idx / 12));
  }
  async function bulanTerisi(petakKey) {
    const set = new Set();
    try {
      const { data } = await supa.from('kondisi_bulanan').select('bulan').ilike('petak', petakKey);
      (data || []).forEach(r => set.add(String(r.bulan)));
    } catch (e) { /* pakai data lokal saja */ }
    (state.kondisi_bulanan?.data || [])
      .filter(r => (r.petak || '').toString().trim().toUpperCase() === petakKey)
      .forEach(r => set.add(String(r.bulan)));
    return set;
  }

  function setMode(mode) {
    kb.mode = mode;
    const form = $('#recordForm');
    if (!form) return;
    KB_BASE_COLS.forEach(c => {
      const box = form.elements[c]?.closest('div');
      if (box) box.style.display = mode === 'multi' ? 'none' : '';
    });
  }

  function statusBadge(block) {
    const row = {};
    block.querySelectorAll('[data-kb]').forEach(el => { row[el.dataset.kb] = el.value; });
    const st = computeStatusBulan(row);
    const el = block.querySelector('.kb-status');
    if (!el) return;
    el.textContent = st ? 'Status: ' + st : '(belum lengkap)';
    el.style.color = st === 'Baik' ? 'var(--accent-green)' : st === 'Cukup' ? 'var(--accent-gold)' : st === 'Kurang' ? 'var(--accent-red)' : 'var(--text-faint)';
  }

  async function renderBlocks(petakVal) {
    const box = $('#kbMulti');
    if (!box) return;
    const key = (petakVal || '').toString().trim().toUpperCase();
    const info = currentPetakZonaMap.get(key);
    if (!info) {
      if (kb.petak) { kb.petak = null; kb.months = []; }
      setMode('single');
      box.innerHTML = '<p class="kb-hint">Pilih petak untuk menampilkan bulan yang harus diisi.</p>';
      setMode('multi');
      return;
    }
    if (key === kb.petak) return; // petak sama: jangan timpa isian staff
    const my = ++kb.token;
    kb.petak = key;
    box.innerHTML = '<p class="kb-hint">Menghitung bulan yang harus diisi…</p>';

    const bapp = parseBapp(info.bapp);
    if (!bapp) {
      setMode('single');
      kb.months = [];
      box.innerHTML = '<p class="kb-hint">Tanggal BAPP petak ini belum ada di master, jadi bulan tidak bisa dihitung otomatis. Isi satu bulan manual di bawah.</p>';
      return;
    }
    const n = bulanBerjalan(bapp);
    const terisi = await bulanTerisi(key);
    if (my !== kb.token) return; // petak sudah berganti saat menunggu
    const perlu = [];
    for (let k = 1; k <= n; k++) if (!terisi.has(String(k))) perlu.push(k);
    kb.months = perlu;
    setMode('multi');

    const bappTxt = `${bapp.getDate()} ${MONTH_ID[bapp.getMonth()]} ${bapp.getFullYear()}`;
    const sudah = [...terisi].filter(b => +b >= 1 && +b <= n).sort((a, b) => a - b);
    let head = `<p class="kb-hint">BAPP <b>${bappTxt}</b> &middot; sampai sekarang berjalan <b>${n} bulan</b>.`;
    if (sudah.length) head += ` Sudah terisi: Bulan ${sudah.join(', ')}.`;
    head += perlu.length ? ` Yang harus diisi: <b>Bulan ${perlu.join(', ')}</b>.</p>` : ' Semua bulan sudah terisi untuk petak ini.</p>';

    const blocks = perlu.map(k => `
      <div class="kb-block" data-bulan="${k}">
        <div class="kb-block-title">Bulan ${k} <span class="kb-hint">(${labelBulan(bapp, k)})</span>
          <span class="kb-status kb-hint" style="float:right;">(belum lengkap)</span></div>
        <div class="form-grid">
          ${STATUS_BULAN_TRIGGER_COLS.map(c => `
            <div><label class="field-label">${FIELD_META[c].label}</label>
              <select class="input" data-kb="${c}"><option value="">–</option>${KATEGORI3.map(o => `<option value="${o}">${o}</option>`).join('')}</select>
            </div>`).join('')}
        </div>
      </div>`).join('');
    box.innerHTML = head + blocks;
  }

  // Render ulang blok tiap kali petak berubah / terpilih.
  const _prevOnPetakSelected = onPetakSelected;
  onPetakSelected = function (v) {
    _prevOnPetakSelected(v);
    if ($('#kbMulti')) renderBlocks(v);
  };

  const _prevOpenRecordModal = openRecordModal;
  openRecordModal = async function (table, id) {
    await _prevOpenRecordModal.apply(this, arguments);
    kb.mode = 'single'; kb.petak = null; kb.months = []; kb.token++;
    if (table !== 'kondisi_bulanan' || id || currentProfile?.role !== 'staff') return;
    const form = $('#recordForm');
    if (!form || !$('#modalOverlay')?.querySelector('.btn-primary')) return; // mode baca saja
    if (!document.getElementById('kbMultiStyle')) {
      const st = document.createElement('style');
      st.id = 'kbMultiStyle';
      st.textContent = `
        .kb-hint { font-size: 11.5px; color: var(--text-faint); margin: 4px 0 8px; font-weight: 400; }
        .kb-block { border: 1px solid rgba(128,128,128,.3); border-left: 3px solid var(--accent-green); border-radius: 12px; padding: 12px 14px; margin-top: 10px; }
        .kb-block-title { font-weight: 700; font-size: 13px; margin-bottom: 8px; }`;
      document.head.appendChild(st);
    }
    const box = document.createElement('div');
    box.id = 'kbMulti';
    box.style.gridColumn = '1 / -1';
    form.appendChild(box);
    box.addEventListener('change', e => { const b = e.target.closest('.kb-block'); if (b) statusBadge(b); });
    renderBlocks(form.elements.petak?.value || '');
  };

  async function multiSave() {
    const form = $('#recordForm');
    const cfg = TABLES.kondisi_bulanan;
    if (!kb.months.length) { toast('Tidak ada bulan yang perlu diisi untuk petak ini', true); return; }
    const base = {};
    ['petak', 'zona', 'superitendent', 'supervisor', 'staff'].forEach(c => {
      const v = form.elements[c]?.value;
      base[c] = v === '' || v === undefined ? null : v;
    });
    if (!base.petak) { toast('Kolom Petak wajib diisi', true); return; }

    const rows = [];
    for (const k of kb.months) {
      const block = form.querySelector(`.kb-block[data-bulan="${k}"]`);
      const p = { ...base, bulan: String(k) };
      for (const c of STATUS_BULAN_TRIGGER_COLS) {
        const v = block?.querySelector(`[data-kb="${c}"]`)?.value;
        if (!v) { toast(`Bulan ${k}: lengkapi semua kategori (${FIELD_META[c].label} belum diisi)`, true); return; }
        p[c] = v;
      }
      p.status_bulan = computeStatusBulan(p) || null;
      p.status_approval = APPROVAL_PENDING;
      const errors = validatePayload(cfg, p);
      if (errors.length) { toast(`Bulan ${k}: ${errors[0]}`, true); return; }
      rows.push(p);
    }
    const ok = await confirmDialog(`Simpan ${rows.length} bulan (Bulan ${kb.months.join(', ')}) untuk petak ${base.petak}?`, 'Simpan');
    if (!ok) return;

    if (!navigator.onLine) {
      for (const p of rows) await queueOfflineAction({ table: 'kondisi_bulanan', action: 'insert', payload: p, recordId: null, before: null });
      toast('Offline — data disimpan lokal, akan disinkron otomatis saat online kembali', true);
      closeModal();
      return;
    }
    let res = await supa.from('kondisi_bulanan').insert(rows).select();
    if (res.error && /schema cache/i.test(res.error.message) && res.error.message.includes('status_approval')) {
      res = await supa.from('kondisi_bulanan').insert(rows.map(r => { const c = { ...r }; delete c.status_approval; return c; })).select();
    }
    if (res.error) { toast('Gagal menyimpan: ' + res.error.message, true); return; }

    toast(`${rows.length} bulan berhasil ditambahkan untuk petak ${base.petak}`);
    rows.forEach((p, i) => logFieldAudit('kondisi_bulanan', res.data?.[i]?.id, p.petak, null, p, cfg.columns, 'form'));
    await logNotification({ table: 'kondisi_bulanan', action: 'tambah', petakList: [base.petak], zona: base.zona });
    closeModal();
    state.kondisi_bulanan.loaded = false;
    await ensureData('kondisi_bulanan');
    paintTablePage('kondisi_bulanan', state.kondisi_bulanan.data);
    refreshAllCounts();
  }

  const _prevSaveRecord = saveRecord;
  saveRecord = async function (table, id) {
    if (table === 'kondisi_bulanan' && !id && kb.mode === 'multi' && $('#kbMulti')) return multiSave();
    return _prevSaveRecord(table, id);
  };
})();
