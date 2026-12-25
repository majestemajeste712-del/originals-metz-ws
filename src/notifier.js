// Service de notifications push instantanées pour l'admin (ntfy.sh, Discord, Telegram)
// Toutes les requêtes ont un timeout strict de 5s pour ne jamais ralentir le serveur.

function euro(v) {
  return Number(v || 0).toFixed(2).replace('.', ',') + ' €';
}

function buildOrderSummary(order) {
  const itemsText = (order.items || [])
    .map(it => `• ${it.qty}x ${it.name}${it.instructions ? ` (${it.instructions})` : ''}`)
    .join('\n');
  const title = `🛎️ Commande ${order.orderNumber} — ${euro(order.total)}`;
  const body = [
    `👤 ${order.customerName} (${order.customerPhone})`,
    `📍 ${order.address}${order.addressDetails ? ' • ' + order.addressDetails : ''}`,
    order.scheduledFor ? `🕒 Planifiée : ${new Date(order.scheduledFor).toLocaleString('fr-FR')}` : '⚡ Immédiate',
    `💳 ${order.paymentMethod} (${order.paymentStatus})`,
    '',
    itemsText,
    order.generalNotes ? `\n📝 Note : ${order.generalNotes}` : ''
  ].filter(Boolean).join('\n');
  return { title, body };
}

async function sendExternalPush({ title, body, store, clickUrl }) {
  const cfg = store?.notifications || {};
  const results = [];

  // 1. ntfy.sh (iPhone / Samsung / Android / PC gratuit, sans compte)
  const ntfyTopic = String(cfg.ntfyTopic || '').trim().replace(/^https?:\/\/ntfy\.sh\//i, '').replace(/^\/+/, '');
  if (ntfyTopic) {
    try {
      const r = await fetch(`https://ntfy.sh/${encodeURIComponent(ntfyTopic)}`, {
        method: 'POST',
        headers: {
          'Title': title.replace(/[^\x20-\x7E]/g, '').trim() || 'Nouvelle commande Original s',
          'Priority': 'urgent',
          'Tags': 'hamburger,bell',
          ...(clickUrl ? { 'Click': clickUrl } : {})
        },
        body,
        signal: AbortSignal.timeout(5000)
      });
      results.push({ channel: 'ntfy', ok: r.ok, status: r.status });
    } catch (err) {
      results.push({ channel: 'ntfy', ok: false, error: err.message });
    }
  }

  // 2. Discord Webhook
  const discordUrl = String(cfg.discordWebhook || '').trim();
  if (discordUrl && /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(discordUrl)) {
    try {
      const r = await fetch(discordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Original’s WS — Commandes',
          embeds: [{
            title,
            description: body,
            color: 0x06c167,
            timestamp: new Date().toISOString()
          }]
        }),
        signal: AbortSignal.timeout(5000)
      });
      results.push({ channel: 'discord', ok: r.ok, status: r.status });
    } catch (err) {
      results.push({ channel: 'discord', ok: false, error: err.message });
    }
  }

  // 3. Telegram Bot
  const tgToken = String(cfg.telegramBotToken || '').trim();
  const tgChat = String(cfg.telegramChatId || '').trim();
  if (tgToken && tgChat) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text: `${title}\n\n${body}`
        }),
        signal: AbortSignal.timeout(5000)
      });
      results.push({ channel: 'telegram', ok: r.ok, status: r.status });
    } catch (err) {
      results.push({ channel: 'telegram', ok: false, error: err.message });
    }
  }

  return results;
}

async function notifyNewOrder(order, store, baseUrl) {
  const { title, body } = buildOrderSummary(order);
  return sendExternalPush({ title, body, store, clickUrl: baseUrl });
}

module.exports = { buildOrderSummary, sendExternalPush, notifyNewOrder };
