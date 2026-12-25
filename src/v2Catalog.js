/**
 * Catalogue V2 autoritatif côté serveur (Anti-Cheat : tous les prix de formules,
 * suppléments, zones de livraison Metz et récompenses fidélité sont calculés ici).
 */

const MENU_UPGRADE_PRICE = 3.50;

const MENU_SIDES = [
  { id: 'frite', name: 'Frites classiques', extraPrice: 0 },
  { id: 'frite_cheddar', name: 'Frites Cheddar', extraPrice: 1.40 },
  { id: 'frite_bacon', name: 'Frites Cheddar Bacon', extraPrice: 2.00 },
  { id: 'frite_lardon', name: 'Frites Cheddar Lardon', extraPrice: 2.40 }
];

const MENU_DRINKS = [
  { id: 'coca', name: 'Coca-Cola 33cl', extraPrice: 0 },
  { id: 'eau', name: 'Eau minérale', extraPrice: 0 },
  { id: 'fraise', name: 'Sirop Fraise', extraPrice: 0 },
  { id: 'citron', name: 'Sirop Citron', extraPrice: 0 },
  { id: 'provencale', name: 'Sirop Provençale', extraPrice: 0 },
  { id: 'violette', name: 'Sirop Violette', extraPrice: 0 }
];

const PAID_EXTRAS = [
  { id: 'extra_steak', name: 'Steak supplémentaire', price: 2.50 },
  { id: 'extra_cheddar', name: 'Double Cheddar', price: 1.00 },
  { id: 'extra_bacon', name: 'Bacon grillé', price: 1.50 },
  { id: 'extra_oeuf', name: 'Œuf au plat', price: 1.00 },
  { id: 'extra_raclette', name: 'Fromage Raclette', price: 1.50 },
  { id: 'extra_boursin', name: 'Boursin / Kiri', price: 1.20 },
  { id: 'extra_tenders', name: 'Tender crispy (+1)', price: 2.20 },
  { id: 'extra_oignons', name: 'Oignons caramélisés', price: 0.80 },
  { id: 'extra_jalapenos', name: 'Jalapeños', price: 0.80 }
];

const DEFAULT_DELIVERY_ZONES = [
  { id: 'z1', name: 'Metz Proche (0 – 3 km)', maxKm: 3, fee: 0 },
  { id: 'z2', name: 'Metz Agglo (3 – 7 km)', maxKm: 7, fee: 0 },
  { id: 'z3', name: 'Périphérie Metz (7 – 12 km)', maxKm: 12, fee: 0 }
];

const LOYALTY_POINTS_PER_EURO = 10;

const LOYALTY_REWARDS = [
  { id: 'rew_200', name: '2,00 € de réduction', pointsCost: 200, type: 'fixed', value: 2.00 },
  { id: 'rew_free_del', name: 'Livraison offerte', pointsCost: 350, type: 'free_delivery', value: 0 },
  { id: 'rew_500', name: '5,00 € de réduction', pointsCost: 500, type: 'fixed', value: 5.00 },
  { id: 'rew_1000', name: '12,00 € offerts (Burger cadeau)', pointsCost: 1000, type: 'fixed', value: 12.00 }
];

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isMenuEligibleCategory(category) {
  const c = String(category || '').toLowerCase();
  return c.includes('original') || c.includes('burger') || c.includes('toasty') || c.includes('bowl') || c.includes('wrap');
}

function resolveItemOptions(menuItem, reqItem) {
  const basePrice = Number(menuItem.price) || 0;
  let unitPrice = basePrice;
  const optionLabels = [];
  let isMenu = false;

  if (reqItem.isMenu && isMenuEligibleCategory(menuItem.category)) {
    isMenu = true;
    unitPrice += MENU_UPGRADE_PRICE;
    const side = MENU_SIDES.find(s => s.id === reqItem.menuSide) || MENU_SIDES[0];
    const drink = MENU_DRINKS.find(d => d.id === reqItem.menuDrink) || MENU_DRINKS[0];
    unitPrice += side.extraPrice + drink.extraPrice;
    optionLabels.push(`Formule Menu (${side.name} + ${drink.name})`);
  }

  const chosenExtras = [];
  if (Array.isArray(reqItem.extras)) {
    const uniqueIds = [...new Set(reqItem.extras.map(String))].slice(0, 8);
    for (const eid of uniqueIds) {
      const ex = PAID_EXTRAS.find(p => p.id === eid);
      if (ex) {
        unitPrice += ex.price;
        chosenExtras.push(ex.name);
      }
    }
  }
  if (chosenExtras.length) {
    optionLabels.push(`Suppléments : ${chosenExtras.join(', ')}`);
  }

  const freeText = String(reqItem.instructions || '').trim().slice(0, 180);
  if (freeText) optionLabels.push(freeText);

  return {
    unitPrice: Number(unitPrice.toFixed(2)),
    isMenu,
    instructions: optionLabels.join(' • ').slice(0, 260)
  };
}

function computeDeliveryQuote({ fulfillmentType, lat, lng, store }) {
  if (fulfillmentType === 'pickup') {
    return {
      fulfillmentType: 'pickup',
      fee: 0,
      zoneName: 'Click & Collect (Sur place — 0 €)',
      distanceKm: 0,
      outOfZone: false
    };
  }

  const zones = (Array.isArray(store?.deliveryZones) && store.deliveryZones.length)
    ? [...store.deliveryZones].sort((a, b) => Number(a.maxKm) - Number(b.maxKm))
    : DEFAULT_DELIVERY_ZONES;
  const maxKm = Number(zones[zones.length - 1]?.maxKm || 12);
  const pricingMode = store?.deliveryPricingMode === 'per_km' ? 'per_km' : 'zones';

  if (lat != null && lng != null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
    const rLat = Number(store?.lat) || 49.1315;
    const rLng = Number(store?.lng) || 6.1710;
    const dist = Number(haversineKm(rLat, rLng, Number(lat), Number(lng)).toFixed(2));

    if (dist > maxKm) {
      return {
        fulfillmentType: 'delivery',
        fee: Number(zones[zones.length - 1]?.fee ?? 0),
        zoneName: `Hors zone (> ${maxKm} km — ${dist} km)`,
        distanceKm: dist,
        outOfZone: true,
        maxKm
      };
    }

    if (pricingMode === 'per_km') {
      const baseFee = Math.max(0, Number(store?.deliveryBaseFee) || 0);
      const perKm = Math.max(0, Number(store?.deliveryPricePerKm) || 0);
      const freeKm = Math.max(0, Number(store?.deliveryFreeRadiusKm) || 0);
      const minFee = Math.max(0, Number(store?.deliveryMinFee) || 0);
      const maxFee = Math.max(0, Number(store?.deliveryMaxFee) || 0);
      const billableKm = Math.max(0, dist - freeKm);
      let fee = baseFee + billableKm * perKm;
      if (minFee > 0) fee = Math.max(minFee, fee);
      if (maxFee > 0) fee = Math.min(maxFee, fee);
      fee = Number(fee.toFixed(2));
      return {
        fulfillmentType: 'delivery',
        fee,
        zoneName: `Tarif au km (${dist.toFixed(1).replace('.', ',')} km • max ${maxKm} km)`,
        distanceKm: dist,
        outOfZone: false
      };
    }

    for (const z of zones) {
      if (dist <= Number(z.maxKm)) {
        return {
          fulfillmentType: 'delivery',
          fee: Number(z.fee),
          zoneName: `${z.name} (${dist} km)`,
          distanceKm: dist,
          outOfZone: false
        };
      }
    }
  }

  // Fallback si pas de coordonnées GPS connues : tarif standard boutique (ou base + min si mode au km)
  let stdFee = Number(store?.deliveryFee ?? 0);
  if (pricingMode === 'per_km' && stdFee === 0) {
    const baseFee = Math.max(0, Number(store?.deliveryBaseFee) || 0);
    const minFee = Math.max(0, Number(store?.deliveryMinFee) || 0);
    stdFee = Math.max(baseFee, minFee);
  }
  return {
    fulfillmentType: 'delivery',
    fee: Number.isFinite(stdFee) ? Number(stdFee.toFixed(2)) : 0,
    zoneName: pricingMode === 'per_km' ? `Livraison au km (rayon max ${maxKm} km)` : 'Metz & Agglomération',
    distanceKm: null,
    outOfZone: false
  };
}

function getPublicV2Catalog() {
  return {
    menuUpgradePrice: MENU_UPGRADE_PRICE,
    menuSides: MENU_SIDES,
    menuDrinks: MENU_DRINKS,
    paidExtras: PAID_EXTRAS,
    loyaltyPointsPerEuro: LOYALTY_POINTS_PER_EURO,
    loyaltyRewards: LOYALTY_REWARDS
  };
}

module.exports = {
  MENU_UPGRADE_PRICE,
  MENU_SIDES,
  MENU_DRINKS,
  PAID_EXTRAS,
  DEFAULT_DELIVERY_ZONES,
  LOYALTY_POINTS_PER_EURO,
  LOYALTY_REWARDS,
  isMenuEligibleCategory,
  resolveItemOptions,
  computeDeliveryQuote,
  getPublicV2Catalog
};
