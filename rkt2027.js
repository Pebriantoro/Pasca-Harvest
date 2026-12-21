(function () {
  const L = window.RKT27, $ = id => document.getElementById(id), fmt = n => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  let supa = null, roleInfo = '';
  // Token dari tab utama dipasang langsung di header Authorization (tidak bergantung setSession).
  const mkClient = token => window.supabase.createClient(window.SUPABASE_CONFIG.url, window.SUPABASE_CONFIG.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: 'Bearer ' + token } } });
  const jwtSub = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; } };
  const FKEYS = [['blok', 'Blok'], ['action_plan_1', 'Action Plan'], ['varietas', 'Varietas'], ['kemasakan', 'Kemasakan'], ['status_awal', 'Status Awal'], ['umur_tebang', 'Umur Tebang']];
  const COLORS = ['#D9A94A', '#5FAE7D', '#5B8FA8', '#C1543C', '#9B7BC4', '#7FB7A3', '#C79A6B', '#6C8EBF'];
  let ALL = [], F = {}, isAdmin = false, phKey = 'phasing_1', sortK = 'petak', sortD = 1, charts = {}, importRows = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function getHandoff() {
    return new Promise(res => {
      if (!window.opener) return res(null);
      const t = setTimeout(() => res(null), 3000);
      window.addEventListener('message', function h(ev) {
        if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'rkt27-session') return;
        clearTimeout(t); window.removeEventListener('message', h); res(ev.data);
      });
      window.opener.postMessage({ type: 'rkt27-need' }, location.origin);
    });
  }
  async function init() {
    $('rBack').onclick = e => { if (window.opener && !window.opener.closed) { e.preventDefault(); window.opener.focus(); window.close(); } };
    const tok = await getHandoff();
    if (!tok) { state('Sesi login tidak ditemukan. Buka halaman ini lewat tombol <b>RKT 2027</b> di aplikasi (tab utama harus masih terbuka dan login). <a class="r-btn" href="index.html">Ke halaman login</a>'); $('rAsOf').textContent = ''; return; }
    supa = mkClient(tok.access_token);
    const uid = jwtSub(tok.access_token);
    if (!uid) { state('Sesi login tidak valid. Tutup tab ini, login ulang di aplikasi, lalu buka RKT 2027 lagi.'); return; }
    const { data: prof, error: pe } = await supa.from('profiles').select('role').eq('id', uid).maybeSingle();
    isAdmin = !!prof && prof.role === 'admin';
    roleInfo = pe ? 'gagal baca profil: ' + pe.message : 'role: ' + (prof ? prof.role : 'profil tidak ditemukan');
    $('rImportBtn').style.display = isAdmin ? '' : 'none';
    $('rImportBtn').onclick = () => $('rFile').click();
    $('rFile').onchange = onFile;
    $('rFilterToggle').onclick = () => $('rFilters').classList.toggle('open');
    $('rSearch').oninput = renderTable;
    $('rExport').onclick = exportXlsx;
    document.querySelectorAll('.r-seg button').forEach(b => b.onclick = () => { phKey = b.dataset.ph; document.querySelectorAll('.r-seg button').forEach(x => x.classList.toggle('on', x === b)); renderCharts(); });
    await load();
  }
  async function load() {
    state('Memuat data…');
    try {
      let all = [], from = 0;
      for (;;) { const { data, error } = await supa.from('rkt2027_petak').select('*').range(from, from + 999); if (error) throw error; all = all.concat(data); if (data.length < 1000) break; from += 1000; }
      ALL = all;
    } catch (e) { state(`Gagal memuat data: ${esc(e.message || e)} <button class="r-btn" onclick="location.reload()">Coba lagi</button>`); return; }
    if (!ALL.length) { state(isAdmin ? 'Belum ada data RKT 2027. Klik <b>Import Excel</b> untuk mengisi.' : 'Belum ada data RKT 2027.'); $('rAsOf').textContent = 'Belum ada data · ' + roleInfo; return; }
    const t = ALL.map(r => r.imported_at).sort().pop(); $('rAsOf').textContent = 'Data per ' + new Date(t).toLocaleString('id-ID') + ' · ' + roleInfo;
    $('rState').style.display = 'none'; $('rBody').style.display = ''; buildFilters(); render();
  }
  function state(h) { $('rState').style.display = ''; $('rState').innerHTML = h; $('rBody').style.display = 'none'; }
  function buildFilters() {
    $('rFilters').style.display = '';
    $('rFilters').innerHTML = FKEYS.map(([k, n]) => `<label>${n}<select data-k="${k}"><option value="">Semua</option>${[...new Set(ALL.map(r => r[k]).filter(v => v != null))].sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true })).map(v => `<option>${esc(v)}</option>`).join('')}</select></label>`).join('') + '<label>&nbsp;<button class="r-btn r-ghost" id="rReset">Reset</button></label>';
    $('rFilters').querySelectorAll('select').forEach(s => s.onchange = () => { F[s.dataset.k] = s.value; render(); });
    $('rReset').onclick = () => { F = {}; $('rFilters').querySelectorAll('select').forEach(s => s.value = ''); render(); };
  }
  const rows = () => L.filter(ALL, F);
  function render() { renderKpi(); renderCharts(); renderMatrix(); renderInsight(); renderTable(); }
  function renderKpi() {
    const k = L.kpi(rows()), c = (b, t, s) => `<div class="r-card"><b>${b}</b><span>${t}${s ? '<br>' + s : ''}</span></div>`;
    $('rKpi').innerHTML = c(fmt(k.ha) + ' Ha', 'Total Petak & Luas', fmt(k.petak) + ' petak') + c(fmt(k.tebangGiling) + ' Ha', 'Tebang Giling') +
      c(fmt(k.replanting) + ' Ha', 'Replanting + New Plant Cane + Tebang Bibit') + c(fmt(k.nonRkt) + ' Ha', 'Non RKT', k.nonRktPetak + ' petak') + c(k.umurAvg == null ? '-' : fmt(k.umurAvg), 'Rata-rata umur tebang (bulan)');
  }
  function draw(id, cfg) { if (charts[id]) charts[id].destroy(); cfg.options = Object.assign({ responsive: true, plugins: { legend: { labels: { color: '#cfd8d2' } } } }, cfg.options || {}); charts[id] = new Chart($(id), cfg); }
  const axis = { ticks: { color: '#9fb0a6' }, grid: { color: 'rgba(255,255,255,.06)' } };
  function renderCharts() {
    const R = rows(), P = L.phasing(R, phKey), P2 = L.phasing(R, 'phasing_2');
    draw('cPhasing', { data: { labels: P.cols, datasets: [
      { type: 'bar', label: 'Ha (' + (phKey === 'phasing_1' ? 'Phasing 1' : 'HVT') + ')', data: P.ha, backgroundColor: COLORS[0], yAxisID: 'y' },
      { type: 'bar', label: 'Ha Phasing 2', data: P2.cols.length ? P.cols.map(c => P2.ha[P2.cols.indexOf(c)] || 0) : [], backgroundColor: COLORS[2], yAxisID: 'y' },
      { type: 'line', label: 'Jumlah petak', data: P.petak, borderColor: COLORS[1], backgroundColor: COLORS[1], yAxisID: 'y2' }] },
      options: { scales: { x: axis, y: { ...axis, title: { display: true, text: 'Ha', color: '#9fb0a6' } }, y2: { position: 'right', ticks: { color: '#9fb0a6' }, grid: { display: false } } } } });
    const ap = L.group(R, 'action_plan_1');
    draw('cAP', { type: 'doughnut', data: { labels: ap.map(x => x.k), datasets: [{ data: ap.map(x => x.ha), backgroundColor: COLORS }] } });
    const tot = L.ha(R) || 1;
    $('tAP').innerHTML = `<table class="r-table"><tr><th>Action Plan</th><th>Petak</th><th>Ha</th><th>%</th></tr>${ap.map(x => `<tr><td>${esc(x.k)}</td><td class="n">${x.petak}</td><td class="n">${fmt(x.ha)}</td><td class="n">${fmt(x.ha / tot * 100)}</td></tr>`).join('')}</table>`;
    const bl = [...new Set(R.map(r => r.blok || '(kosong)'))].sort();
    draw('cBlok', { type: 'bar', data: { labels: bl, datasets: ap.map((a, i) => ({ label: a.k, backgroundColor: COLORS[i % COLORS.length], data: bl.map(b => L.ha(R.filter(r => (r.blok || '(kosong)') === b && r.action_plan_1 === a.k))) })) }, options: { scales: { x: { ...axis, stacked: true }, y: { ...axis, stacked: true } } } });
    const vr = L.group(R, 'varietas');
    draw('cVar', { type: 'bar', data: { labels: vr.map(x => x.k), datasets: [{ label: 'Ha', data: vr.map(x => x.ha), backgroundColor: COLORS[1] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: axis, y: axis } } });
    const km = L.group(R, 'kemasakan');
    draw('cKem', { type: 'doughnut', data: { labels: km.map(x => x.k), datasets: [{ data: km.map(x => x.ha), backgroundColor: COLORS }] } });
    const st = L.group(R, 'status_awal').sort((a, b) => a.k.localeCompare(b.k, 'id', { numeric: true }));
    draw('cRat', { type: 'bar', data: { labels: st.map(x => x.k), datasets: [{ label: 'Ha', data: st.map(x => x.ha), backgroundColor: COLORS[0] }] }, options: { plugins: { legend: { display: false } }, scales: { x: axis, y: axis } } });
    const um = [8, 9, 10, 11, 12], pu = L.group(R.filter(r => r.umur_tebang != null), 'umur_tebang');
    draw('cUmur', { type: 'bar', data: { labels: um, datasets: [{ label: 'Ha', data: um.map(u => (pu.find(x => x.k === String(u)) || { ha: 0 }).ha), backgroundColor: COLORS[2] }] }, options: { plugins: { legend: { display: false } }, scales: { x: axis, y: axis } } });
  }
  function mtx(id, m) {
    $(id).innerHTML = `<table class="r-table"><tr><th></th>${m.cols.map(c => `<th>${c}</th>`).join('')}<th>Total</th></tr>${m.rows.map(r => `<tr><td><b>${esc(r.k)}</b></td>${r.cells.map(v => `<td class="n">${v ? fmt(v) : '·'}</td>`).join('')}<td class="n"><b>${fmt(r.cells.reduce((a, b) => a + b, 0))}</b></td></tr>`).join('')}</table>`;
  }
  function renderMatrix() { const R = rows().filter(r => r.phasing_1 && r.phasing_1 !== 'Non RKT'), cols = L.phasing(rows(), 'phasing_1').cols; mtx('mVar', L.matrix(R, 'varietas', 'phasing_1', cols)); mtx('mRat', L.matrix(R, 'status_awal', 'phasing_1', cols)); }
  function renderInsight() { $('rInsight').innerHTML = L.insights(rows()).map(t => `<li>${esc(t)}</li>`).join(''); }
  const TCOLS = ['petak', 'blok', 'size_ha', 'status_awal', 'action_plan_1', 'phasing_1', 'phasing_hvt', 'action_plan_2', 'phasing_2', 'umur_tebang', 'varietas', 'kemasakan'];
  function tableRows() {
    const q = $('rSearch').value.trim().toLowerCase();
    return rows().filter(r => !q || [r.petak, r.blok, r.varietas, r.action_plan_1].some(v => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => (a[sortK] > b[sortK] ? 1 : a[sortK] < b[sortK] ? -1 : 0) * sortD);
  }
  function renderTable() {
    const t = $('rTable'), R = tableRows();
    t.innerHTML = `<tr>${TCOLS.map(c => `<th data-k="${c}">${c.replace(/_/g, ' ')}${sortK === c ? (sortD > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr>` +
      R.slice(0, 500).map(r => `<tr>${TCOLS.map(c => `<td class="${c === 'size_ha' || c === 'umur_tebang' ? 'n' : ''}">${esc(r[c] == null ? '' : r[c])}</td>`).join('')}</tr>`).join('');
    t.querySelectorAll('th').forEach(th => th.onclick = () => { sortD = sortK === th.dataset.k ? -sortD : 1; sortK = th.dataset.k; renderTable(); });
  }
  function exportXlsx() { const ws = XLSX.utils.json_to_sheet(tableRows().map(r => { const o = {}; TCOLS.forEach(c => o[c] = r[c]); return o; })); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'RKT 2027'); XLSX.writeFile(wb, 'RKT2027-Estate2.xlsx'); }

  /* ---------- import (admin) ---------- */
  function modal(h) { $('rModalBox').innerHTML = h; $('rModal').style.display = 'flex'; }
  const closeModal = () => { $('rModal').style.display = 'none'; };
  window.rkt27Close = closeModal;
  async function onFile(e) {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const nm = wb.SheetNames.find(n => n.trim().toUpperCase() === 'ESTATE 2');
      if (nm) return usesheet(wb, nm);
      modal(`<div class="r-title">Sheet "ESTATE 2" tidak ditemukan. Pilih sheet:</div>${wb.SheetNames.map(n => `<button class="r-btn r-ghost" style="margin:4px" data-s="${esc(n)}">${esc(n)}</button>`).join('')}`);
      $('rModalBox').querySelectorAll('button').forEach(b => b.onclick = () => usesheet(wb, b.dataset.s));
    } catch (err) { modal(`<p>File tidak bisa dibaca: ${esc(err.message)}</p><button class="r-btn" onclick="rkt27Close()">Tutup</button>`); }
  }
  function usesheet(wb, name) {
    const res = L.parseSheet(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }));
    if (res.missing.length) return modal(`<p><b>File tidak sesuai.</b> Kolom hilang: ${res.missing.join(', ')}</p><button class="r-btn" onclick="rkt27Close()">Tutup</button>`);
    importRows = res.rows; const ap = L.group(res.rows, 'action_plan_1');
    modal(`<div class="r-title">Preview Import (ganti total)</div>
      <p><b>${res.rows.length}</b> petak valid · <b>${fmt(L.ha(res.rows))}</b> Ha</p>
      <table class="r-table"><tr><th>Action Plan 1</th><th>Petak</th><th>Ha</th></tr>${ap.map(x => `<tr><td>${esc(x.k)}</td><td class="n">${x.petak}</td><td class="n">${fmt(x.ha)}</td></tr>`).join('')}</table>
      ${res.errors.length ? `<p style="color:var(--accent-red-text)"><b>${res.errors.length} baris dilewati:</b></p><ul style="font-size:12px;max-height:140px;overflow:auto">${res.errors.map(x => `<li>Baris ${x.line} ${esc(x.petak)}: ${esc(x.msg)}</li>`).join('')}</ul>` : ''}
      <p class="r-muted">Seluruh data RKT 2027 lama akan dihapus dan diganti data ini.</p>
      <button class="r-btn" id="rSave" ${res.rows.length ? '' : 'disabled'}>Simpan (ganti total)</button> <button class="r-btn r-ghost" onclick="rkt27Close()">Batal</button>`);
    $('rSave').onclick = async () => {
      if (!confirm(`Ganti SEMUA data RKT 2027 dengan ${importRows.length} petak ini?`)) return;
      $('rSave').disabled = true; $('rSave').textContent = 'Menyimpan…';
      const { error } = await supa.rpc('rkt2027_replace', { rows: importRows });
      if (error) { alert('Gagal menyimpan (data lama tetap aman): ' + error.message); $('rSave').disabled = false; $('rSave').textContent = 'Simpan (ganti total)'; return; }
      closeModal(); F = {}; await load();
    };
  }
  init();
})();
