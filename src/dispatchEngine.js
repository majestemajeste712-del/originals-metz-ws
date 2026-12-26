/**
 * Moteur algorithmique de gestion de livraison & tournées multi-commandes (Original's WS V2)
 * - Optimisation d'itinéraire multi-arrêts (TSP exact pour <= 7 arrêts, Nearest-Neighbor + 2-Opt au-delà)
 * - Regroupement intelligent par proximité géographique & secteur directionnel (Batch Clustering)
 * - Classement des livreurs en temps réel par distance GPS au restaurant & charge en cours
 * - Génération de liens de navigation multi-étapes (Google Maps + Waze)
 */

const ROAD_FACTOR = 1.28;      // Ratio distance routière urbaine / vol d'oiseau (Metz)
const AVG_SPEED_KMH = 26;      // Vitesse moyenne urbaine livreur
const STOP_SERVICE_MIN = 3;    // Temps moyen de remise à la porte par arrêt

function haversineKm(lat1, lng1, lat2, lng2) {
  const a1 = Number(lat1), o1 = Number(lng1), a2 = Number(lat2), o2 = Number(lng2);
  if (![a1, o1, a2, o2].every(Number.isFinite)) return null;
  const R = 6371;
  const dLat = (a2 - a1) * Math.PI / 180;
  const dLng = (o2 - o1) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2
    + Math.cos(a1 * Math.PI / 180) * Math.cos(a2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function roadKm(lat1, lng1, lat2, lng2) {
  const d = haversineKm(lat1, lng1, lat2, lng2);
  if (d === null) return 2.5; // Estimation raisonnable si une adresse n'a pas pu être géocodée
  return d * ROAD_FACTOR;
}

function bearingDeg(lat1, lng1, lat2, lng2) {
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const lam = (lng2 - lng1) * Math.PI / 180;
  const y = Math.sin(lam) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(lam);
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

function routeLength(origin, seq) {
  let curLat = origin.lat, curLng = origin.lng;
  let total = 0;
  for (const s of seq) {
    total += roadKm(curLat, curLng, s.lat, s.lng);
    if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
      curLat = s.lat;
      curLng = s.lng;
    }
  }
  return total;
}

// Résolution exacte (toutes permutations) pour <= 7 arrêts (<= 5040 cas = < 1ms)
function solveExactTsp(origin, stops) {
  let bestDist = Infinity;
  let bestPerm = stops.slice();
  const used = new Array(stops.length).fill(false);
  const current = [];

  function dfs(curLat, curLng, accDist) {
    if (accDist >= bestDist) return; // Élagage Branch-and-Bound
    if (current.length === stops.length) {
      bestDist = accDist;
      bestPerm = current.slice();
      return;
    }
    for (let i = 0; i < stops.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const st = stops[i];
      const leg = roadKm(curLat, curLng, st.lat, st.lng);
      current.push(st);
      const nextLat = Number.isFinite(st.lat) ? st.lat : curLat;
      const nextLng = Number.isFinite(st.lng) ? st.lng : curLng;
      dfs(nextLat, nextLng, accDist + leg);
      current.pop();
      used[i] = false;
    }
  }

  dfs(origin.lat, origin.lng, 0);
  return bestPerm;
}

// Heuristique Nearest-Neighbor + 2-Opt pour > 7 arrêts
function solveHeuristicTsp(origin, stops) {
  const remaining = stops.slice();
  const seq = [];
  let curLat = origin.lat, curLng = origin.lng;

  while (remaining.length) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = roadKm(curLat, curLng, remaining[i].lat, remaining[i].lng);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    const pick = remaining.splice(bestIdx, 1)[0];
    seq.push(pick);
    if (Number.isFinite(pick.lat) && Number.isFinite(pick.lng)) {
      curLat = pick.lat; curLng = pick.lng;
    }
  }

  // Amélioration locale 2-Opt
  let improved = true;
  let guard = 0;
  while (improved && guard < 40) {
    improved = false;
    guard++;
    let bestD = routeLength(origin, seq);
    for (let i = 0; i < seq.length - 1; i++) {
      for (let j = i + 1; j < seq.length; j++) {
        const cand = seq.slice(0, i).concat(seq.slice(i, j + 1).reverse(), seq.slice(j + 1));
        const d = routeLength(origin, cand);
        if (d + 0.01 < bestD) {
          seq.splice(0, seq.length, ...cand);
          bestD = d;
          improved = true;
        }
      }
    }
  }
  return seq;
}

/**
 * Calcule l'itinéraire optimal pour un livreur à partir de sa position GPS (ou du restaurant).
 */
function optimizeDriverRoute(origin, orders = []) {
  const safeOrigin = {
    lat: Number.isFinite(Number(origin?.lat)) ? Number(origin.lat) : 49.1315,
    lng: Number.isFinite(Number(origin?.lng)) ? Number(origin.lng) : 6.1710
  };
  const validOrders = (orders || []).filter(o => o && o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
  if (!validOrders.length) {
    return {
      origin: safeOrigin,
      stops: [],
      totalKm: 0,
      totalEtaMin: 0,
      savedKm: 0,
      googleMapsMultiUrl: null,
      nextWazeUrl: null
    };
  }

  const rawStops = validOrders.map(o => ({
    order: o,
    lat: o.clientLat != null ? Number(o.clientLat) : null,
    lng: o.clientLng != null ? Number(o.clientLng) : null
  }));

  const fifoDist = routeLength(safeOrigin, rawStops);
  const optimized = rawStops.length <= 7
    ? solveExactTsp(safeOrigin, rawStops)
    : solveHeuristicTsp(safeOrigin, rawStops);

  let curLat = safeOrigin.lat;
  let curLng = safeOrigin.lng;
  let cumKm = 0;
  let cumMin = 0;

  const stops = optimized.map((item, idx) => {
    const o = item.order;
    const legKm = Number(roadKm(curLat, curLng, item.lat, item.lng).toFixed(2));
    const directKm = haversineKm(safeOrigin.lat, safeOrigin.lng, item.lat, item.lng);
    cumKm = Number((cumKm + legKm).toFixed(2));
    const legMin = Math.max(2, Math.round((legKm / AVG_SPEED_KMH) * 60));
    cumMin += legMin + (idx > 0 ? STOP_SERVICE_MIN : 0);

    if (Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
      curLat = item.lat;
      curLng = item.lng;
    }

    const wazeUrl = (Number.isFinite(item.lat) && Number.isFinite(item.lng))
      ? `https://waze.com/ul?ll=${item.lat},${item.lng}&navigate=yes`
      : `https://waze.com/ul?q=${encodeURIComponent(o.address || '')}&navigate=yes`;

    return {
      stopIndex: idx + 1,
      orderId: o.id,
      orderNumber: o.orderNumber,
      restaurantName: o.restaurantName || 'WS',
      ticketQrToken: o.ticketQrToken,
      clientQrToken: o.clientQrToken,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      address: o.address,
      addressDetails: o.addressDetails || '',
      generalNotes: o.generalNotes || '',
      lat: item.lat,
      lng: item.lng,
      items: o.items || [],
      total: Number(o.total || 0),
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      paymentChannel: o.paymentChannel || (o.paymentStatus === 'CASH_ON_DELIVERY' ? 'cash' : 'online'),
      cashExpected: Number(o.cashExpected || 0),
      cashClientBill: Number(o.cashClientBill || 0),
      cashChangeToPrepare: Number(o.cashChangeToPrepare || 0),
      cashQrSeal: o.cashQrSeal || '',
      status: o.status,
      legKm,
      cumKm,
      directFromOriginKm: directKm !== null ? Number(directKm.toFixed(2)) : null,
      etaMinutes: cumMin,
      wazeUrl
    };
  });

  const savedKm = Number(Math.max(0, fifoDist - cumKm).toFixed(2));

  // Lien Google Maps multi-étapes (jusqu'à 9 waypoints)
  const formatStopParam = (s) => (Number.isFinite(s.lat) && Number.isFinite(s.lng))
    ? `${s.lat},${s.lng}`
    : (s.address || '');
  const destStop = stops[stops.length - 1];
  const waypointStops = stops.slice(0, -1).slice(0, 9);
  const gmParams = new URLSearchParams();
  gmParams.set('api', '1');
  gmParams.set('origin', `${safeOrigin.lat},${safeOrigin.lng}`);
  gmParams.set('destination', formatStopParam(destStop));
  if (waypointStops.length) {
    gmParams.set('waypoints', waypointStops.map(formatStopParam).join('|'));
  }
  gmParams.set('travelmode', 'driving');

  return {
    origin: safeOrigin,
    stops,
    totalKm: cumKm,
    totalEtaMin: cumMin,
    savedKm,
    googleMapsMultiUrl: `https://www.google.com/maps/dir/?${gmParams.toString()}`,
    nextWazeUrl: stops[0]?.wazeUrl || null
  };
}

/**
 * Regroupe intelligemment les commandes en attente par proximité géographique
 * (pour qu'un livreur prenne ensemble les commandes les plus proches les unes des autres).
 */
function suggestOptimalBatches(restaurantOrigin, unassignedOrders = [], maxBatchSize = 4) {
  const origin = {
    lat: Number.isFinite(Number(restaurantOrigin?.lat)) ? Number(restaurantOrigin.lat) : 49.1315,
    lng: Number.isFinite(Number(restaurantOrigin?.lng)) ? Number(restaurantOrigin.lng) : 6.1710
  };
  const pool = (unassignedOrders || []).filter(o => o && o.fulfillmentType !== 'pickup');
  if (!pool.length) return [];

  // Enrichit chaque commande avec sa distance et direction depuis le restaurant
  const items = pool.map(o => {
    const lat = o.clientLat != null ? Number(o.clientLat) : null;
    const lng = o.clientLng != null ? Number(o.clientLng) : null;
    const distFromResto = haversineKm(origin.lat, origin.lng, lat, lng);
    const angle = (lat !== null && lng !== null) ? bearingDeg(origin.lat, origin.lng, lat, lng) : null;
    return { order: o, lat, lng, distFromResto: distFromResto ?? 2.5, angle };
  });

  // Trie par priorité : commandes déjà prêtes + plus anciennes d'abord, puis plus proches
  items.sort((a, b) => {
    const readyDiff = (b.order.status === 'READY_FOR_PICKUP' ? 1 : 0) - (a.order.status === 'READY_FOR_PICKUP' ? 1 : 0);
    if (readyDiff !== 0) return readyDiff;
    return a.distFromResto - b.distFromResto;
  });

  const used = new Set();
  const batches = [];

  for (const seed of items) {
    if (used.has(seed.order.id)) continue;
    used.add(seed.order.id);
    const group = [seed];

    // Agrège les commandes les plus proches de ce lot (rayon <= 3.5 km d'un arrêt du lot ou faible détour)
    while (group.length < maxBatchSize) {
      let bestCand = null;
      let bestScore = Infinity;

      for (const cand of items) {
        if (used.has(cand.order.id)) continue;
        // Distance minimale entre le candidat et un membre du lot
        let minPairKm = Infinity;
        for (const member of group) {
          const d = haversineKm(member.lat, member.lng, cand.lat, cand.lng);
          if (d !== null && d < minPairKm) minPairKm = d;
        }
        if (minPairKm === Infinity) minPairKm = 3.0;

        // Écart angulaire depuis le restaurant (favorise les commandes dans la même direction)
        let angleDiff = 30;
        if (seed.angle !== null && cand.angle !== null) {
          const raw = Math.abs(seed.angle - cand.angle);
          angleDiff = Math.min(raw, 360 - raw);
        }

        // Ne regroupe que si vraiment proches (<= 3.8 km entre arrêts ou même axe <= 45° & <= 5.5 km)
        if (minPairKm <= 3.8 || (angleDiff <= 45 && minPairKm <= 5.5)) {
          const score = minPairKm + (angleDiff / 90);
          if (score < bestScore) {
            bestScore = score;
            bestCand = cand;
          }
        }
      }

      if (!bestCand) break;
      used.add(bestCand.order.id);
      group.push(bestCand);
    }

    const batchOrders = group.map(g => g.order);
    const route = optimizeDriverRoute(origin, batchOrders);
    batches.push({
      id: 'batch-' + (batches.length + 1),
      orderIds: route.stops.map(s => s.orderId),
      orderNumbers: route.stops.map(s => s.orderNumber),
      count: route.stops.length,
      totalKm: route.totalKm,
      totalEtaMin: route.totalEtaMin,
      savedKm: route.savedKm,
      route
    });
  }

  return batches;
}

/**
 * Classe tous les livreurs pour l'administrateur :
 * - Distance GPS réelle jusqu'au restaurant
 * - Commandes actuellement sur eux + itinéraire optimisé
 * - Recommandation automatique du livreur le plus proche & disponible
 */
function buildFleetOverview(store, drivers = [], activeDeliveryOrders = []) {
  const resto = {
    lat: Number(store?.lat) || 49.1315,
    lng: Number(store?.lng) || 6.1710
  };
  const now = Date.now();
  const ONLINE_TTL_MS = 10 * 60 * 1000; // 10 min depuis le dernier ping GPS

  const driverCards = drivers.map(drv => {
    const carried = activeDeliveryOrders.filter(o =>
      o.driverId === drv.id || (o.driver?.id && o.driver.id === drv.id)
    );

    // Source GPS prioritaire : ping direct livreur -> sinon dernière position d'une commande portée
    let lat = drv.driverLat != null ? Number(drv.driverLat) : null;
    let lng = drv.driverLng != null ? Number(drv.driverLng) : null;
    let locAt = drv.driverLocAt || null;

    if (lat === null || lng === null) {
      const withLoc = carried.find(o => o.driver?.location?.lat != null && o.driver?.location?.lng != null);
      if (withLoc) {
        lat = Number(withLoc.driver.location.lat);
        lng = Number(withLoc.driver.location.lng);
        locAt = withLoc.driver.location.updatedAt || null;
      }
    }

    const locAgeMs = locAt ? (now - new Date(locAt).getTime()) : Infinity;
    const isOnline = Boolean(drv.driverOnline && locAgeMs <= ONLINE_TTL_MS) || locAgeMs <= ONLINE_TTL_MS;
    const hasGps = Number.isFinite(lat) && Number.isFinite(lng);
    const directDistKm = hasGps ? haversineKm(lat, lng, resto.lat, resto.lng) : null;
    const distanceToRestoKm = directDistKm !== null ? Number((directDistKm * ROAD_FACTOR).toFixed(2)) : null;
    const etaToRestoMin = distanceToRestoKm !== null ? Math.max(1, Math.round((distanceToRestoKm / AVG_SPEED_KMH) * 60)) : null;

    const routeOrigin = hasGps ? { lat, lng } : resto;
    const route = optimizeDriverRoute(routeOrigin, carried);

    // Score d'attribution (plus bas = meilleur candidat pour prendre une commande au resto)
    // Priorise : GPS actif + proche du resto + moins de commandes sur lui
    const score = (isOnline ? 0 : 100)
      + (distanceToRestoKm !== null ? distanceToRestoKm * 3 : 30)
      + carried.length * 4;

    return {
      id: drv.id,
      username: drv.username,
      fullName: drv.fullName,
      phone: drv.phone || '',
      isOnline,
      hasGps,
      location: hasGps ? { lat, lng, updatedAt: locAt } : null,
      distanceToRestoKm,
      etaToRestoMin,
      carriedCount: carried.length,
      carriedOrders: carried,
      route,
      dispatchScore: Number(score.toFixed(2)),
      isRecommended: false
    };
  });

  driverCards.sort((a, b) => a.dispatchScore - b.dispatchScore);
  if (driverCards.length) driverCards[0].isRecommended = true;

  const assignedIds = new Set(driverCards.flatMap(d => d.carriedOrders.map(o => o.id)));
  const unassignedOrders = activeDeliveryOrders.filter(o => !assignedIds.has(o.id));
  const suggestedBatches = suggestOptimalBatches(resto, unassignedOrders, 4);

  return {
    restaurant: { name: store?.restaurantName || 'Original’s', address: store?.address || '', lat: resto.lat, lng: resto.lng },
    drivers: driverCards,
    unassignedOrders,
    suggestedBatches,
    recommendedDriverId: driverCards[0]?.id || null
  };
}

module.exports = {
  haversineKm,
  roadKm,
  optimizeDriverRoute,
  suggestOptimalBatches,
  buildFleetOverview
};
