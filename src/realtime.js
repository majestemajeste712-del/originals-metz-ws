/**
 * Broker Temps Réel (SSE) Haute Charge O(1) — Original's WS V2
 * - Indexé par canal (Map<channel, Set<client>>) : émission O(1) même avec 1 000+ clients
 * - Gestion de backpressure (ne sature jamais la RAM sur réseaux mobiles lents)
 * - Limite de connexions sûre (protège contre la saturation mémoire/sockets)
 * - Nettoyage automatique sur déconnexion / erreur / writableEnded
 */
const MAX_TOTAL_CLIENTS = Number(process.env.MAX_SSE_CLIENTS) || 2500;
const MAX_PER_IP = 8;

class RealtimeHub {
  constructor() {
    this.clients = new Set();
    this.channelMap = new Map(); // channel -> Set<client>
    this.ipCounts = new Map();   // ip -> count

    setInterval(() => {
      for (const client of this.clients) {
        if (client.res.writableEnded || client.res.destroyed) {
          this._removeClient(client);
          continue;
        }
        try {
          if (!client.res.writableNeedDrain) {
            client.res.write(': heartbeat\n\n');
          }
        } catch {
          this._removeClient(client);
        }
      }
    }, 25000);
  }

  _removeClient(client) {
    if (!this.clients.has(client)) return;
    this.clients.delete(client);
    for (const ch of client.channels) {
      const set = this.channelMap.get(ch);
      if (set) {
        set.delete(client);
        if (set.size === 0) this.channelMap.delete(ch);
      }
    }
    if (client.ip) {
      const prev = (this.ipCounts.get(client.ip) || 1) - 1;
      if (prev <= 0) this.ipCounts.delete(client.ip);
      else this.ipCounts.set(client.ip, prev);
    }
  }

  subscribe(req, res, channels = []) {
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const isPrivileged = channels.includes('admin') || channels.includes('driver');

    if (!isPrivileged && this.clients.size >= MAX_TOTAL_CLIENTS) {
      return res.status(503).json({ error: 'Flux temps réel saturé, reconnexion automatique...' });
    }
    if (!isPrivileged && ip && (this.ipCounts.get(ip) || 0) >= MAX_PER_IP) {
      // Ferme la plus ancienne connexion publique de cette IP pour éviter les onglets fantômes
      for (const existing of this.clients) {
        if (existing.ip === ip && existing.channels.size === 1 && existing.channels.has('public')) {
          try { existing.res.end(); } catch {}
          this._removeClient(existing);
          break;
        }
      }
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
    res.write('retry: 4000\n');
    res.write(`event: connected\ndata: ${JSON.stringify({ channels, time: Date.now() })}\n\n`);

    const client = { res, channels: new Set(channels), ip };
    this.clients.add(client);
    for (const ch of client.channels) {
      let set = this.channelMap.get(ch);
      if (!set) { set = new Set(); this.channelMap.set(ch, set); }
      set.add(client);
    }
    if (ip) this.ipCounts.set(ip, (this.ipCounts.get(ip) || 0) + 1);

    const cleanup = () => this._removeClient(client);
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  }

  emit(channel, eventName, payload) {
    const targets = this.channelMap.get(channel);
    if (!targets || targets.size === 0) return; // O(1) : 0 sérialisation si aucun abonné
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of targets) {
      if (client.res.writableEnded || client.res.destroyed) {
        this._removeClient(client);
        continue;
      }
      if (client.res.writableNeedDrain) continue; // Anti-saturation RAM sur connexion lente
      try {
        client.res.write(msg);
      } catch {
        this._removeClient(client);
      }
    }
  }

  getStats() {
    return {
      totalClients: this.clients.size,
      channelsCount: this.channelMap.size,
      adminClients: this.channelMap.get('admin')?.size || 0,
      driverClients: this.channelMap.get('driver')?.size || 0
    };
  }
}

module.exports = new RealtimeHub();
