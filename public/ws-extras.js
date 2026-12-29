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
