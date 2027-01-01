const clients = new Map(); // userId -> Set<res>

export function registerSseClient(userId, res) {
  if (!clients.has(userId)) {
    clients.set(userId, new Set());
  }
  const set = clients.get(userId);
  set.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  return () => {
    clearInterval(heartbeat);
    set.delete(res);
    if (set.size === 0) clients.delete(userId);
  };
}

export function emitToUser(userId, event, data) {
  const set = clients.get(Number(userId));
  if (!set || set.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) {
    try {
      res.write(payload);
    } catch {
      // ignore disconnected sockets
    }
  }
}

export function emitToUsers(userIds, event, data) {
  const seen = new Set();
  for (const id of userIds) {
    const n = Number(id);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    emitToUser(n, event, data);
  }
}

export function emitToAll(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const set of clients.values()) {
    for (const res of set) {
      try {
        res.write(payload);
      } catch {
        // ignore disconnected sockets
      }
    }
  }
}
