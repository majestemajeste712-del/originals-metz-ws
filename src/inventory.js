const { v4: uuidv4 } = require('uuid');
const db = require('./db');

const clip = (s, max = 160) => String(s || '').trim().slice(0, max);
const num = (v, min = 0, max = 1e7) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
};
const round2 = (v) => Number((Number(v) || 0).toFixed(2));
const round3 = (v) => Number((Number(v) || 0).toFixed(3));

const ALLOWED_UNITS = ['kg', 'g', 'L', 'cl', 'pièce', 'boîte', 'carton'];

function daysBetweenToday(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr.length === 10 ? dateStr + 'T23:59:59' : dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.floor((d.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

function classifyExpiry(days) {
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days <= 2) return 'critical';
  if (days <= 5) return 'soon';
  return 'ok';
}

async function upsertInventoryItem(data) {
  const conn = db.getDb();
  const name = clip(data.name, 90);
  if (!name) throw new Error('Le nom de l’ingrédient ou produit est requis.');
  const unit = ALLOWED_UNITS.includes(data.unit) ? data.unit : 'kg';
  const category = clip(data.category || 'Ingrédients', 60);
  const supplier = clip(data.supplier || '', 80);
  const stockQty = round3(num(data.stockQty ?? data.stock_qty ?? 0, 0));
  const minStock = round3(num(data.minStock ?? data.min_stock ?? 2, 0));
  const targetStock = round3(Math.max(minStock, num(data.targetStock ?? data.target_stock ?? (minStock * 3 || 10), 0)));
  const unitCost = round3(num(data.unitCost ?? data.unit_cost ?? 0, 0));
  const nextExpiry = data.nextExpiry ? clip(data.nextExpiry, 20) : null;
  const now = new Date().toISOString();

  if (data.id) {
    const cur = await conn.get('SELECT * FROM inventory_items WHERE id = ?', [data.id]);
    if (!cur) throw new Error('Article de stock introuvable.');
    await conn.run(`
      UPDATE inventory_items
      SET name = ?, category = ?, unit = ?, stock_qty = ?, min_stock = ?, target_stock = ?,
          unit_cost = ?, supplier = ?, next_expiry = ?, updated_at = ?
      WHERE id = ?
    `, [name, category, unit, stockQty, minStock, targetStock, unitCost, supplier, nextExpiry, now, data.id]);
    return conn.get('SELECT * FROM inventory_items WHERE id = ?', [data.id]);
  }

  const id = 'inv-' + uuidv4().slice(0, 8);
  await conn.run(`
    INSERT INTO inventory_items (id, name, category, unit, stock_qty, min_stock, target_stock, unit_cost, supplier, next_expiry, updated_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, name, category, unit, stockQty, minStock, targetStock, unitCost, supplier, nextExpiry, now, now]);
  return conn.get('SELECT * FROM inventory_items WHERE id = ?', [id]);
}

async function deleteInventoryItem(id) {
  const conn = db.getDb();
  await conn.run('DELETE FROM menu_recipes WHERE item_id = ?', [id]);
  const res = await conn.run('DELETE FROM inventory_items WHERE id = ?', [id]);
  return res.changes > 0;
}

async function recordPurchase(data) {
  const conn = db.getDb();
  const qty = round3(num(data.qty, 0.001));
  const totalCost = round2(num(data.totalCost, 0));
  if (qty <= 0) throw new Error('Indiquez une quantité achetée supérieure à 0.');
  const supplier = clip(data.supplier || 'Fournisseur', 80);
  const expiryDate = data.expiryDate ? clip(data.expiryDate, 20) : null;
  const notes = clip(data.notes || '', 200);
  const unitCost = round3(totalCost / qty);
  const now = new Date().toISOString();

  let item = data.itemId ? await conn.get('SELECT * FROM inventory_items WHERE id = ?', [data.itemId]) : null;
  if (!item) {
    const newName = clip(data.itemName, 90);
    if (!newName) throw new Error('Sélectionnez un ingrédient ou saisissez un nom.');
    const existingByName = await conn.get('SELECT * FROM inventory_items WHERE LOWER(name) = LOWER(?)', [newName]);
    if (existingByName) {
      item = existingByName;
    } else {
      item = await upsertInventoryItem({
        name: newName,
        category: data.category || 'Ingrédients',
        unit: data.unit || 'kg',
        stockQty: 0,
        minStock: Math.max(1, round3(qty * 0.25)),
        targetStock: Math.max(2, round3(qty)),
        unitCost,
        supplier,
        nextExpiry: expiryDate
      });
    }
  }

  const prevQty = Math.max(0, Number(item.stock_qty || 0));
  const prevCost = Math.max(0, Number(item.unit_cost || 0));
  const newQty = round3(prevQty + qty);
  // Coût unitaire moyen pondéré (CUMP)
  const newUnitCost = newQty > 0
    ? round3(((prevQty * prevCost) + totalCost) / newQty)
    : unitCost;

  // Garde la date limite la plus proche si encore pertinente
  let nextExp = item.next_expiry || null;
  if (expiryDate) {
    if (!nextExp || prevQty <= 0.001 || expiryDate < nextExp) {
      nextExp = expiryDate;
    }
  }

  const purchaseId = 'pur-' + uuidv4().slice(0, 8);
  await conn.run(`
    INSERT INTO inventory_purchases (id, item_id, item_name, supplier, qty, unit, total_cost, unit_cost, expiry_date, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [purchaseId, item.id, item.name, supplier, qty, item.unit, totalCost, unitCost, expiryDate, notes, now]);

  await conn.run(`
    UPDATE inventory_items
    SET stock_qty = ?, unit_cost = ?, supplier = ?, next_expiry = ?, updated_at = ?
    WHERE id = ?
  `, [newQty, newUnitCost, supplier || item.supplier, nextExp, now, item.id]);

  return { purchaseId, itemId: item.id, newQty, newUnitCost };
}

async function deletePurchase(id) {
  const res = await db.getDb().run('DELETE FROM inventory_purchases WHERE id = ?', [id]);
  return res.changes > 0;
}

async function recordLoss(data) {
  const conn = db.getDb();
  const item = await conn.get('SELECT * FROM inventory_items WHERE id = ?', [data.itemId]);
  if (!item) throw new Error('Ingrédient introuvable.');
  const qty = round3(num(data.qty, 0.001));
  if (qty <= 0) throw new Error('Indiquez une quantité perdue supérieure à 0.');
  const reason = clip(data.reason || 'Périmé / Jeté', 80);
  const kind = data.kind === 'inventory_gap' ? 'inventory_gap' : 'declared';
  const notes = clip(data.notes || '', 200);
  const unitCost = Number(item.unit_cost || 0);
  const lossValue = round2(qty * unitCost);
  const now = new Date().toISOString();
  const id = 'los-' + uuidv4().slice(0, 8);

  await conn.run(`
    INSERT INTO inventory_losses (id, item_id, item_name, qty, unit, unit_cost, loss_value, reason, kind, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, item.id, item.name, qty, item.unit, unitCost, lossValue, reason, kind, notes, now]);

  const nextQty = round3(Math.max(0, Number(item.stock_qty || 0) - qty));
  await conn.run('UPDATE inventory_items SET stock_qty = ?, updated_at = ? WHERE id = ?', [nextQty, now, item.id]);
  return { id, lossValue, nextQty };
}

async function auditInventoryStock(itemId, actualQtyRaw, notes = '') {
  const conn = db.getDb();
  const item = await conn.get('SELECT * FROM inventory_items WHERE id = ?', [itemId]);
  if (!item) throw new Error('Ingrédient introuvable.');
  const actualQty = round3(num(actualQtyRaw, 0));
  const theoreticalQty = round3(Number(item.stock_qty || 0));
  const gap = round3(theoreticalQty - actualQty);
  const now = new Date().toISOString();

  let lossLogged = null;
  if (gap > 0.001) {
    const lossValue = round2(gap * Number(item.unit_cost || 0));
    const id = 'los-' + uuidv4().slice(0, 8);
    await conn.run(`
      INSERT INTO inventory_losses (id, item_id, item_name, qty, unit, unit_cost, loss_value, reason, kind, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'inventory_gap', ?, ?)
    `, [
      id, item.id, item.name, gap, item.unit, Number(item.unit_cost || 0), lossValue,
      'Écart d’inventaire (perte non déclarée)',
      clip(notes || `Théorique : ${theoreticalQty} ${item.unit} → Compté : ${actualQty} ${item.unit}`, 200),
      now
    ]);
    lossLogged = { id, gap, lossValue };
  }

  await conn.run('UPDATE inventory_items SET stock_qty = ?, updated_at = ? WHERE id = ?', [actualQty, now, item.id]);
  return { itemId, theoreticalQty, actualQty, gap, lossLogged };
}

async function setMenuItemRecipe(menuItemId, ingredients = []) {
  const conn = db.getDb();
  const cleanList = (Array.isArray(ingredients) ? ingredients : [])
    .map(r => ({ itemId: String(r.itemId || '').trim(), qty: round3(num(r.qty, 0)) }))
    .filter(r => r.itemId && r.qty > 0);

  await conn.run('DELETE FROM menu_recipes WHERE menu_item_id = ?', [menuItemId]);
  for (const r of cleanList) {
    await conn.run(
      'INSERT INTO menu_recipes (id, menu_item_id, item_id, qty_per_dish) VALUES (?, ?, ?, ?)',
      ['rec-' + uuidv4().slice(0, 8), menuItemId, r.itemId, r.qty]
    );
  }
  return true;
}

// Déduction automatique des stocks lorsqu'une commande passe en cuisine
async function deductStockForOrder(order) {
  if (!order || !Array.isArray(order.items) || !order.items.length) return;
  try {
    const conn = db.getDb();
    const recipes = await conn.all('SELECT menu_item_id, item_id, qty_per_dish FROM menu_recipes');
    if (!recipes.length) return;
    const byDish = new Map();
    for (const r of recipes) {
      if (!byDish.has(r.menu_item_id)) byDish.set(r.menu_item_id, []);
      byDish.get(r.menu_item_id).push(r);
    }
    const deductions = new Map();
    for (const line of order.items) {
      const recs = byDish.get(line.id);
      if (!recs) continue;
      const qty = Math.max(1, Number(line.qty || 1));
      for (const r of recs) {
        deductions.set(r.item_id, (deductions.get(r.item_id) || 0) + Number(r.qty_per_dish || 0) * qty);
      }
    }
    const now = new Date().toISOString();
    for (const [itemId, used] of deductions.entries()) {
      const row = await conn.get('SELECT stock_qty FROM inventory_items WHERE id = ?', [itemId]);
      if (!row) continue;
      const next = round3(Math.max(0, Number(row.stock_qty || 0) - used));
      await conn.run('UPDATE inventory_items SET stock_qty = ?, updated_at = ? WHERE id = ?', [next, now, itemId]);
    }
  } catch (err) {
    console.error('[INVENTORY DEDUCT]', err.message);
  }
}

async function getInventoryOverview(period = '30') {
  const conn = db.getDb();
  const [rawItems, rawPurchases, rawLosses, rawRecipes, menu, analytics, recentOrders7d] = await Promise.all([
    conn.all('SELECT * FROM inventory_items ORDER BY name ASC'),
    conn.all('SELECT * FROM inventory_purchases ORDER BY created_at DESC LIMIT 200'),
    conn.all('SELECT * FROM inventory_losses ORDER BY created_at DESC LIMIT 200'),
    conn.all('SELECT * FROM menu_recipes'),
    db.getMenuWithRatings(false),
    db.getAdvancedAnalytics(period),
    db.getOrdersForExport(7)
  ]);

  // Borne temporelle alignée avec la période choisie
  let cutoffMs = 0;
  if (period === 'service' && analytics.serviceStartedAt) {
    cutoffMs = new Date(analytics.serviceStartedAt).getTime();
  } else {
    const d = parseInt(period, 10);
    if (d > 0) cutoffMs = Date.now() - d * 24 * 60 * 60 * 1000;
  }

  const periodPurchases = rawPurchases.filter(p => !cutoffMs || new Date(p.created_at).getTime() >= cutoffMs);
  const periodLosses = rawLosses.filter(l => !cutoffMs || new Date(l.created_at).getTime() >= cutoffMs);

  // Consommation estimée sur 7 jours (commandes valides x recettes)
  const recipesByMenu = new Map();
  for (const r of rawRecipes) {
    if (!recipesByMenu.has(r.menu_item_id)) recipesByMenu.set(r.menu_item_id, []);
    recipesByMenu.get(r.menu_item_id).push({ itemId: r.item_id, qty: Number(r.qty_per_dish || 0) });
  }
  const usage7d = new Map();
  for (const o of recentOrders7d) {
    if (o.status === 'CANCELLED') continue;
    for (const line of (o.items || [])) {
      const recs = recipesByMenu.get(line.id);
      if (!recs) continue;
      for (const r of recs) {
        usage7d.set(r.itemId, (usage7d.get(r.itemId) || 0) + r.qty * Number(line.qty || 1));
      }
    }
  }

  // Pertes et achats agrégés par ingrédient (sur 30 jours pour détecter les pertes anormales)
  const cut30 = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const bought30ByItem = new Map();
  for (const p of rawPurchases) {
    if (new Date(p.created_at).getTime() >= cut30) {
      bought30ByItem.set(p.item_id, (bought30ByItem.get(p.item_id) || 0) + Number(p.qty || 0));
    }
  }
  const loss30ByItem = new Map();
  const gap30ByItem = new Map();
  for (const l of rawLosses) {
    if (new Date(l.created_at).getTime() >= cut30) {
      const prev = loss30ByItem.get(l.item_id) || { qty: 0, value: 0 };
      prev.qty += Number(l.qty || 0);
      prev.value += Number(l.loss_value || 0);
      loss30ByItem.set(l.item_id, prev);
      if (l.kind === 'inventory_gap') {
        gap30ByItem.set(l.item_id, (gap30ByItem.get(l.item_id) || 0) + Number(l.qty || 0));
      }
    }
  }

  const itemMap = new Map();
  const items = rawItems.map(r => {
    const stockQty = round3(r.stock_qty);
    const minStock = round3(r.min_stock);
    const targetStock = round3(r.target_stock);
    const unitCost = round3(r.unit_cost);
    const daysToExpiry = daysBetweenToday(r.next_expiry);
    const expiryStatus = classifyExpiry(daysToExpiry);
    const stockStatus = stockQty <= 0 ? 'out' : (stockQty <= minStock ? 'low' : 'ok');
    const weeklyUsage = round3(usage7d.get(r.id) || 0);
    const loss30 = loss30ByItem.get(r.id) || { qty: 0, value: 0 };
    const gap30 = gap30ByItem.get(r.id) || 0;
    const baseVol = Math.max(bought30ByItem.get(r.id) || 0, stockQty + loss30.qty + weeklyUsage * 4, 0.001);
    const lossRatePct = loss30.qty > 0 ? round2((loss30.qty / baseVol) * 100) : 0;
    const abnormalLoss = lossRatePct >= 5 || gap30 > 0;

    const mapped = {
      id: r.id, name: r.name, category: r.category, unit: r.unit,
      stockQty, minStock, targetStock, unitCost,
      stockValue: round2(stockQty * unitCost),
      supplier: r.supplier || '',
      nextExpiry: r.next_expiry || null,
      daysToExpiry, expiryStatus, stockStatus,
      weeklyUsage,
      loss30Qty: round3(loss30.qty),
      loss30Value: round2(loss30.value),
      gap30Qty: round3(gap30),
      lossRatePct,
      abnormalLoss,
      updatedAt: r.updated_at
    };
    itemMap.set(r.id, mapped);
    return mapped;
  });

  // 3 & 7. Coût réel et rentabilité de chaque burger / pizza / plat
  const dishProfitability = menu.map(m => {
    const recs = recipesByMenu.get(m.id) || [];
    const recipeDetails = recs
      .map(r => {
        const it = itemMap.get(r.itemId);
        if (!it) return null;
        return {
          itemId: it.id, name: it.name, unit: it.unit,
          qty: r.qty, unitCost: it.unitCost,
          lineCost: round2(r.qty * it.unitCost)
        };
      })
      .filter(Boolean);

    const hasRecipe = recipeDetails.length > 0;
    const realCost = round2(recipeDetails.reduce((s, r) => s + r.lineCost, 0));
    const sellPrice = round2(m.price);
    const grossMargin = hasRecipe ? round2(sellPrice - realCost) : null;
    const foodCostPct = (hasRecipe && sellPrice > 0) ? round2((realCost / sellPrice) * 100) : null;
    const marginPct = (hasRecipe && sellPrice > 0) ? round2((grossMargin / sellPrice) * 100) : null;
    const recommendedPrice = hasRecipe ? round2(realCost / 0.30) : null; // cible Food Cost sain à 30 %

    let status = 'no_recipe';
    if (hasRecipe) {
      if (grossMargin <= 0 || realCost >= sellPrice) status = 'loss';
      else if (foodCostPct > 40) status = 'danger';
      else if (foodCostPct > 33) status = 'warning';
      else status = 'healthy';
    }

    return {
      menuItemId: m.id, name: m.name, category: m.category,
      sellPrice, hasRecipe, realCost, grossMargin,
      foodCostPct, marginPct, recommendedPrice,
      status, recipe: recipeDetails
    };
  });

  const losingDishes = dishProfitability.filter(d => d.status === 'loss' || d.status === 'danger');

  // 5. Quantités automatiques à recommander
  const reorderList = items
    .map(it => {
      const demandTarget = Math.max(it.targetStock, round3(it.weeklyUsage * 1.4));
      const expiringSoon = it.expiryStatus === 'expired' || it.expiryStatus === 'critical';
      const shouldOrder = it.stockQty <= it.minStock || expiringSoon || (it.weeklyUsage > 0 && it.stockQty < it.weeklyUsage);
      if (!shouldOrder) return null;
      const effectiveStock = it.expiryStatus === 'expired' ? 0 : it.stockQty;
      const suggestedQty = round3(Math.max(1, demandTarget - effectiveStock));
      return {
        itemId: it.id, name: it.name, unit: it.unit, supplier: it.supplier || 'Fournisseur habituel',
        currentStock: it.stockQty, minStock: it.minStock, targetStock: demandTarget,
        weeklyUsage: it.weeklyUsage, suggestedQty,
        estCost: round2(suggestedQty * it.unitCost),
        urgency: (it.stockStatus === 'out' || it.expiryStatus === 'expired') ? 'urgent' : 'soon',
        reason: it.stockStatus === 'out'
          ? 'Rupture de stock'
          : (it.expiryStatus === 'expired' ? 'Lot périmé à remplacer'
            : (it.expiryStatus === 'critical' ? `DLC dans ${it.daysToExpiry} j`
              : (it.stockStatus === 'low' ? 'Sous le seuil minimum' : 'Couverture < 7 jours')))
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.urgency === 'urgent' ? 0 : 1) - (b.urgency === 'urgent' ? 0 : 1));

  // 6. Comparaison Ventes vs Dépenses & Pertes
  const purchasesTotal = round2(periodPurchases.reduce((s, p) => s + Number(p.total_cost || 0), 0));
  const lossesTotal = round2(periodLosses.reduce((s, l) => s + Number(l.loss_value || 0), 0));
  const salesTotalTTC = round2(analytics.totalRevenue || 0);
  const salesProductsNet = round2(analytics.netProductRevenue || 0);
  const realBalance = round2(salesProductsNet - purchasesTotal);
  const expenseRatioPct = salesProductsNet > 0 ? round2((purchasesTotal / salesProductsNet) * 100) : 0;
  const wasteRatioPct = purchasesTotal > 0 ? round2((lossesTotal / purchasesTotal) * 100) : 0;

  // Alertes consolidées prioritaires
  const alerts = [];
  for (const d of dishProfitability.filter(x => x.status === 'loss')) {
    alerts.push({ level: 'danger', type: 'margin', title: `${d.name} fait perdre de l’argent`, detail: `Coût réel ${d.realCost.toFixed(2)} € ≥ prix ${d.sellPrice.toFixed(2)} € (prix conseillé : ${d.recommendedPrice.toFixed(2)} €)` });
  }
  for (const d of dishProfitability.filter(x => x.status === 'danger')) {
    alerts.push({ level: 'amber', type: 'margin', title: `Marge trop faible sur ${d.name}`, detail: `Coût matière ${d.foodCostPct}% (${d.realCost.toFixed(2)} €) — prix conseillé : ${d.recommendedPrice.toFixed(2)} €` });
  }
  for (const it of items.filter(x => x.expiryStatus === 'expired')) {
    alerts.push({ level: 'danger', type: 'expiry', title: `${it.name} périmé !`, detail: `DLC dépassée (${it.nextExpiry}) — ${it.stockQty} ${it.unit} à retirer du stock` });
  }
  for (const it of items.filter(x => x.expiryStatus === 'critical')) {
    alerts.push({ level: 'amber', type: 'expiry', title: `DLC critique : ${it.name}`, detail: `Expire dans ${it.daysToExpiry} jour(s) (${it.nextExpiry})` });
  }
  for (const it of items.filter(x => x.abnormalLoss)) {
    alerts.push({ level: 'danger', type: 'loss', title: `Perte anormale détectée : ${it.name}`, detail: `${it.loss30Qty} ${it.unit} perdus (${it.loss30Value.toFixed(2)} €, ${it.lossRatePct}%)${it.gap30Qty > 0 ? ` dont ${it.gap30Qty} ${it.unit} d’écart non justifié` : ''}` });
  }

  return {
    period,
    periodLabel: analytics.periodLabel,
    summary: {
      totalItems: items.length,
      totalStockValue: round2(items.reduce((s, i) => s + i.stockValue, 0)),
      expiringCount: items.filter(i => ['expired', 'critical', 'soon'].includes(i.expiryStatus)).length,
      lowStockCount: items.filter(i => i.stockStatus !== 'ok').length,
      abnormalLossCount: items.filter(i => i.abnormalLoss).length,
      losingDishesCount: losingDishes.length,
      reorderBudget: round2(reorderList.reduce((s, r) => s + r.estCost, 0))
    },
    salesVsExpenses: {
      salesTotalTTC,
      salesProductsNet,
      purchasesTotal,
      lossesTotal,
      realBalance,
      expenseRatioPct,
      wasteRatioPct,
      ordersCount: analytics.ordersCount || 0
    },
    alerts,
    items,
    purchases: periodPurchases.slice(0, 60).map(p => ({
      id: p.id, itemId: p.item_id, itemName: p.item_name, supplier: p.supplier,
      qty: Number(p.qty), unit: p.unit, totalCost: Number(p.total_cost), unitCost: Number(p.unit_cost),
      expiryDate: p.expiry_date, notes: p.notes || '', createdAt: p.created_at
    })),
    losses: periodLosses.slice(0, 60).map(l => ({
      id: l.id, itemId: l.item_id, itemName: l.item_name,
      qty: Number(l.qty), unit: l.unit, unitCost: Number(l.unit_cost), lossValue: Number(l.loss_value),
      reason: l.reason, kind: l.kind, notes: l.notes || '', createdAt: l.created_at
    })),
    dishProfitability,
    losingDishes,
    reorderList
  };
}

module.exports = {
  ALLOWED_UNITS,
  upsertInventoryItem,
  deleteInventoryItem,
  recordPurchase,
  deletePurchase,
  recordLoss,
  auditInventoryStock,
  setMenuItemRecipe,
  deductStockForOrder,
  getInventoryOverview
};
