/* WS Manager — Module Gestion : Achats, Stocks & DLC, Coût réel des plats, Pertes anormales, Commandes auto, Ventes vs Dépenses */
(function () {
  const $ = id => document.getElementById(id);
  let invData = null;
  let invPeriod = '30';
  let invSubTab = 'overview';
  let selectedRecipeDishId = '';
  let recipeDraft = []; // [{ itemId, qty }]

  const UNITS = ['kg', 'g', 'L', 'cl', 'pièce', 'boîte', 'carton'];
  const fQty = (v) => Number(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 3 });

  // Brancher l'onglet 'inventory' dans switchAdminTab sans casser app.js
  const origSwitch = window.switchAdminTab;
  if (typeof origSwitch === 'function') {
    window.switchAdminTab = function (name, btn) {
      origSwitch.apply(this, arguments);
      const pane = $('admTab-inventory');
      if (pane) pane.style.display = name === 'inventory' ? 'block' : 'none';
      if (name === 'inventory') loadInventoryOverview();
    };
  }
  const origLoad = window.loadAdminState;
  if (typeof origLoad === 'function') {
    window.loadAdminState = async function () {
      const r = await origLoad.apply(this, arguments);
      loadInventoryOverview(true);
      return r;
    };
  }

  window.setInvPeriod = function (p) {
    invPeriod = String(p || '30');
    document.querySelectorAll('#invPeriodPills .period-pill').forEach(b => b.classList.toggle('active', b.dataset.p === invPeriod));
    loadInventoryOverview();
  };

  window.switchInvSubTab = function (st) {
    invSubTab = st;
    document.querySelectorAll('#invSubTabs .inv-subtab').forEach(b => b.classList.toggle('active', b.dataset.st === st));
    ['overview', 'purchases', 'stocks', 'recipes', 'losses'].forEach(k => {
      const el = $('invPane-' + k);
      if (el) el.style.display = k === st ? 'block' : 'none';
    });
    renderAllInvPanes();
  };

  async function loadInventoryOverview(silent = false) {
    try {
      invData = await api(`/api/admin/inventory/overview?period=${encodeURIComponent(invPeriod)}`);
      const alertCnt = (invData.alerts || []).length;
      const bd = $('admInvBadge');
      if (bd) {
        bd.textContent = alertCnt;
        bd.style.background = alertCnt > 0 ? 'var(--danger-soft)' : '';
        bd.style.color = alertCnt > 0 ? 'var(--danger)' : '';
      }
      renderAllInvPanes();
    } catch (e) {
      if (!silent) showToast(e.message || 'Erreur chargement stocks');
    }
  }
  window.loadInventoryOverview = loadInventoryOverview;

  function renderAllInvPanes() {
    if (!invData) return;
    renderOverviewPane();
    renderPurchasesPane();
    renderStocksPane();
    renderRecipesPane();
    renderLossesPane();
  }

  // ==================== 1. SYNTHÈSE, VENTES VS DÉPENSES, ALERTES & LISTE À RECOMMANDER ====================
  function renderOverviewPane() {
    const el = $('invPane-overview');
    if (!el) return;
    const sv = invData.salesVsExpenses || {};
    const sum = invData.summary || {};
    const alerts = invData.alerts || [];
    const reorder = invData.reorderList || [];
    const losing = invData.losingDishes || [];
    const maxBar = Math.max(sv.salesProductsNet || 0, sv.purchasesTotal || 0, 1);

    el.innerHTML = `
      <div class="fin-hero-grid">
        <div class="fin-metric primary">
          <div class="fin-m-lbl">Ventes nettes (${esc(invData.periodLabel)})</div>
          <div class="fin-big-num">${euro(sv.salesProductsNet)}</div>
          <div class="fin-m-sub">TTC avec livraison : ${euro(sv.salesTotalTTC)} • ${sv.ordersCount} cmd</div>
        </div>
        <div class="fin-metric">
          <div class="fin-m-lbl">Dépenses achats</div>
          <div class="fin-big-num" style="color:var(--amber);">${euro(sv.purchasesTotal)}</div>
          <div class="fin-m-sub">${sv.expenseRatioPct}% des ventes • Valeur stock : ${euro(sum.totalStockValue)}</div>
        </div>
        <div class="fin-metric ${sv.realBalance >= 0 ? 'green' : ''}">
          <div class="fin-m-lbl">Solde Ventes − Achats</div>
          <div class="fin-big-num" style="color:${sv.realBalance >= 0 ? 'var(--brand-dark)' : 'var(--danger)'};">${sv.realBalance >= 0 ? '+' : ''}${euro(sv.realBalance)}</div>
          <div class="fin-m-sub">Pertes enregistrées : ${euro(sv.lossesTotal)} (${sv.wasteRatioPct}% des achats)</div>
        </div>
        <div class="fin-metric">
          <div class="fin-m-lbl">Alertes actives</div>
          <div class="fin-big-num" style="color:${alerts.length ? 'var(--danger)' : 'var(--brand-dark)'};">${alerts.length}</div>
          <div class="fin-m-sub">${sum.losingDishesCount} plat(s) à revoir • ${sum.expiringCount} DLC • ${sum.abnormalLossCount} perte(s)</div>
        </div>
      </div>

      <div class="fin-split-grid">
        <div class="panel">
          <h3><span>Comparatif Ventes vs Dépenses</span><span class="pill pill-neutral" style="font-size:11px;">${esc(invData.periodLabel)}</span></h3>
          <div class="meter-row">
            <div class="meter-head"><span>Ventes produits</span><strong>${euro(sv.salesProductsNet)}</strong></div>
            <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, Math.round((sv.salesProductsNet / maxBar) * 100))}%;background:var(--brand);"></div></div>
          </div>
          <div class="meter-row">
            <div class="meter-head"><span>Achats fournisseurs</span><strong style="color:var(--amber);">${euro(sv.purchasesTotal)}</strong></div>
            <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, Math.round((sv.purchasesTotal / maxBar) * 100))}%;background:#f59e0b;"></div></div>
          </div>
          <div class="meter-row">
            <div class="meter-head"><span>Pertes &amp; écarts</span><strong style="color:var(--danger);">${euro(sv.lossesTotal)}</strong></div>
            <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, Math.round((sv.lossesTotal / maxBar) * 100))}%;background:var(--danger);"></div></div>
          </div>
        </div>

        <div class="panel">
          <h3><span>Alertes intelligentes</span><span class="pill ${alerts.length ? 'pill-closed' : 'pill-open'}" style="font-size:11px;">${alerts.length ? alerts.length + ' à traiter' : 'Tout est sain'}</span></h3>
          ${alerts.length
            ? alerts.slice(0, 8).map(a => `
                <div class="inv-alert ${a.level}">
                  <strong>${esc(a.title)}</strong>
                  <div>${esc(a.detail)}</div>
                </div>`).join('')
            : '<div class="dash-empty">Aucune perte anormale, aucune DLC dépassée et aucun plat déficitaire. Enregistrez vos achats et recettes pour activer les alertes automatiques.</div>'}
        </div>
      </div>

      ${losing.length ? `
        <div class="panel" style="margin-bottom:16px;border-color:rgba(220,38,38,0.35);">
          <h3><span style="color:var(--danger);">Plats qui font perdre de l’argent ou à marge critique</span><button type="button" class="btn btn-soft btn-sm" onclick="switchInvSubTab('recipes')">Voir toutes les recettes</button></h3>
          <table class="fin-table">
            <thead><tr><th>Plat</th><th class="r">Prix vente</th><th class="r">Coût réel</th><th class="r">Marge</th><th class="r">Food Cost</th><th class="r">Prix conseillé</th></tr></thead>
            <tbody>
              ${losing.map(d => `
                <tr>
                  <td><strong>${esc(d.name)}</strong> <span class="pill ${d.status === 'loss' ? 'pill-closed' : 'pill-amber'}" style="font-size:10px;padding:2px 7px;">${d.status === 'loss' ? 'PERTE' : 'MARGE BASSE'}</span></td>
                  <td class="r">${euro(d.sellPrice)}</td>
                  <td class="r" style="font-weight:700;">${euro(d.realCost)}</td>
                  <td class="r" style="color:${d.grossMargin <= 0 ? 'var(--danger)' : 'var(--amber)'};font-weight:700;">${euro(d.grossMargin)}</td>
                  <td class="r">${d.foodCostPct}%</td>
                  <td class="r"><strong style="color:var(--brand-dark);">${euro(d.recommendedPrice)}</strong></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : ''}

      <div class="panel">
        <h3>
          <span>Quantités à recommander automatiquement</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="pill pill-neutral" style="font-size:11.5px;">Budget estimé : <strong>${euro(sum.reorderBudget)}</strong></span>
            ${reorder.length ? '<button type="button" class="btn btn-ink btn-sm" onclick="copyReorderList()">Copier la liste</button>' : ''}
          </div>
        </h3>
        ${reorder.length
          ? `<table class="fin-table">
              <thead><tr><th>Ingrédient</th><th>Fournisseur</th><th>Raison</th><th class="r">Stock actuel</th><th class="r">À commander</th><th class="r">Budget est.</th></tr></thead>
              <tbody>
                ${reorder.map(r => `
                  <tr>
                    <td><strong>${esc(r.name)}</strong></td>
                    <td style="color:var(--muted);">${esc(r.supplier)}</td>
                    <td><span class="pill ${r.urgency === 'urgent' ? 'pill-closed' : 'pill-amber'}" style="font-size:10.5px;">${esc(r.reason)}</span></td>
                    <td class="r">${fQty(r.currentStock)} ${esc(r.unit)}</td>
                    <td class="r"><strong style="color:var(--brand-dark);">+${fQty(r.suggestedQty)} ${esc(r.unit)}</strong></td>
                    <td class="r">${euro(r.estCost)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>`
          : '<div class="dash-empty">Tous vos stocks sont au-dessus de leurs seuils minimums.</div>'}
      </div>
    `;
  }

  window.copyReorderList = async function () {
    const list = invData?.reorderList || [];
    if (!list.length) return;
    const txt = 'COMMANDE FOURNISSEUR WS\n' + list.map(r => `- ${r.name} : ${fQty(r.suggestedQty)} ${r.unit} (${r.supplier}) ~ ${euro(r.estCost)}`).join('\n');
    try { await navigator.clipboard.writeText(txt); showToast('Liste de commande copiée.'); } catch { showToast('Copie impossible sur ce navigateur.'); }
  };

  // ==================== 2. ENREGISTREMENT DES ACHATS FOURNISSEURS ====================
  function renderPurchasesPane() {
    const el = $('invPane-purchases');
    if (!el) return;
    const items = invData.items || [];
    const purchases = invData.purchases || [];

    el.innerHTML = `
      <div class="fin-split-grid">
        <div class="panel">
          <h3>Enregistrer un achat fournisseur</h3>
          <label style="margin-top:0;">Ingrédient existant (ou laissez sur « Nouveau »)</label>
          <select id="purItemSel" onchange="toggleNewPurItem()">
            <option value="">+ Créer un nouvel ingrédient…</option>
            ${items.map(i => `<option value="${i.id}">${esc(i.name)} (stock : ${fQty(i.stockQty)} ${esc(i.unit)})</option>`).join('')}
          </select>
          <div id="purNewItemFields" style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:4px;">
            <div><label>Nom du nouvel ingrédient</label><input id="purNewName" type="text" placeholder="Ex : Steak haché, Pain brioché, Cheddar…" /></div>
            <div><label>Unité</label><select id="purUnit">${UNITS.map(u => `<option value="${u}">${u}</option>`).join('')}</select></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><label>Quantité achetée</label><input id="purQty" type="number" step="0.01" min="0.01" placeholder="Ex : 10" /></div>
            <div><label>Prix total payé (€)</label><input id="purTotal" type="number" step="0.01" min="0" placeholder="Ex : 65.00" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><label>Fournisseur</label><input id="purSupplier" type="text" placeholder="Ex : Metro, Promocash…" /></div>
            <div><label>Date limite (DLC / DDM)</label><input id="purExpiry" type="date" style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:11px;background:var(--surface);color:var(--ink);" /></div>
          </div>
          <label>Note / N° facture (optionnel)</label>
          <input id="purNotes" type="text" placeholder="Ex : Facture #4821" />
          <button type="button" class="btn btn-brand" style="width:100%;margin-top:14px;padding:12px;" onclick="submitInvPurchase()">Enregistrer l’achat &amp; ajouter au stock</button>
        </div>

        <div class="panel">
          <h3><span>Historique des achats</span><span style="font-size:12px;color:var(--muted);">${purchases.length} ligne(s)</span></h3>
          ${purchases.length
            ? `<div style="max-height:430px;overflow-y:auto;">${purchases.map(p => `
                <div class="dash-line" style="align-items:center;">
                  <div>
                    <strong>${esc(p.itemName)}</strong> • <span style="color:var(--brand-dark);font-weight:700;">+${fQty(p.qty)} ${esc(p.unit)}</span>
                    <div style="font-size:11.5px;color:var(--muted);">${esc(p.supplier)} • ${euro(p.unitCost)}/${esc(p.unit)}${p.expiryDate ? ` • DLC ${esc(p.expiryDate)}` : ''} • ${new Date(p.createdAt).toLocaleDateString('fr-FR')}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <strong>${euro(p.totalCost)}</strong>
                    <button type="button" class="btn btn-ghost btn-sm" style="padding:4px 7px;" onclick="deleteInvPurchase('${p.id}')" title="Supprimer">✕</button>
                  </div>
                </div>`).join('')}</div>`
            : '<div class="dash-empty">Aucun achat enregistré sur cette période.</div>'}
        </div>
      </div>
    `;
  }

  window.toggleNewPurItem = function () {
    const sel = $('purItemSel')?.value;
    const box = $('purNewItemFields');
    if (box) box.style.display = sel ? 'none' : 'grid';
  };

  window.submitInvPurchase = async function () {
    try {
      const itemId = $('purItemSel').value;
      const body = {
        itemId: itemId || undefined,
        itemName: $('purNewName')?.value.trim(),
        unit: $('purUnit')?.value || 'kg',
        qty: Number($('purQty').value),
        totalCost: Number($('purTotal').value),
        supplier: $('purSupplier').value.trim(),
        expiryDate: $('purExpiry').value || null,
        notes: $('purNotes').value.trim(),
        period: invPeriod
      };
      const r = await api('/api/admin/inventory/purchases', { method: 'POST', body: JSON.stringify(body) });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Achat enregistré et stock mis à jour (coût moyen recalculé).');
    } catch (e) { showToast(e.message); }
  };

  window.deleteInvPurchase = async function (id) {
    if (!confirm('Supprimer cet achat de l’historique ?')) return;
    try {
      const r = await api(`/api/admin/inventory/purchases/${id}?period=${encodeURIComponent(invPeriod)}`, { method: 'DELETE' });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Achat supprimé.');
    } catch (e) { showToast(e.message); }
  };

  // ==================== 3. SUIVI DES STOCKS, DLC & CONTRÔLE D'INVENTAIRE ====================
  function expiryBadge(it) {
    if (it.expiryStatus === 'expired') return `<span class="pill pill-closed" style="font-size:10.5px;">Périmé (${esc(it.nextExpiry)})</span>`;
    if (it.expiryStatus === 'critical') return `<span class="pill pill-amber" style="font-size:10.5px;">DLC ${it.daysToExpiry} j (${esc(it.nextExpiry)})</span>`;
    if (it.expiryStatus === 'soon') return `<span class="pill pill-amber" style="font-size:10.5px;">DLC ${it.daysToExpiry} j</span>`;
    if (it.nextExpiry) return `<span class="pill pill-neutral" style="font-size:10.5px;">DLC ${esc(it.nextExpiry)}</span>`;
    return '<span style="color:var(--muted);font-size:11.5px;">—</span>';
  }

  function renderStocksPane() {
    const el = $('invPane-stocks');
    if (!el) return;
    const items = invData.items || [];

    el.innerHTML = `
      <div class="panel" style="margin-bottom:16px;">
        <h3>
          <span>Stocks &amp; dates limites (DLC)</span>
          <span style="font-size:12px;color:var(--muted);">Cliquez sur « Contrôler » pour détecter un écart / perte anormale</span>
        </h3>
        ${items.length
          ? `<div style="overflow-x:auto;"><table class="fin-table">
              <thead><tr><th>Ingrédient</th><th class="r">Stock actuel</th><th class="r">Seuil min / Cible</th><th class="r">Coût moy.</th><th>Date limite (DLC)</th><th class="r">Actions</th></tr></thead>
              <tbody>
                ${items.map(it => `
                  <tr>
                    <td>
                      <strong>${esc(it.name)}</strong>
                      ${it.abnormalLoss ? '<span class="pill pill-closed" style="font-size:10px;margin-left:5px;">Perte anormale</span>' : ''}
                      <div style="font-size:11px;color:var(--muted);">${esc(it.supplier || it.category)}</div>
                    </td>
                    <td class="r"><strong style="color:${it.stockStatus === 'out' ? 'var(--danger)' : (it.stockStatus === 'low' ? 'var(--amber)' : 'var(--brand-dark)')};">${fQty(it.stockQty)} ${esc(it.unit)}</strong></td>
                    <td class="r" style="color:var(--muted);">${fQty(it.minStock)} / ${fQty(it.targetStock)}</td>
                    <td class="r">${euro(it.unitCost)}/${esc(it.unit)}</td>
                    <td>${expiryBadge(it)}</td>
                    <td class="r" style="white-space:nowrap;">
                      <button type="button" class="btn btn-soft btn-sm" onclick="promptAuditStock('${it.id}','${esc(it.name)}',${it.stockQty},'${esc(it.unit)}')">Contrôler</button>
                      <button type="button" class="btn btn-ghost btn-sm" onclick="deleteInvItem('${it.id}')" title="Supprimer">✕</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table></div>`
          : '<div class="dash-empty">Aucun ingrédient en stock. Ajoutez-en ci-dessous ou enregistrez votre premier achat.</div>'}
      </div>

      <div class="panel">
        <h3>Ajouter un article au stock</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
          <div><label style="margin-top:0;">Nom</label><input id="niName" type="text" placeholder="Ex : Cheddar tranches" /></div>
          <div><label style="margin-top:0;">Unité</label><select id="niUnit">${UNITS.map(u => `<option value="${u}">${u}</option>`).join('')}</select></div>
          <div><label style="margin-top:0;">Stock initial</label><input id="niQty" type="number" step="0.01" value="0" /></div>
          <div><label style="margin-top:0;">Seuil d’alerte</label><input id="niMin" type="number" step="0.1" value="3" /></div>
          <div><label style="margin-top:0;">Stock cible</label><input id="niTarget" type="number" step="0.1" value="12" /></div>
          <div><label style="margin-top:0;">Coût unitaire (€)</label><input id="niCost" type="number" step="0.01" value="0" /></div>
          <div><label style="margin-top:0;">Date limite (DLC)</label><input id="niExp" type="date" style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:11px;background:var(--surface);color:var(--ink);" /></div>
          <div><label style="margin-top:0;">Fournisseur</label><input id="niSup" type="text" placeholder="Metro…" /></div>
        </div>
        <button type="button" class="btn btn-ink btn-sm" style="margin-top:12px;" onclick="submitNewInvItem()">Ajouter cet ingrédient</button>
      </div>
    `;
  }

  window.submitNewInvItem = async function () {
    try {
      const r = await api('/api/admin/inventory/items', {
        method: 'POST',
        body: JSON.stringify({
          name: $('niName').value.trim(),
          unit: $('niUnit').value,
          stockQty: Number($('niQty').value),
          minStock: Number($('niMin').value),
          targetStock: Number($('niTarget').value),
          unitCost: Number($('niCost').value),
          nextExpiry: $('niExp').value || null,
          supplier: $('niSup').value.trim(),
          period: invPeriod
        })
      });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Ingrédient ajouté au stock.');
    } catch (e) { showToast(e.message); }
  };

  window.promptAuditStock = async function (id, name, theoQty, unit) {
    const val = prompt(`Contrôle d’inventaire — ${name}\n\nStock théorique : ${fQty(theoQty)} ${unit}\nQuel est le stock RÉEL compté en cuisine (${unit}) ?`, String(theoQty));
    if (val === null) return;
    const actualQty = Number(String(val).replace(',', '.'));
    if (!Number.isFinite(actualQty) || actualQty < 0) return showToast('Quantité invalide.');
    try {
      const r = await api('/api/admin/inventory/audit', { method: 'POST', body: JSON.stringify({ itemId: id, actualQty, period: invPeriod }) });
      invData = r.overview;
      renderAllInvPanes();
      if (r.result?.lossLogged) {
        showToast(`Écart détecté : -${fQty(r.result.lossLogged.gap)} ${unit} (${euro(r.result.lossLogged.lossValue)}) enregistré en perte anormale.`);
      } else {
        showToast('Inventaire mis à jour — aucun écart négatif.');
      }
    } catch (e) { showToast(e.message); }
  };

  window.deleteInvItem = async function (id) {
    if (!confirm('Supprimer cet ingrédient du stock ?')) return;
    try {
      const r = await api(`/api/admin/inventory/items/${id}?period=${encodeURIComponent(invPeriod)}`, { method: 'DELETE' });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Ingrédient supprimé.');
    } catch (e) { showToast(e.message); }
  };

  // ==================== 4. COÛT RÉEL & MARGE PAR PLAT (RECETTES) ====================
  function renderRecipesPane() {
    const el = $('invPane-recipes');
    if (!el) return;
    const dishes = invData.dishProfitability || [];
    const items = invData.items || [];
    if (!selectedRecipeDishId && dishes.length) {
      selectedRecipeDishId = dishes[0].menuItemId;
      recipeDraft = (dishes[0].recipe || []).map(r => ({ itemId: r.itemId, qty: r.qty }));
    }
    const curDish = dishes.find(d => d.menuItemId === selectedRecipeDishId) || dishes[0];

    const draftCost = recipeDraft.reduce((s, r) => {
      const it = items.find(x => x.id === r.itemId);
      return s + (it ? it.unitCost * (Number(r.qty) || 0) : 0);
    }, 0);
    const curPrice = curDish ? curDish.sellPrice : 0;
    const draftMargin = curPrice - draftCost;
    const draftFc = curPrice > 0 ? Math.round((draftCost / curPrice) * 100) : 0;

    el.innerHTML = `
      <div class="fin-split-grid">
        <div class="panel">
          <h3>Fiche recette &amp; coût réel d’un plat</h3>
          <label style="margin-top:0;">Choisir un burger, pizza ou plat</label>
          <select id="recDishSel" onchange="selectRecipeDish(this.value)">
            ${dishes.map(d => `<option value="${d.menuItemId}" ${d.menuItemId === selectedRecipeDishId ? 'selected' : ''}>${esc(d.name)} (${euro(d.sellPrice)})${d.hasRecipe ? ` — coût ${euro(d.realCost)}` : ''}</option>`).join('')}
          </select>

          <div style="margin-top:12px;">
            ${recipeDraft.map((row, idx) => `
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
                <select style="flex:1.5;" onchange="updateRecipeRow(${idx}, 'itemId', this.value)">
                  <option value="">— Ingrédient —</option>
                  ${items.map(i => `<option value="${i.id}" ${i.id === row.itemId ? 'selected' : ''}>${esc(i.name)} (${euro(i.unitCost)}/${esc(i.unit)})</option>`).join('')}
                </select>
                <input type="number" step="0.005" min="0" style="width:95px;" value="${row.qty}" placeholder="Qté" oninput="updateRecipeRow(${idx}, 'qty', this.value)" />
                <button type="button" class="btn btn-ghost btn-sm" onclick="removeRecipeRow(${idx})">✕</button>
              </div>`).join('')}
          </div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" onclick="addRecipeRow()">+ Ajouter un ingrédient</button>
            <button type="button" class="btn btn-brand btn-sm" onclick="saveCurrentRecipe()">Enregistrer la recette</button>
          </div>

          <div class="calc-results-grid" style="margin-top:14px;">
            <div class="calc-box">
              <div class="calc-lbl">Coût réel</div>
              <div class="calc-big-val">${euro(draftCost)}</div>
            </div>
            <div class="calc-box ${draftMargin <= 0 ? '' : 'highlight'}">
              <div class="calc-lbl">Marge brute</div>
              <div class="calc-big-val" style="color:${draftMargin <= 0 ? 'var(--danger)' : 'var(--brand-dark)'};">${euro(draftMargin)}</div>
              <div style="font-size:11px;color:var(--muted);">Food Cost : ${draftFc}%</div>
            </div>
          </div>
        </div>

        <div class="panel">
          <h3><span>Rentabilité de tous les plats</span><span style="font-size:12px;color:var(--muted);">Triés par alerte</span></h3>
          <div style="max-height:440px;overflow-y:auto;">
            <table class="fin-table">
              <thead><tr><th>Plat</th><th class="r">Prix</th><th class="r">Coût</th><th class="r">Marge</th><th>Statut</th></tr></thead>
              <tbody>
                ${[...dishes].sort((a, b) => {
                  const ord = { loss: 0, danger: 1, warning: 2, healthy: 3, no_recipe: 4 };
                  return (ord[a.status] ?? 5) - (ord[b.status] ?? 5);
                }).map(d => `
                  <tr style="cursor:pointer;" onclick="selectRecipeDish('${d.menuItemId}')">
                    <td><strong>${esc(d.name)}</strong></td>
                    <td class="r">${euro(d.sellPrice)}</td>
                    <td class="r">${d.hasRecipe ? euro(d.realCost) : '—'}</td>
                    <td class="r" style="font-weight:700;color:${d.status === 'loss' ? 'var(--danger)' : (d.status === 'danger' ? 'var(--amber)' : 'var(--brand-dark)')};">${d.hasRecipe ? euro(d.grossMargin) : '—'}</td>
                    <td>${d.status === 'loss' ? '<span class="pill pill-closed" style="font-size:10px;">Perte !</span>'
                      : (d.status === 'danger' ? '<span class="pill pill-amber" style="font-size:10px;">Marge faible</span>'
                        : (d.status === 'healthy' || d.status === 'warning' ? `<span class="pill pill-open" style="font-size:10px;">${d.marginPct}%</span>`
                          : '<span style="font-size:11px;color:var(--muted);">À renseigner</span>'))}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  window.selectRecipeDish = function (dishId) {
    selectedRecipeDishId = dishId;
    const d = (invData?.dishProfitability || []).find(x => x.menuItemId === dishId);
    recipeDraft = (d?.recipe || []).map(r => ({ itemId: r.itemId, qty: r.qty }));
    renderRecipesPane();
  };
  window.addRecipeRow = function () {
    const firstId = invData?.items?.[0]?.id || '';
    recipeDraft.push({ itemId: firstId, qty: 1 });
    renderRecipesPane();
  };
  window.updateRecipeRow = function (idx, k, val) {
    if (!recipeDraft[idx]) return;
    recipeDraft[idx][k] = k === 'qty' ? Number(val) : val;
    if (k === 'itemId') renderRecipesPane();
  };
  window.removeRecipeRow = function (idx) {
    recipeDraft.splice(idx, 1);
    renderRecipesPane();
  };
  window.saveCurrentRecipe = async function () {
    if (!selectedRecipeDishId) return;
    try {
      const r = await api(`/api/admin/inventory/recipes/${selectedRecipeDishId}`, {
        method: 'PUT',
        body: JSON.stringify({ ingredients: recipeDraft, period: invPeriod })
      });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Recette enregistrée — coût réel et marge recalculés.');
    } catch (e) { showToast(e.message); }
  };

  // ==================== 5. PERTES & DÉTECTION D'ANOMALIES ====================
  function renderLossesPane() {
    const el = $('invPane-losses');
    if (!el) return;
    const items = invData.items || [];
    const losses = invData.losses || [];

    el.innerHTML = `
      <div class="fin-split-grid">
        <div class="panel">
          <h3>Déclarer une perte</h3>
          <label style="margin-top:0;">Ingrédient concerné</label>
          <select id="losItemSel">
            ${items.map(i => `<option value="${i.id}">${esc(i.name)} (stock : ${fQty(i.stockQty)} ${esc(i.unit)})</option>`).join('')}
          </select>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><label>Quantité perdue</label><input id="losQty" type="number" step="0.01" min="0.01" placeholder="Ex : 1.5" /></div>
            <div><label>Cause</label>
              <select id="losReason">
                <option value="Périmé / DLC dépassée">Périmé / DLC dépassée</option>
                <option value="Erreur cuisine / Brûlé">Erreur cuisine / Brûlé</option>
                <option value="Casse / Chute">Casse / Chute</option>
                <option value="Écart / Perte inexpliquée">Écart / Perte inexpliquée</option>
              </select>
            </div>
          </div>
          <label>Détail (optionnel)</label>
          <input id="losNotes" type="text" placeholder="Ex : Lot ouvert vendredi…" />
          <button type="button" class="btn btn-danger" style="width:100%;margin-top:14px;padding:11px;" onclick="submitInvLoss()">Enregistrer cette perte</button>
        </div>

        <div class="panel">
          <h3><span>Journal des pertes &amp; anomalies</span><span style="font-size:12px;color:var(--danger);font-weight:700;">Total : ${euro(invData.salesVsExpenses?.lossesTotal || 0)}</span></h3>
          ${losses.length
            ? `<div style="max-height:420px;overflow-y:auto;">${losses.map(l => `
                <div class="dash-line">
                  <div>
                    <strong>${esc(l.itemName)}</strong> • −${fQty(l.qty)} ${esc(l.unit)}
                    ${l.kind === 'inventory_gap' ? '<span class="pill pill-closed" style="font-size:10px;margin-left:5px;">Écart anormal</span>' : ''}
                    <div style="font-size:11.5px;color:var(--muted);">${esc(l.reason)}${l.notes ? ' — ' + esc(l.notes) : ''} • ${new Date(l.createdAt).toLocaleDateString('fr-FR')}</div>
                  </div>
                  <strong style="color:var(--danger);">−${euro(l.lossValue)}</strong>
                </div>`).join('')}</div>`
            : '<div class="dash-empty">Aucune perte enregistrée sur cette période.</div>'}
        </div>
      </div>
    `;
  }

  window.submitInvLoss = async function () {
    try {
      const r = await api('/api/admin/inventory/losses', {
        method: 'POST',
        body: JSON.stringify({
          itemId: $('losItemSel')?.value,
          qty: Number($('losQty').value),
          reason: $('losReason').value,
          notes: $('losNotes').value.trim(),
          period: invPeriod
        })
      });
      invData = r.overview;
      renderAllInvPanes();
      showToast('Perte enregistrée et déduite du stock.');
    } catch (e) { showToast(e.message); }
  };
})();
