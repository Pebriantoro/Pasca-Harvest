/* RKT 2027 — launcher: popup sekali per login, item sidebar, kartu di Beranda.
   Load SETELAH app.js (dan modul lain). Tidak mengubah perilaku RKT 2026. */
(function () {
  const KEY = 'rkt27_popup_shown', URL27 = 'rkt2027.html';
  // Buka di TAB BARU. Sesi app utama hanya ada di memori (persistSession:false),
  // jadi tab baru meminta sesi lewat postMessage (tidak disimpan di storage).
  const go = () => { window.open(URL27, '_blank'); };
  window.rkt27Go = go;
  window.addEventListener('message', async ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'rkt27-need') return;
    try {
      const { data: { session } } = await supa.auth.getSession();
      if (session) ev.source.postMessage({ type: 'rkt27-session', access_token: session.access_token, refresh_token: session.refresh_token }, location.origin);
    } catch (e) { console.warn('rkt27 session', e); }
  });

  function addSidebar() {
    if (document.getElementById('navRkt2027')) return;
    const nav = document.querySelector('#sidebarNav .nav-item-beranda'); if (!nav) return;
    const a = document.createElement('a');
    a.id = 'navRkt2027'; a.className = 'nav-item'; a.onclick = go;
    a.innerHTML = '<span class="material-symbols-outlined nav-item-icon">event_upcoming</span><span>RKT 2027</span>';
    nav.insertAdjacentElement('afterend', a);
  }
  function addBeranda() {
    const pc = document.getElementById('pageContent');
    if (!pc || document.getElementById('rkt27Card') || (typeof currentView !== 'undefined' && currentView !== 'beranda')) return;
    const c = document.createElement('div');
    c.id = 'rkt27Card'; c.className = 'card'; c.style.cssText = 'margin-bottom:16px;padding:14px 18px;display:flex;align-items:center;gap:14px;cursor:pointer;border:1px solid var(--accent-gold)';
    c.onclick = go;
    c.innerHTML = '<span class="material-symbols-outlined" style="color:var(--accent-gold);font-size:28px">event_upcoming</span><div style="flex:1"><b>RKT 2027 Estate 2</b><div style="font-size:12px;color:var(--text-faint)">Grafik & analisa phasing tebang, komposisi Action Plan, blok/varietas, umur & ratoon</div></div><span style="color:var(--accent-gold);font-weight:700">Buka →</span>';
    pc.insertBefore(c, pc.firstChild);
  }
  function popup() {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    o.innerHTML = '<div style="background:var(--bg-card);border:1px solid var(--accent-gold);border-radius:16px;padding:24px;max-width:380px;text-align:center"><div style="font-size:18px;font-weight:700;margin-bottom:6px">RKT 2027 sudah tersedia</div><p style="font-size:13px;color:var(--text-muted);margin:0 0 16px">Lihat grafik dan analisa Rencana Kerja Tahunan 2027 Estate 2.</p><button class="btn btn-primary" id="r27Open">Buka RKT 2027</button> <button class="btn" id="r27Close">Nanti</button></div>';
    document.body.appendChild(o);
    o.querySelector('#r27Open').onclick = go;
    o.querySelector('#r27Close').onclick = () => o.remove();
  }

  if (typeof onAuthenticated === 'function') {
    const prev = onAuthenticated;
    onAuthenticated = async function () {
      const r = await prev.apply(this, arguments);
      try { addSidebar(); addBeranda(); popup(); } catch (e) { console.warn('rkt27 launcher', e); }
      return r;
    };
  }
  if (typeof navigate === 'function') {
    const prevNav = navigate;
    navigate = async function (view) {
      const r = await prevNav.apply(this, arguments);
      try { addSidebar(); if (view === 'beranda') setTimeout(addBeranda, 150); } catch (e) {}
      return r;
    };
  }
  if (typeof supa !== 'undefined' && supa.auth) supa.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') sessionStorage.removeItem(KEY); });
})();
