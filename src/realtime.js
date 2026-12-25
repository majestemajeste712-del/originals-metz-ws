/**
 * Broker Temps Réel (SSE) sécurisé et résilient :
 * - Pas de wildcard '*'
 * - Nettoyage automatique sur déconnexion / erreur / writableEnded
 * - Envoi de retry: 3000 pour reconnexion automatique rapide
 */
class RealtimeHub {
  constructor() {
    this.clients = new Set();
    setInterval(() => {
      for (const client of this.clients) {
        if (client.res.writableEnded || client.res.destroyed) {
          this.clients.delete(client);
          continue;
        }
        try {
          client.res.write(': heartbeat\n\n');
        } catch {
          this.clients.delete(client);
        }
      }
    }, 25000);
  }

  subscribe(req, res, channels = []) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 3000\n');
    res.write(`event: connected\ndata: ${JSON.stringify({ channels, time: Date.now() })}\n\n`);

    const client = { res, channels: new Set(channels) };
    this.clients.add(client);

    const cleanup = () => this.clients.delete(client);
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  }

  emit(channel, eventName, payload) {
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients) {
      if (client.res.writableEnded || client.res.destroyed) {
        this.clients.delete(client);
        continue;
      }
      if (client.channels.has(channel)) {
        try {
          client.res.write(msg);
        } catch {
          this.clients.delete(client);
        }
      }
    }
  }
}

module.exports = new RealtimeHub();
