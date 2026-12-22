/* =====================================================================
   KONDISI BULANAN — MONITORING INPUT STAFF (Bulan 1 s/d 12)
   Untuk supervisor, superintendent, manager, admin. Load SETELAH
   kondisi-bulanan-pending.js. Tidak butuh tabel/kolom baru.

   Cakupan petak = ensureData('pasca_harvest'), jadi ikut aturan app:
   supervisor -> petak atas namanya, superintendent -> zonanya,
   manager/admin -> semua.
   Bulan BAPP = Bulan 1, maksimal 12 (sama dengan form staff).
   ===================================================================== */
(function () {
  const ROLES = ['supervisor', 'superintendent', 'manager', 'admin'];
  const keyOf = v => (v || '').toString().trim().toUpperCase();
  let cache = null, zona = '', openKey = null, token = 0;

  function monthsDue(v, today) {
    const m = /^(\d{4})-(\d{2})/.exec(v || '');
    const d = m ? null : new Date(v || NaN);
    const y = m ? +m[1] : d.getFullYear(), mo = m ? +m[2] - 1 : d.getMonth();
    if (isNaN(y)) return null;
    return Math.max(0, Math.min(12, (today.getFullYear() - y) * 12 + today.getMonth() - mo + 1));
  }

  // Murni (tanpa DOM/DB) supaya gampang dites.
  function summarize(master, kbRows, today) {
    const petak = new Map();
    master.forEach(r => {
      const k = keyOf(r.petak);
      if (!k) return;
      const old = petak.get(k);
      if (!old) petak.set(k, { petak: r.petak, zona: r.zona, staff: r.staff, bapp: r.bapp });
      else { old.bapp = old.bapp || r.bapp; old.staff = old.staff || r.staff; }
    });
    const filled = new Set(kbRows.map(r => keyOf(r.petak) + '|' + Number(r.bulan)));
    const staff = new Map(), noBapp = [];
    petak.forEach((p, k) => {
      const n = monthsDue(p.bapp, today);
      if (n === null) { noBapp.push(p.petak); return; }
      if (!n) return; // BAPP di masa depan
      const sk = keyOf(p.staff);
      let s = staff.get(sk);
      if (!s) staff.set(sk, s = { key: sk, name: sk ? p.staff.trim() : '(tanpa nama staff)', zonas: new Set(),
        months: Array.from({ length: 12 }, () => ({ due: 0, done: 0 })), missing: 0, petak: [] });
      if (p.zona) s.zonas.add(String(p.zona).trim());
      const miss = [];
      for (let i = 1; i <= n; i++) {
        s.months[i - 1].due++;
        if (filled.has(k + '|' + i)) s.months[i - 1].done++; else miss.push(i);
      }
      s.missing += miss.length;
      if (miss.length) s.petak.push({ petak: p.petak, miss });
    });
    const list = [...staff.values()].sort((a, b) => b.missing - a.missing || a.name.localeCompare(b.name, 'id'));
    return { list, noBapp };
  }
  window.kbMonitorSummarize = summarize;

  async function load() {
    const master = await ensureData('pasca_harvest');
    await ensureData('kondisi_bulanan');
    // Referensi array berganti tiap data dimuat ulang (setelah simpan/refresh).
    const stamp = state.kondisi_bulanan.data;
    if (cache && cache.stamp === stamp && cache.master === master) return cache;
    // Sengaja tidak pakai baris hasil ensureData: untuk supervisor itu disaring
    // lewat kolom 'supervisor' di kondisi_bulanan, jadi input yang kolomnya
    // kosong/beda akan terbaca "belum diisi". Cocokkan cukup Petak + Bulan.
    const { data, error } = await fetchAllRows(() => supa.from('kondisi_bulanan').select('id,petak,bulan').order('id'));
    if (error) throw error;
    return (cache = { stamp, master, rows: data });
  }

  function html(data) {
    const { list, noBapp } = summarize(data.master, data.rows, new Date());
    const zonas = [...new Set(list.flatMap(s => [...s.zonas]))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
    if (!zonas.includes(zona)) zona = '';
    // Filter zona menghitung ulang dari petak zona itu saja.
    const shown = zona ? summarize(data.master.filter(r => String(r.zona || '').trim() === zona), data.rows, new Date()).list : list;
    const behind = shown.filter(s => s.missing).length;
    const cell = m => !m.due ? '<td class="kbm-none">–</td>'
      : `<td class="${m.done === m.due ? 'kbm-ok' : 'kbm-bad'}">${m.done}/${m.due}</td>`;
    const rows = shown.map(s => `
      <tr>
        <th scope="row"><button type="button" data-staff="${escapeHtml(s.key)}" aria-expanded="${openKey === s.key}">${escapeHtml(s.name)}</button></th>
        <td>${escapeHtml([...s.zonas].join(', '))}</td>${s.months.map(cell).join('')}
        <td class="${s.missing ? 'kbm-bad' : 'kbm-ok'}">${s.missing || '✓'}</td>
      </tr>
      ${openKey === s.key ? `<tr><td colspan="15" class="kbm-detail">${s.petak.length
        ? s.petak.map(p => `<div><b>${escapeHtml(p.petak)}</b> belum: Bulan ${p.miss.join(', ')}</div>`).join('')
        : 'Semua petak sudah lengkap.'}</div></td></tr>` : ''}`).join('');
    return `<div class="card-header" style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <span class="card-title">Monitoring Input Staff</span>
        <span style="font-size:12px;">${behind} dari ${shown.length} staff belum lengkap</span>
        ${zonas.length > 1 ? `<select class="input" id="kbmZona" aria-label="Filter zona" style="width:auto; margin-left:auto;">
          <option value="">Semua zona</option>${zonas.map(z => `<option value="${escapeHtml(z)}" ${z === zona ? 'selected' : ''}>Zona ${escapeHtml(z)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="card-body">
        ${shown.length ? `<div style="overflow-x:auto;"><table class="kbm">
          <tr><th>Staff</th><th>Zona</th>${Array.from({ length: 12 }, (_, i) => `<th>Bln ${i + 1}</th>`).join('')}<th>Belum</th></tr>${rows}</table></div>
          <p class="kbm-note">Angka = petak terisi / petak yang sudah jatuh tempo. "Belum" = jumlah isian petak-bulan yang kosong. Klik nama staff untuk rinciannya.</p>`
          : '<p class="kbm-note">Belum ada petak dengan BAPP yang sudah berjalan.</p>'}
        ${noBapp.length ? `<p class="kbm-note">${noBapp.length} petak tanpa tanggal BAPP, tidak dihitung: ${noBapp.map(escapeHtml).join(', ')}</p>` : ''}
      </div>`;
  }

  function render() {
    document.getElementById('kbMonitorPanel')?.remove();
    const grid = document.querySelector('.kpi-grid');
    if (!grid || !cache) return;
    if (!document.getElementById('kbmStyle')) {
      const st = document.createElement('style');
      st.id = 'kbmStyle';
      st.textContent = `
        table.kbm { width:100%; border-collapse:collapse; font-size:12px; }
        .kbm th, .kbm td { padding:6px 8px; border-bottom:1px solid rgba(128,128,128,.2); text-align:center; white-space:nowrap; }
        .kbm th:first-child { text-align:left; }
        .kbm th button { background:none; border:0; padding:0; color:inherit; font:inherit; font-weight:700; cursor:pointer; text-decoration:underline; }
        .kbm .kbm-ok { color:var(--accent-green); font-weight:700; }
        .kbm .kbm-bad { color:var(--accent-red); background:rgba(220,60,60,.12); font-weight:700; }
        .kbm .kbm-none { color:var(--text-faint); }
        .kbm .kbm-detail { text-align:left; white-space:normal; }
        .kbm-note { font-size:11.5px; color:var(--text-faint); margin-top:8px; }`;
      document.head.appendChild(st);
    }
    const el = document.createElement('div');
    el.id = 'kbMonitorPanel';
    el.className = 'card';
    el.style.marginBottom = '16px';
    el.innerHTML = html(cache);
    el.addEventListener('click', e => {
      const b = e.target.closest('button[data-staff]');
      if (b) { openKey = openKey === b.dataset.staff ? null : b.dataset.staff; render(); }
    });
    el.addEventListener('change', e => { if (e.target.id === 'kbmZona') { zona = e.target.value; render(); } });
    grid.insertAdjacentElement('afterend', el);
  }

  const _prevPaint = paintTablePage;
  paintTablePage = function (table) {
    _prevPaint.apply(this, arguments);
    if (table !== 'kondisi_bulanan' || !ROLES.includes(currentProfile?.role)) return;
    const my = ++token;
    load().then(() => { if (my === token && currentView === 'kondisi_bulanan') render(); })
      .catch(e => toast('Gagal memuat monitoring: ' + e.message, true));
  };
})();
