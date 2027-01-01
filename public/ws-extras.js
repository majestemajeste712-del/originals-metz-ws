/* WS Original's V2.1 — bureau, acceptation auto, tableau de bord, médias (s'ajoute à app.js sans le modifier) */
(function () {
  const $ = id => document.getElementById(id);

  function wrap(name, after, before) {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function (...args) {
      if (before && before.apply(this, args) === false) return;
      const res = orig.apply(this, args);
      const run = () => { try { after && after.apply(this, args); } catch (e) { console.warn(name, e); } };
      if (res && typeof res.then === 'function') return res.then(v => { run(); return v; });
      run();
      return res;
    };
  }

  // ---------- Panier bureau (colonne de droite) ----------
  function renderDesktopCart() {
    const el = $('desktopCart');
    if (!el || typeof cart === 'undefined') return;
    const count = cart.reduce((s, i) => s + i.qty, 0);
    const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const pick = typeof fulfillmentType !== 'undefined' && fulfillmentType === 'pickup';
    const canPick = !(store && store.clickAndCollectEnabled === false);
    const items = cart.length ? cart.map((c, i) => `
      <div class="dc-row">
        <div><strong>${esc(c.name)}</strong>${(c.displayDetails || c.instructions) ? `<div style="font-size:11.5px;color:var(--amber);">${esc(c.displayDetails || c.instructions)}</div>` : ''}
        <div style="color:var(--muted);font-size:12px;">${euro(c.price * c.qty)}</div></div>
        <div class="dc-qty"><button class="btn btn-soft btn-sm" onclick="deskCartQty(${i},-1)">−</button><strong>${c.qty}</strong><button class="btn btn-soft btn-sm" onclick="deskCartQty(${i},1)">+</button></div>
      </div>`).join('') : '<div class="dc-empty">Votre panier est vide.<br/>Choisissez un plat dans la carte, il apparaîtra ici.</div>';
    el.innerHTML = `
      <div class="dc-head"><strong style="font-size:16px;">Votre commande</strong><span class="pill pill-neutral">${count} article${count > 1 ? 's' : ''}</span></div>
      <div class="seg" style="margin-bottom:8px;">
        <button class="${pick ? '' : 'active'}" onclick="setFulfillmentType('delivery')">Livraison</button>
        ${canPick ? `<button class="${pick ? 'active' : ''}" onclick="setFulfillmentType('pickup')">À emporter</button>` : ''}
      </div>
      <div class="dc-items">${items}</div>
      <div style="display:flex;justify-content:space-between;font-size:14px;"><span>Sous-total</span><strong>${euro(sub)}</strong></div>
      <div style="font-size:11.5px;color:var(--muted);margin:4px 0 12px;">${pick ? 'Retrait gratuit au restaurant.' : 'Frais de livraison calculés selon votre adresse.'} Aucun minimum.</div>
      <button class="btn btn-brand" style="width:100%;padding:13px;font-size:14.5px;" ${count ? '' : 'disabled'} onclick="openCheckoutModal()">Commander • ${euro(sub)}</button>`;
  }
  window.deskCartQty = function (i, d) {
    if (!cart[i]) return;
    cart[i].qty += d;
    if (cart[i].qty <= 0) cart.splice(i, 1);
    saveCart();
  };
  wrap('renderCartFloat', renderDesktopCart);

  wrap('renderNavbar', function () {
    if (hasAdminAccess(user) || hasDriverAccess(user)) return;
    const nav = $('navActions');
    if (nav && !nav.querySelector('.desk-nav')) {
      nav.insertAdjacentHTML('afterbegin',
        `<button class="btn btn-ghost btn-sm desk-only desk-nav" onclick="openClientSubTab('menu')">Carte</button>
         <button class="btn btn-ghost btn-sm desk-only desk-nav" onclick="openClientSubTab('loyalty')">Fidélité</button>`);
    }
  });

  // ---------- Bannière vidéo ----------
  function applyHeroVideo() {
    const card = document.querySelector('.hero-card');
    if (!card || !store) return;
    let v = $('heroVideo');
    const url = store.heroVideoUrl;
    if (!url) { if (v) v.remove(); $('heroVidToggle')?.remove(); return; }
    if (!v) {
      v = document.createElement('video');
      v.id = 'heroVideo'; v.className = 'hero-video';
      v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
      v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      card.insertBefore(v, card.firstChild);
      const tg = document.createElement('button');
      tg.id = 'heroVidToggle'; tg.className = 'pill pill-glass hero-vid-toggle'; tg.textContent = 'Activer le son';
      tg.onclick = () => { v.muted = !v.muted; tg.textContent = v.muted ? 'Activer le son' : 'Couper le son'; };
      card.appendChild(tg);
    }
    if (v.getAttribute('src') !== url) { v.src = url; v.play().catch(() => {}); }
  }
  wrap('renderStoreHero', applyHeroVideo);

  // ---------- Cartes plats : vidéo au survol + animations ----------
  wrap('renderMenu', function () {
    document.querySelectorAll('#menuContainer .food-card').forEach(card => {
      const m = /openProductModal\('([^']+)'\)/.exec(card.getAttribute('onclick') || '');
      if (!m) return;
      const it = menu.find(x => x.id === m[1]);
      const media = card.querySelector('.food-media');
      if (!it || !media) return;
      if (it.mediaAnim && it.mediaAnim !== 'none') media.classList.add('anim-' + it.mediaAnim);
      if (it.videoUrl && /\.gif(\?|$)/i.test(it.videoUrl)) {
        const im = media.querySelector('img'); if (im) im.src = it.videoUrl;
      } else if (it.videoUrl) {
        const v = document.createElement('video');
        v.className = 'card-video'; v.src = it.videoUrl; v.muted = true; v.loop = true; v.preload = 'none';
        v.playsInline = true; v.setAttribute('playsinline', ''); v.poster = it.img || '';
        media.insertBefore(v, media.firstChild);
        media.insertAdjacentHTML('beforeend', '<span class="vid-badge">Vidéo</span>');
        card.addEventListener('mouseenter', () => { media.classList.add('vid-on'); v.play().catch(() => {}); });
        card.addEventListener('mouseleave', () => { media.classList.remove('vid-on'); v.pause(); });
      }
    });
  });

  wrap('openProductModal', function () {
    if (!pmItem) return;
    const img = $('pmImg');
    let pv = $('pmVideo');
    if (!pv) {
      pv = document.createElement('video');
      pv.id = 'pmVideo'; pv.controls = true; pv.loop = true; pv.muted = true; pv.playsInline = true;
      pv.setAttribute('playsinline', '');
      pv.style.cssText = 'width:100%;height:175px;object-fit:cover;border-radius:12px;margin-bottom:12px;display:none;background:#000;';
      img.after(pv);
    }
    img.className = (pmItem.mediaAnim && pmItem.mediaAnim !== 'none') ? 'pm-anim-' + pmItem.mediaAnim : '';
    if (pmItem.videoUrl && /\.gif(\?|$)/i.test(pmItem.videoUrl)) {
      pv.pause(); pv.removeAttribute('src'); pv.style.display = 'none'; img.style.display = 'block'; img.src = pmItem.videoUrl;
    } else if (pmItem.videoUrl) {
      pv.src = pmItem.videoUrl; pv.style.display = 'block'; img.style.display = 'none'; pv.play().catch(() => {});
    } else {
      pv.pause(); pv.removeAttribute('src'); pv.style.display = 'none'; img.style.display = 'block';
    }
  });
  wrap('closeModal', function (id) { if (id === 'itemModal') $('pmVideo')?.pause(); });

  // ---------- Admin : barre rapide (acceptation auto, préparation, tout accepter) ----------
  function pendingPaid() {
    return (window.adminOrders || adminOrders || []).filter(o => o.status === 'AWAITING_ACCEPTANCE' && ['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus));
  }
  function updateQuickBar() {
    if (typeof adminStore === 'undefined' || !adminStore) return;
    const b = $('admAutoBtn');
    if (b) {
      b.textContent = adminStore.autoAcceptOrders ? 'Acceptation : automatique' : 'Acceptation : manuelle';
      b.classList.toggle('on', Boolean(adminStore.autoAcceptOrders));
    }
    const pm = Number(adminStore.prepMinutesBeforeLate || 15);
    document.querySelectorAll('#admPrepPills button').forEach(x => x.classList.toggle('active', Number(x.dataset.m) === pm));
    const n = pendingPaid().length;
    const a = $('admAcceptAllBtn');
    if (a) { a.style.display = n > 0 ? 'inline-flex' : 'none'; a.textContent = `Tout accepter (${n})`; }
  }
  window.adminToggleAutoAccept = async function () {
    try {
      const r = await api('/api/admin/store', { method: 'PUT', body: JSON.stringify({ autoAcceptOrders: !adminStore.autoAcceptOrders }) });
      adminStore = r.store; updateQuickBar();
      const ma = $('asManualAccept'); if (ma) ma.checked = !adminStore.autoAcceptOrders;
      showToast(adminStore.autoAcceptOrders ? 'Acceptation automatique activée.' : 'Acceptation manuelle activée.');
    } catch (e) { showToast(e.message); }
  };
  window.adminSetPrep = async function (min) {
    try {
      const r = await api('/api/admin/store', { method: 'PUT', body: JSON.stringify({ prepMinutesBeforeLate: min }) });
      adminStore = r.store; updateQuickBar(); showToast(`Préparation annoncée : ${min} min.`);
    } catch (e) { showToast(e.message); }
  };
  window.adminAcceptAll = async function () {
    try {
      const r = await api('/api/admin/orders/accept-all', { method: 'POST', body: '{}' });
      showToast(`${r.accepted} commande(s) acceptée(s).`);
      if (typeof acknowledgeNewOrderAlarm === 'function') acknowledgeNewOrderAlarm();
      await loadAdminState();
    } catch (e) { showToast(e.message); }
  };
  wrap('renderAdminStoreBar', updateQuickBar);

  // ---------- Admin : tableau de bord tactique (1 clic par étape) ----------
  window.dashSetStatus = async function (id, status) {
    try {
      await api(`/api/admin/orders/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      showToast(status === 'READY_FOR_PICKUP' ? 'Commande prête !' : (status === 'DELIVERED' ? 'Commande terminée !' : 'Statut mis à jour.'));
      await loadAdminState();
    } catch (e) { showToast(e.message); }
  };
  window.dashQuickDispatch = async function (orderId, driverId) {
    try {
      await api('/api/admin/fleet/assign', { method: 'POST', body: JSON.stringify({ driverId, orderIds: [orderId], startNow: true }) });
      showToast('Livreur envoyé en mission !');
      await loadAdminState();
    } catch (e) { showToast(e.message); }
  };

  function dashCard(o, mode, bestDrv) {
    const items = (o.items || []).map(i => `${i.qty}× ${esc(i.name)}`).join(', ');
    const isPickup = o.fulfillmentType === 'pickup';
    const payTag = o.paymentStatus === 'CASH_ON_DELIVERY' ? ' • Espèces' : '';
    let badge = '';
    let bar = '';
    let actions = '';

    if (mode === 'pend') {
      badge = `<span class="pill pill-amber" style="font-size:11px;">Nouvelle</span>`;
      actions = `<div class="dash-actions">
        <button class="btn btn-brand btn-sm" style="flex:1" onclick="adminAcceptOrder('${o.id}')">✓ Accepter</button>
        <button class="btn btn-danger-soft btn-sm" onclick="adminRejectOrder('${o.id}')" title="Refuser">✕</button>
      </div>`;
    } else if (mode === 'kit') {
      const isReady = o.status === 'READY_FOR_PICKUP';
      badge = isReady
        ? `<span class="pill pill-open" style="font-size:11px;">Prête</span>`
        : (o.dueAt ? `<span class="sla ${o.isLate ? 'late' : ''}" data-due="${esc(o.dueAt)}" data-start="${esc(o.acceptedAt || o.createdAt || '')}"></span>` : '');
      if (!isReady && o.dueAt) bar = `<div class="dash-bar"><i data-bar-due="${esc(o.dueAt)}" data-bar-start="${esc(o.acceptedAt || o.createdAt || '')}" style="width:50%"></i></div>`;
      if (!isReady) {
        actions = `<div class="dash-actions"><button class="btn btn-ink btn-sm" style="flex:1" onclick="dashSetStatus('${o.id}','READY_FOR_PICKUP')">✓ Marquer prête</button></div>`;
      } else if (isPickup) {
        actions = `<div class="dash-actions"><button class="btn btn-brand btn-sm" style="flex:1" onclick="dashSetStatus('${o.id}','DELIVERED')">✓ Remise au client</button></div>`;
      } else if (bestDrv) {
        actions = `<div class="dash-actions"><button class="btn btn-blue btn-sm" style="flex:1" onclick="dashQuickDispatch('${o.id}','${bestDrv.id}')">Envoyer → ${esc(bestDrv.fullName.split(' ')[0])}</button></div>`;
      } else {
        actions = `<div class="dash-actions"><button class="btn btn-soft btn-sm" style="flex:1" onclick="switchAdminTab('fleet')">Choisir un livreur</button></div>`;
      }
    } else if (mode === 'del') {
      badge = `<span class="pill pill-blue" style="font-size:11px;">${esc(o.driver?.name || 'En route')}</span>`;
      actions = `<div class="dash-actions"><button class="btn btn-soft btn-sm" style="flex:1" onclick="dashSetStatus('${o.id}','DELIVERED')">✓ Livrée</button></div>`;
    }

    return `<div class="dash-card ${o.isLate ? 'late' : ''}">
      <div class="row"><span class="ord-num">${esc(o.orderNumber)} • ${esc(o.customerName)}</span>${badge}</div>
      <div class="its">${items}</div>
      ${bar}
      <div class="row" style="margin-top:6px;">
        <span style="color:var(--muted);font-size:11.5px;">${isPickup ? 'À emporter' : 'Livraison'}${payTag}</span>
        <span class="ord-price">${euro(o.total)}</span>
      </div>
      ${actions}
    </div>`;
  }

  function renderAdminDashboard() {
    const box = $('dashLive');
    if (!box || typeof adminOrders === 'undefined') return;
    const ok = o => ['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus);
    const pend = adminOrders.filter(o => o.status === 'AWAITING_ACCEPTANCE' && ok(o));
    const kit = adminOrders.filter(o => ['PREPARING', 'READY_FOR_PICKUP', 'SCHEDULED'].includes(o.status) && ok(o));
    const del = adminOrders.filter(o => o.status === 'OUT_FOR_DELIVERY');
    const drivers = (window.adminFleet || adminFleet)?.drivers || [];
    const bestDrv = drivers.find(d => d.isOnline) || drivers[0] || null;

    const col = (cls, t, list, mode) => `<div class="dash-col ${cls}"><h4><span>${t}</span><span class="col-cnt">${list.length}</span></h4>${list.length ? list.map(o => dashCard(o, mode, bestDrv)).join('') : '<div class="dash-empty">Tout est calme.</div>'}</div>`;
    box.innerHTML = col('col-pend', '1. À accepter', pend, 'pend') + col('col-kit', '2. En cuisine', kit, 'kit') + col('col-del', '3. En livraison', del, 'del');
    const bd = $('admDashBadge'); if (bd) bd.textContent = pend.length + kit.length + del.length;

    const fl = $('dashFleet');
    if (fl) fl.innerHTML = drivers.length ? `<div class="unit-grid">${drivers.map(d => `
      <div class="unit-card ${d.isOnline ? 'online' : ''}">
        <div class="unit-top">
          <strong>${esc(d.fullName)}</strong>
          <span class="pill ${d.isOnline ? 'pill-open' : 'pill-neutral'}" style="font-size:10.5px;padding:2px 8px;">${d.isOnline ? 'En ligne' : 'Hors ligne'}</span>
        </div>
        <div class="unit-meta">${d.distanceToRestoKm != null ? d.distanceToRestoKm.toFixed(1).replace('.', ',') + ' km du resto' : 'GPS inactif'} • <strong>${d.carriedCount}</strong> course(s)</div>
        ${d.route?.totalKm ? `<div class="unit-meta" style="color:var(--blue);font-weight:600;">Tournée : ${d.route.totalKm.toFixed(1).replace('.', ',')} km (~${d.route.totalEtaMin} min)</div>` : ''}
        <div style="display:flex;gap:6px;margin-top:4px;">
          ${d.phone ? `<a class="btn btn-soft btn-sm" style="flex:1" href="tel:${esc(d.phone)}">Appeler</a>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" onclick="switchAdminTab('fleet')">Carte</button>
        </div>
      </div>`).join('')}</div>`
      : '<div class="dash-empty">Aucun livreur configuré.</div>';

    const st = window._wsLastStats || {};
    const since = st.serviceStartedAt ? Math.max(0.25, (Date.now() - new Date(st.serviceStartedAt).getTime()) / 3600000) : 1;
    const pace = (st.serviceTotalWithDelivery || 0) / since;
    const out = (menu || []).filter(m => !m.available).length;
    const late = adminOrders.filter(o => o.status === 'PREPARING' && o.isLate).length;
    const ins = $('dashInsights');
    if (ins) ins.innerHTML = `
      <div class="dash-line"><span>Rythme du service</span><strong>${euro(pace)} / h</strong></div>
      <div class="dash-line"><span>Plats en rupture</span><strong style="color:${out ? 'var(--amber)' : 'inherit'}">${out}</strong></div>
      <div class="dash-line"><span>Commandes en retard</span><strong style="color:${late ? 'var(--danger)' : 'inherit'}">${late}</strong></div>
      <div class="dash-line"><span>Espèces / en ligne</span><strong>${euro(st.serviceCashRevenue || 0)} / ${euro((st.serviceOnlineRevenue || 0) + (st.serviceRibRevenue || 0))}</strong></div>`;
  }
  window.renderAdminDashboard = renderAdminDashboard;
  wrap('renderAdminOrders', () => { renderAdminDashboard(); updateQuickBar(); });
  wrap('renderAdminFleet', renderAdminDashboard);
  wrap('renderAdminStats', st => { window._wsLastStats = st || window._wsLastStats; renderAdminDashboard(); });

  wrap('switchAdminTab', function (name) {
    const d = $('admTab-dashboard');
    if (d) d.style.display = name === 'dashboard' ? 'block' : 'none';
    if (name === 'dashboard') { renderAdminDashboard(); if (typeof refreshAdminFleet === 'function') refreshAdminFleet(false); }
    if (name === 'menu' && window.studioFillDishes) window.studioFillDishes();
  });
  let dashInit = false;
  wrap('loadAdminState', function () {
    renderAdminDashboard(); updateQuickBar();
    if (window.studioFillDishes) window.studioFillDishes();
    if (!dashInit) { dashInit = true; switchAdminTab('dashboard', $('tabBtnDashboard')); }
  });

  setInterval(() => {
    const now = Date.now();
    document.querySelectorAll('.sla[data-due]').forEach(el => {
      const diff = new Date(el.dataset.due).getTime() - now;
      const a = Math.abs(Math.round(diff / 1000));
      const t = `${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
      el.textContent = diff >= 0 ? t : `+${t} retard`;
      el.classList.toggle('late', diff < 0);
    });
    document.querySelectorAll('[data-bar-due]').forEach(bar => {
      const due = new Date(bar.dataset.barDue).getTime();
      const start = bar.dataset.barStart ? new Date(bar.dataset.barStart).getTime() : (due - 15 * 60000);
      const total = Math.max(60000, due - start);
      const pct = Math.max(0, Math.min(100, ((due - now) / total) * 100));
      bar.style.width = (due < now ? 100 : pct) + '%';
    });
  }, 1000);

  // ---------- Modal produit admin : vidéo + animation ----------
  wrap('openEditProductModal', function (id) {
    const m = menu.find(x => x.id === id); if (!m) return;
    if ($('epVideo')) $('epVideo').value = m.videoUrl || '';
    if ($('epAnim')) $('epAnim').value = m.mediaAnim || 'none';
  });
  const origSave = window.saveEditedProduct;
  window.saveEditedProduct = async function () {
    if (editingProductId && $('epVideo')) {
      try {
        await api(`/api/admin/menu/${editingProductId}`, { method: 'PUT', body: JSON.stringify({ videoUrl: $('epVideo').value.trim(), mediaAnim: $('epAnim').value }) });
      } catch (e) { showToast(e.message); }
    }
    return origSave.apply(this, arguments);
  };
  window.editVideoFile = async function (input) {
    const f = input.files?.[0]; if (!f) return;
    if (f.size > 9 * 1024 * 1024) { showToast('Fichier trop lourd (9 Mo max).'); return; }
    showToast('Envoi en cours…');
    try {
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
      const r = await api('/api/admin/upload-media', { method: 'POST', body: JSON.stringify({ dataUrl }) });
      $('epVideo').value = r.url; showToast('Média importé. Enregistrez le produit.');
    } catch (e) { showToast(e.message); }
  };
})();


// ==================== V2.3 : 3 APPS DISTINCTES (WS / WS MANAGER / WS DRIVER) + ANNULATION & REMBOURSEMENT ====================
(function () {
  const $ = id => document.getElementById(id);
  const APP_MODE = document.body.dataset.wsApp || 'client'; // 'client' | 'manager' | 'driver'

  function wrapFn(name, after) {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function (...args) {
      const res = orig.apply(this, args);
      const run = () => { try { after && after.apply(this, args); } catch (e) { console.warn(name, e); } };
      if (res && typeof res.then === 'function') return res.then(v => { run(); return v; });
      run();
      return res;
    };
  }

  function syncAppGate() {
    const isAdminNow = APP_MODE === 'manager' && hasAdminAccess(user);
    const isDriverNow = APP_MODE === 'driver' && Boolean(user && !hasAdminAccess(user) && hasDriverAccess(user));
    document.body.classList.toggle('is-admin-shell', isAdminNow);
    document.body.classList.toggle('is-driver-shell', isDriverNow || APP_MODE === 'driver');
    if (isAdminNow) {
      const sb = document.querySelector('#viewAdmin .admin-sidebar');
      if (sb && !sb.querySelector('.sb-brand-head')) {
        sb.insertAdjacentHTML('afterbegin',
          `<div class="sb-brand-head"><div class="ws-logo">WS</div><div><div class="sb-brand-title">WS Manager</div><div class="sb-brand-sub">Original’s Metz</div></div></div>`);
      }
    }
    const gate = $('appGateScreen');
    if (!gate) return;
    const needManager = APP_MODE === 'manager' && !isAdminNow;
    const needDriver = APP_MODE === 'driver' && !isDriverNow;
    if (!needManager && !needDriver) {
      gate.style.display = 'none';
      return;
    }
    hideAllViews();
    gate.style.display = 'flex';
    const isMgr = APP_MODE === 'manager';
    $('gateAppTag').textContent = isMgr ? 'MANAGER' : 'DRIVER';
    $('gateTitle').textContent = isMgr ? 'WS Manager' : 'WS Driver';
    $('gateSub').textContent = isMgr
      ? 'Espace restaurateur : gérez vos commandes, annulations, menus, marketing, finances et livreurs.'
      : 'Espace livreur : passez en ligne, scannez les tickets QR et suivez votre itinéraire optimisé.';
    $('gateIdent').placeholder = isMgr ? 'Ex : ADMINSHOP' : 'Ex : Livreur';
    $('gateErr').textContent = user
      ? `Connecté en tant que ${user.fullName} — utilisez un compte ${isMgr ? 'Administrateur' : 'Livreur'}.`
      : '';
  }
  window.syncAppGate = syncAppGate;

  window.doGateLogin = async function () {
    $('gateErr').textContent = '';
    const btn = $('gateSubmitBtn');
    btn.disabled = true;
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: $('gateIdent').value.trim(), password: $('gatePass').value, appContext: APP_MODE })
      });
      token = res.token;
      safeStorage.set('ws_auth_token_' + APP_MODE, token);
      user = res.user;
      activeWorkspace = 'auto';
      $('gatePass').value = '';
      await bootstrap();
      syncAppGate();
    } catch (e) {
      $('gateErr').textContent = e.message || 'Identifiants incorrects.';
    } finally {
      btn.disabled = false;
    }
  };

  wrapFn('routeByRoleAndUrl', syncAppGate);
  wrapFn('doLogout', () => {
    if (APP_MODE === 'manager') history.replaceState({}, '', '/manager');
    else if (APP_MODE === 'driver') history.replaceState({}, '', '/driver');
    syncAppGate();
  });

  // Branding dédié par application dans la barre supérieure
  wrapFn('renderNavbar', () => {
    const titleEl = $('navStoreName');
    const tagEl = $('navRoleTag');
    const nav = $('navActions');
    if (APP_MODE === 'manager') {
      if (titleEl) titleEl.textContent = 'WS Manager';
      if (tagEl) tagEl.textContent = 'PRO';
      if (nav) {
        if (hasAdminAccess(user)) {
          if (!nav.querySelector('.ws-app-links')) {
            nav.insertAdjacentHTML('afterbegin',
              `<a href="/" target="_blank" class="btn btn-ghost btn-sm desk-only ws-app-links">WS Commande</a>
               <a href="/driver" target="_blank" class="btn btn-ghost btn-sm desk-only ws-app-links">WS Driver</a>`);
          }
        } else {
          nav.innerHTML = `<button class="btn btn-soft btn-sm" onclick="openInstallModal()">Installer WS Manager</button>`;
        }
      }
    } else if (APP_MODE === 'driver') {
      if (titleEl) titleEl.textContent = 'WS Driver';
      if (tagEl) tagEl.textContent = 'GPS';
      if (nav && !(user && !hasAdminAccess(user) && hasDriverAccess(user))) {
        nav.innerHTML = `<button class="btn btn-soft btn-sm" onclick="openInstallModal()">Installer WS Driver</button>`;
      }
    }
  });

  // Appliquer image de bannière personnalisée si configurée
  wrapFn('renderStoreHero', () => {
    const img = document.querySelector('.hero-card > img');
    if (img && store?.heroBannerUrl) img.src = store.heroBannerUrl;
  });

  // ---------- Demande d'annulation & remboursement (Client : 1 seule demande max) ----------
  window.openCancelRequestModal = function () {
    if (!trackedOrder) return;
    $('cancelReqReason').value = '';
    $('cancelReqErr').textContent = '';
    $('cancelReqModal').classList.add('open');
  };

  window.submitCancelRequest = async function () {
    if (!trackedOrder) return;
    const reason = $('cancelReqReason').value.trim();
    if (reason.length < 3) { $('cancelReqErr').textContent = 'Indiquez un court motif.'; return; }
    const btn = $('cancelReqSubmitBtn');
    btn.disabled = true;
    try {
      const r = await api(`/api/orders/${trackedOrder.id}/request-cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      trackedOrder = r.order;
      closeModal('cancelReqModal');
      renderTrackedOrder();
      showToast('Demande d’annulation envoyée au restaurant.');
    } catch (e) {
      $('cancelReqErr').textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  };

  wrapFn('renderTrackedOrder', () => {
    const box = $('trCancelBox');
    const o = trackedOrder;
    if (!box || !o) return;
    if (o.cancelStatus === 'PENDING') {
      box.innerHTML = `<div class="cancel-box pending"><strong>Demande d’annulation en attente</strong><div>Motif : ${esc(o.cancelReason)} — En attente de validation du restaurant.</div></div>`;
    } else if (o.cancelStatus === 'APPROVED') {
      const refTxt = o.refundStatus === 'REFUNDED' ? 'Remboursement déclenché.' : (o.refundStatus === 'MANUAL_REQUIRED' ? 'Remboursement en cours de traitement par le restaurant.' : 'Commande annulée.');
      box.innerHTML = `<div class="cancel-box approved"><strong>Annulation autorisée</strong><div>${esc(o.cancelAdminNote || refTxt)}</div></div>`;
    } else if (o.cancelStatus === 'REJECTED') {
      box.innerHTML = `<div class="cancel-box rejected"><strong>Demande d’annulation refusée</strong><div>${esc(o.cancelAdminNote || 'Votre commande est déjà en cours de préparation.')}</div></div>`;
    } else if (o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && !o.cancelRequested) {
      box.innerHTML = `<button type="button" class="btn btn-danger-soft btn-sm" style="width:100%;" onclick="openCancelRequestModal()">Demander l’annulation (1 demande max)</button>`;
    } else {
      box.innerHTML = '';
    }
  });

  // ---------- Décision Admin sur les demandes d'annulation (WS Manager) ----------
  window.adminDecideCancel = async function (orderId, decision) {
    const label = decision === 'approve'
      ? 'Autoriser l’annulation et rembourser le client si payé en ligne ?'
      : 'Refuser la demande d’annulation et maintenir la commande ?';
    if (!confirm(label)) return;
    try {
      const r = await api(`/api/admin/orders/${orderId}/cancel-decision`, {
        method: 'POST',
        body: JSON.stringify({ decision })
      });
      showToast(decision === 'approve'
        ? (r.refund?.message || 'Commande annulée.')
        : 'Demande d’annulation refusée.');
      await loadAdminState();
    } catch (e) { showToast(e.message); }
  };

  function renderCancelAlerts() {
    const box = $('dashCancelAlerts');
    if (!box || typeof adminOrders === 'undefined') return;
    const reqs = adminOrders.filter(o => o.cancelRequested && o.cancelStatus === 'PENDING');
    if (!reqs.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = 'block';
    box.innerHTML = reqs.map(o => `
      <div class="cancel-alert-card">
        <div>
          <strong style="color:var(--danger);">Demande d’annulation — ${esc(o.orderNumber)} (${esc(o.customerName)} • ${euro(o.total)})</strong>
          <div style="font-size:12.5px;color:var(--ink-soft);margin-top:3px;">Motif client : <em>« ${esc(o.cancelReason)} »</em> • ${o.paymentStatus === 'PAID' ? 'Payée en ligne (remboursement auto)' : 'Espèces'}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-danger btn-sm" onclick="adminDecideCancel('${o.id}','approve')">✓ Autoriser &amp; Rembourser</button>
          <button type="button" class="btn btn-soft btn-sm" onclick="adminDecideCancel('${o.id}','reject')">✕ Refuser</button>
        </div>
      </div>`).join('');
  }
  wrapFn('renderAdminDashboard', renderCancelAlerts);
  wrapFn('renderAdminOrders', renderCancelAlerts);
})();


// ==================== V3.2 : ADAPTATION INTERACTIVE UBER EATS FR (TOPBAR + OFFRES + CARROUSEL POPULAIRES) ====================
(function () {
  const $ = id => document.getElementById(id);
  function wrapUE(name, after) {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function (...args) {
      const r = orig.apply(this, args);
      const go = () => { try { after && after.apply(this, args); } catch {} };
      if (r && typeof r.then === 'function') return r.then(v => { go(); return v; });
      go();
      return r;
    };
  }

  function ensureUberTopControls() {
    if ((document.body.dataset.wsApp || 'client') !== 'client' || hasAdminAccess(user) || hasDriverAccess(user)) {
      $('ueTopControls')?.remove();
      $('ueCartPill')?.remove();
      return;
    }
    const inner = document.querySelector('.topbar-inner');
    const nav = $('navActions');
    if (!inner || !nav) return;

    let ctrl = $('ueTopControls');
    if (!ctrl) {
      ctrl = document.createElement('div');
      ctrl.id = 'ueTopControls';
      ctrl.className = 'ue-top-controls';
      ctrl.innerHTML = `
        <div class="ue-mode-pill">
          <button type="button" id="ueDelivBtn" class="active" onclick="setFulfillmentType('delivery')">Livraison</button>
          <button type="button" id="uePickupBtn" onclick="setFulfillmentType('pickup')">À emporter</button>
        </div>
        <button type="button" id="ueAddrPill" class="ue-addr-pill" onclick="openAuthModal()" title="Adresse de livraison">
          <svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span id="ueAddrText">Metz • Maintenant</span>
        </button>
        <div class="ue-top-search">
          <svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="ueTopSearchInput" type="text" placeholder="Rechercher dans WS Original’s…" oninput="syncUberSearch(this.value)" />
        </div>`;
      inner.insertBefore(ctrl, nav);
    }

    const isPick = fulfillmentType === 'pickup';
    $('ueDelivBtn')?.classList.toggle('active', !isPick);
    $('uePickupBtn')?.classList.toggle('active', isPick);
    if ($('uePickupBtn')) $('uePickupBtn').style.display = store?.clickAndCollectEnabled === false ? 'none' : 'inline-block';
    const addrTxt = $('ueAddrText');
    if (addrTxt) {
      addrTxt.textContent = isPick
        ? 'Retrait • 55 Av. de Thionville'
        : (user?.address ? user.address.split(',')[0] + ' • Maintenant' : 'Metz • Maintenant');
    }

    // Pill Panier noir Uber Eats dans la topbar
    if (!nav.querySelector('.ue-cart-pill')) {
      const cnt = cart.reduce((s, i) => s + i.qty, 0);
      nav.insertAdjacentHTML('beforeend',
        `<button type="button" id="ueCartPill" class="btn btn-sm ue-cart-pill" onclick="openCheckoutModal()">Panier • <span id="ueCartCnt">${cnt}</span></button>`);
    } else {
      const c = $('ueCartCnt');
      if (c) c.textContent = cart.reduce((s, i) => s + i.qty, 0);
    }
  }

  window.syncUberSearch = function (val) {
    const main = $('searchInput');
    if (main) main.value = val;
    renderMenu();
  };

  function renderUberFeedSections() {
    if (hasAdminAccess(user) || hasDriverAccess(user)) return;
    const mc = $('menuContainer');
    if (!mc || !Array.isArray(menu) || !menu.length) return;
    const q = ($('searchInput')?.value || '').trim();
    const showExtras = !q && activeCat === 'Tout';

    // 1. Bandeau 3 cartes promo façon Uber Eats Feed
    let promoRow = $('uePromosRow');
    if (!promoRow) {
      promoRow = document.createElement('div');
      promoRow.id = 'uePromosRow';
      promoRow.className = 'ue-promos-row';
      mc.parentNode.insertBefore(promoRow, mc);
    }
    if (showExtras) {
      promoRow.style.display = '';
      promoRow.innerHTML = `
        <div class="ue-promo-card green" onclick="navigator.clipboard?.writeText('BIENVENUE10');showToast('Code BIENVENUE10 copié !')">
          <div>
            <div class="ue-promo-title">−10 % sur votre commande</div>
            <div class="ue-promo-sub">Avec le code promo BIENVENUE10</div>
          </div>
          <span class="ue-promo-cta">Copier le code →</span>
        </div>
        <div class="ue-promo-card dark" onclick="setFulfillmentType('pickup');showToast('Mode À emporter (0 €) activé.')">
          <div>
            <div class="ue-promo-title">Click &amp; Collect à 0 €</div>
            <div class="ue-promo-sub">Prêt en ~15 min au 55 Av. de Thionville</div>
          </div>
          <span class="ue-promo-cta">Commander à emporter →</span>
        </div>
        <div class="ue-promo-card cream" onclick="openClientSubTab('loyalty')">
          <div>
            <div class="ue-promo-title">Gagnez 10 pts par euro</div>
            <div class="ue-promo-sub">Cumulez des points et débloquez des burgers offerts</div>
          </div>
          <span class="ue-promo-cta">Voir mes points →</span>
        </div>`;
    } else {
      promoRow.style.display = 'none';
    }

    // 2. Carrousel horizontal "Les plus commandés" (cartes photo 16:10 style Uber Eats Feed)
    let popSec = $('uePopSection');
    if (!popSec) {
      popSec = document.createElement('section');
      popSec.id = 'uePopSection';
      popSec.className = 'ue-pop-section';
      mc.parentNode.insertBefore(popSec, mc);
    }
    const pops = menu.filter(m => m.popular && m.available).slice(0, 10);
    if (showExtras && pops.length) {
      popSec.style.display = 'block';
      popSec.innerHTML = `
        <div class="ue-pop-head">
          <h2>Les plus commandés</h2>
          <span style="font-size:12.5px;color:var(--muted);font-weight:600;">Favoris à Metz</span>
        </div>
        <div class="ue-pop-rail">
          ${pops.map(m => `
            <div class="ue-feed-card" onclick="openProductModal('${m.id}')">
              <div class="ue-feed-img">
                <img src="${m.img}" alt="${esc(m.name)}" loading="lazy" />
                <span class="ue-feed-badge">Populaire</span>
                <div class="ue-feed-add">+</div>
              </div>
              <div class="ue-feed-title">${esc(m.name)}</div>
              <div class="ue-feed-meta">
                <strong>${euro(m.price)}</strong>
                <span>${esc(m.category)}</span>
              </div>
            </div>`).join('')}
        </div>`;
    } else {
      popSec.style.display = 'none';
    }
  }

  wrapUE('renderNavbar', ensureUberTopControls);
  wrapUE('setFulfillmentType', ensureUberTopControls);
  wrapUE('renderCartFloat', ensureUberTopControls);
  wrapUE('renderMenu', renderUberFeedSections);
})();


// ==================== V3.3 : CARTE DE FIDÉLITÉ APPLE WALLET AVEC CODE-BARRES CODE-128 SCANNABLE ====================
(function () {
  const $ = id => document.getElementById(id);

  // Table officielle Code-128B (scannable par n'importe quelle douchette caisse 1D ou caméra)
  const C128 = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];

  function buildCode128Svg(text) {
    const clean = String(text || 'WS0000').replace(/[^\x20-\x7E]/g, '').slice(0, 24) || 'WS0000';
    const codes = [104]; // Start Code B
    let checksum = 104;
    for (let i = 0; i < clean.length; i++) {
      const v = clean.charCodeAt(i) - 32;
      codes.push(v);
      checksum += v * (i + 1);
    }
    codes.push(checksum % 103);
    codes.push(106); // Stop

    const pattern = codes.map(c => C128[c]).join('');
    let x = 12;
    let rects = '';
    for (let i = 0; i < pattern.length; i++) {
      const w = Number(pattern[i]) * 2;
      if (i % 2 === 0) rects += `<rect x="${x}" y="6" width="${w}" height="64" fill="#000"/>`;
      x += w;
    }
    const totalW = x + 12;
    return `<svg viewBox="0 0 ${totalW} 76" width="100%" height="68" preserveAspectRatio="none" role="img" aria-label="Code-barres fidélité ${esc(clean)}">${rects}</svg>`;
  }

  function getClientCardCode(u) {
    if (!u) return '';
    const digits = String(u.phone || '').replace(/\D/g, '');
    if (digits.length >= 6) return 'WS-' + digits;
    return 'WS-' + String(u.id || 'CLIENT').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
  }

  function getLoyaltyTier(pts) {
    if (pts >= 1000) return { name: 'VIP PLATINE', color: '#34D399' };
    if (pts >= 500) return { name: 'GOLD', color: '#FBBF24' };
    if (pts >= 200) return { name: 'SILVER', color: '#CBD5E1' };
    return { name: 'MEMBRE WS', color: '#06C167' };
  }

  function renderLoyaltyBarcodeCard() {
    const view = $('viewLoyalty');
    if (!view) return;
    let slot = $('wsLoyaltyCardSlot');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'wsLoyaltyCardSlot';
      const hero = view.querySelector('.loyalty-hero');
      if (hero) hero.after(slot);
      else view.prepend(slot);
    }

    if (!user) {
      slot.innerHTML = `
        <div class="ws-pass-card guest">
          <div class="ws-pass-top">
            <span class="ws-pass-logo">WS PASS</span>
            <span class="ws-pass-tier">FIDÉLITÉ</span>
          </div>
          <div style="margin:14px 0;font-size:14px;opacity:0.9;">Créez votre compte pour obtenir votre <strong>carte fidélité personnelle avec code-barres</strong> à scanner au comptoir ou en livraison.</div>
          <button type="button" class="btn btn-brand btn-sm" onclick="openAuthModal('register')">Activer ma carte fidélité</button>
        </div>`;
      return;
    }

    const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
    const code = getClientCardCode(user);
    const tier = getLoyaltyTier(pts);
    const svg = buildCode128Svg(code);

    slot.innerHTML = `
      <div class="ws-pass-card">
        <div class="ws-pass-top">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="ws-pass-logo">WS</span>
            <div>
              <div style="font-weight:800;font-size:15px;letter-spacing:-0.02em;">Carte Fidélité Original’s</div>
              <div style="font-size:11.5px;opacity:0.7;">${esc(user.fullName)}</div>
            </div>
          </div>
          <span class="ws-pass-tier" style="color:${tier.color};border-color:${tier.color};">${tier.name}</span>
        </div>

        <div class="ws-pass-mid">
          <div>
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.65;">Solde actuel</div>
            <div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:#34D399;">${pts} <span style="font-size:13px;color:#fff;font-weight:600;">pts</span></div>
          </div>
          <button type="button" class="btn btn-soft btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.2);" onclick="openFullBarcodePass()">Plein écran caisse</button>
        </div>

        <div class="ws-pass-barcode" onclick="openFullBarcodePass()" title="Toucher pour agrandir le code-barres">
          ${svg}
          <div class="ws-pass-code">${esc(code)}</div>
        </div>
      </div>`;
  }

  window.openFullBarcodePass = function () {
    if (!user) return;
    const code = getClientCardCode(user);
    const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
    let ov = $('barcodeFullModal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'barcodeFullModal';
      ov.className = 'overlay';
      ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('open'); };
      document.body.appendChild(ov);
    }
    ov.innerHTML = `
      <div class="modal" style="max-width:440px;text-align:center;background:#fff;color:#000;">
        <div class="modal-head"><h3 style="color:#000;">Ma Carte Fidélité WS</h3><button class="close-x" onclick="document.getElementById('barcodeFullModal').classList.remove('open')">&times;</button></div>
        <div style="font-size:13px;color:#555;margin-bottom:14px;">Présentez ce code-barres au comptoir Original’s Metz</div>
        <div style="background:#fff;padding:18px 14px;border:2px solid #000;border-radius:16px;">
          ${buildCode128Svg(code)}
          <div style="font-family:monospace;font-size:18px;font-weight:800;letter-spacing:3px;margin-top:8px;color:#000;">${esc(code)}</div>
        </div>
        <div style="margin-top:14px;font-weight:800;font-size:16px;color:#05944F;">${esc(user.fullName)} • ${pts} points</div>
      </div>`;
    ov.classList.add('open');
  };

  // Brancher sur renderLoyaltyView + permettre le scan du code-barres WS-xxxx dans la recherche Clients de WS Manager
  const origRenderLoy = window.renderLoyaltyView;
  if (typeof origRenderLoy === 'function') {
    window.renderLoyaltyView = function () {
      const r = origRenderLoy.apply(this, arguments);
      renderLoyaltyBarcodeCard();
      return r;
    };
  }
  const origUsersRender = window.renderAdminUsers;
  if (typeof origUsersRender === 'function') {
    window.renderAdminUsers = function () {
      const inp = $('admUsersSearch');
      if (inp && /^WS-/i.test(inp.value.trim())) {
        inp.value = inp.value.trim().replace(/^WS-/i, '');
      }
      return origUsersRender.apply(this, arguments);
    };
  }
})();


// ==================== V3.4 : CARTE FIDÉLITÉ CODE-BARRES VISIBLE DIRECTEMENT SUR L'ACCUEIL + EXPÉRIENCE MOBILE NATIVE ====================
(function () {
  const $ = id => document.getElementById(id);

  function renderHomeLoyaltyBanner() {
    if (hasAdminAccess(user) || hasDriverAccess(user)) return;
    const mc = $('menuContainer');
    if (!mc) return;

    let wrap = $('wsHomeLoyaltyWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'wsHomeLoyaltyWrap';
      const promos = $('uePromosRow');
      if (promos && promos.parentNode === mc.parentNode) {
        mc.parentNode.insertBefore(wrap, promos);
      } else {
        mc.parentNode.insertBefore(wrap, mc);
      }
    }

    const q = ($('searchInput')?.value || '').trim();
    if (q || activeCat !== 'Tout') {
      wrap.style.display = 'none';
      return;
    }
    wrap.style.display = 'block';

    if (!user) {
      wrap.innerHTML = `
        <div class="ws-home-pass" onclick="openClientSubTab('loyalty')">
          <div class="ws-home-pass-left">
            <span class="ws-home-pass-chip">CARTE FIDÉLITÉ WS</span>
            <div class="ws-home-pass-title">Votre carte avec code-barres</div>
            <div class="ws-home-pass-sub">10 pts par euro • Burgers &amp; livraisons offerts</div>
          </div>
          <button type="button" class="btn btn-brand btn-sm" onclick="event.stopPropagation();openAuthModal('register')">Activer</button>
        </div>`;
      return;
    }

    const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
    const digits = String(user.phone || '').replace(/\D/g, '');
    const code = digits.length >= 6 ? 'WS-' + digits : 'WS-' + String(user.id || 'CLIENT').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);

    wrap.innerHTML = `
      <div class="ws-home-pass logged" onclick="openFullBarcodePass()">
        <div class="ws-home-pass-left">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="ws-home-pass-chip">MA CARTE FIDÉLITÉ</span>
            <span class="ws-home-pass-pts">${pts} pts</span>
          </div>
          <div class="ws-home-pass-title">${esc(user.fullName)}</div>
          <div class="ws-home-pass-sub">${esc(code)} • Toucher pour afficher le code-barres</div>
        </div>
        <div class="ws-home-pass-actions">
          <button type="button" class="ws-mini-bc-btn" onclick="event.stopPropagation();openFullBarcodePass()" aria-label="Afficher le code-barres">
            <span class="ws-mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
            <span>Code-barres</span>
          </button>
        </div>
      </div>`;
  }

  const origRenderMenu = window.renderMenu;
  if (typeof origRenderMenu === 'function') {
    window.renderMenu = function () {
      const r = origRenderMenu.apply(this, arguments);
      try { renderHomeLoyaltyBanner(); } catch {}
      return r;
    };
  }
  const origBootstrap = window.bootstrap;
  if (typeof origBootstrap === 'function') {
    window.bootstrap = async function () {
      const r = await origBootstrap.apply(this, arguments);
      try { renderHomeLoyaltyBanner(); } catch {}
      return r;
    };
  }
})();


// ==================== V3.5 : LOGOS SUR MESURE PAR APP + BARRE DE NAVIGATION NATIVE MOBILE POUR WS MANAGER ====================
(function () {
  const $ = id => document.getElementById(id);
  const APP_MODE = document.body?.dataset?.wsApp || 'client';
  const LOGO_MAP = {
    client: '/images/logo-ws-192.png',
    manager: '/images/logo-manager-192.png',
    driver: '/images/logo-driver-192.png'
  };
  const APP_LOGO = LOGO_MAP[APP_MODE] || LOGO_MAP.client;

  function applyCustomAppLogos() {
    // Remplace les blocs texte .ws-logo par le vrai logo PNG arrondi de l'app active
    document.querySelectorAll('.topbar .ws-logo, .side-drawer .ws-logo, .app-gate .ws-logo, .sb-brand-head .ws-logo').forEach(el => {
      if (el.dataset.logoApplied === APP_LOGO) return;
      el.dataset.logoApplied = APP_LOGO;
      el.innerHTML = `<img src="${APP_LOGO}" alt="WS" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />`;
      el.style.padding = '0';
      el.style.width = el.closest('.app-gate') ? '48px' : '36px';
      el.style.height = el.closest('.app-gate') ? '48px' : '36px';
      el.style.overflow = 'hidden';
      el.style.background = 'transparent';
    });
    const instImg = document.querySelector('#installAppModal img');
    if (instImg) instImg.src = APP_LOGO;
  }

  // Barre de navigation fixe en bas sur Mobile pour WS Manager (5 onglets ultra-clairs)
  function ensureManagerMobileNav() {
    const isAdm = APP_MODE === 'manager' && hasAdminAccess(user);
    let nav = $('mgrBottomNav');
    if (!isAdm) {
      if (nav) nav.style.display = 'none';
      return;
    }
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'mgrBottomNav';
      nav.className = 'mgr-bottom-nav';
      nav.setAttribute('aria-label', 'Navigation WS Manager');
      nav.innerHTML = `
        <button id="mbn-dashboard" class="mbn-btn active" onclick="mgrMobileGo('dashboard')">
          <svg class="ico" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg>
          <span>QG</span>
        </button>
        <button id="mbn-orders" class="mbn-btn" onclick="mgrMobileGo('orders')">
          <svg class="ico" viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
          <span>Commandes</span>
          <span id="mbnOrdDot" class="mbn-dot" style="display:none;">0</span>
        </button>
        <button id="mbn-fleet" class="mbn-btn" onclick="mgrMobileGo('fleet')">
          <svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="10" r="3"/><path d="M12 21.7C17.3 17 20 13 20 10a8 8 0 1 0-16 0c0 3 2.7 7 8 11.7z"/></svg>
          <span>Livreurs</span>
        </button>
        <button id="mbn-inventory" class="mbn-btn" onclick="mgrMobileGo('inventory')">
          <svg class="ico" viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
          <span>Stocks</span>
        </button>
        <button id="mbn-more" class="mbn-btn" onclick="openMgrMoreSheet()">
          <svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/><circle cx="5" cy="12" r="1.5"/></svg>
          <span>Plus</span>
        </button>`;
      document.body.appendChild(nav);
    }
    nav.style.display = '';

    // Compteur badge Commandes
    const activeCnt = (typeof adminOrders !== 'undefined' ? adminOrders : []).filter(o => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length;
    const dot = $('mbnOrdDot');
    if (dot) { dot.textContent = activeCnt; dot.style.display = activeCnt > 0 ? 'inline-block' : 'none'; }
  }

  window.mgrMobileGo = function (tab) {
    $('mgrMoreSheet')?.classList.remove('open');
    switchAdminTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.openMgrMoreSheet = function () {
    let ov = $('mgrMoreSheet');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'mgrMoreSheet';
      ov.className = 'overlay';
      ov.onclick = (e) => { if (e.target === ov) ov.classList.remove('open'); };
      ov.innerHTML = `
        <div class="modal" style="max-width:480px;">
          <div class="modal-head"><h3>WS Manager — Menu</h3><button class="close-x" onclick="document.getElementById('mgrMoreSheet').classList.remove('open')">&times;</button></div>
          <div class="mgr-more-grid">
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('analytics')"><strong>Finances &amp; Ticket Z</strong><span>CA, marge, TVA &amp; caisse</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('menu')"><strong>Menu &amp; Studio IA</strong><span>Plats, vidéos &amp; bannière</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('promos')"><strong>Marketing &amp; Promos</strong><span>Codes promo &amp; offres</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('users')"><strong>Clients &amp; Équipe</strong><span>Comptes, fidélité &amp; accès</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('polls')"><strong>Avis &amp; Sondages</strong><span>Retours privés clients</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('settings')"><strong>Restaurant &amp; Banque</strong><span>SumUp, RIB, zones &amp; imprimante</span></button>
            <button type="button" class="mgr-more-tile" onclick="mgrMobileGo('security')"><strong>Sécurité</strong><span>Anti-cheat &amp; IP</span></button>
            <button type="button" class="mgr-more-tile" onclick="document.getElementById('mgrMoreSheet').classList.remove('open');openTicketZ('service')"><strong>Imprimer Ticket Z</strong><span>Bilan immédiat du service</span></button>
          </div>
          <div style="display:flex;gap:8px;margin-top:14px;">
            <button type="button" class="btn btn-soft btn-sm" style="flex:1;" onclick="document.getElementById('mgrMoreSheet').classList.remove('open');adminStartNewService()">Nouveau service</button>
            <button type="button" class="btn btn-danger-soft btn-sm" onclick="document.getElementById('mgrMoreSheet').classList.remove('open');doLogout()">Déconnexion</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
    }
    ov.classList.add('open');
  };

  function syncMgrMobileActive(tabName) {
    document.body.dataset.mgrTab = tabName || 'dashboard';
    const primary = ['dashboard', 'orders', 'fleet', 'inventory'];
    document.querySelectorAll('#mgrBottomNav .mbn-btn').forEach(b => b.classList.remove('active'));
    const target = primary.includes(tabName) ? $('mbn-' + tabName) : $('mbn-more');
    if (target) target.classList.add('active');
  }

  const origSwitch2 = window.switchAdminTab;
  if (typeof origSwitch2 === 'function') {
    window.switchAdminTab = function (name) {
      const r = origSwitch2.apply(this, arguments);
      syncMgrMobileActive(name);
      return r;
    };
  }
  const origSyncGate = window.syncAppGate;
  if (typeof origSyncGate === 'function') {
    window.syncAppGate = function () {
      const r = origSyncGate.apply(this, arguments);
      applyCustomAppLogos();
      ensureManagerMobileNav();
      return r;
    };
  }
  const origRenderOrd2 = window.renderAdminOrders;
  if (typeof origRenderOrd2 === 'function') {
    window.renderAdminOrders = function () {
      const r = origRenderOrd2.apply(this, arguments);
      ensureManagerMobileNav();
      return r;
    };
  }
  document.addEventListener('DOMContentLoaded', applyCustomAppLogos);
  applyCustomAppLogos();
})();
