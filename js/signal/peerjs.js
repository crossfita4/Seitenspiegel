// Kopplung ueber den oeffentlichen, kostenlosen PeerJS-Dienst. Er vermittelt
// nur den Verbindungsaufbau; das Bild laeuft danach direkt zwischen den Geraeten.
// Das Wiedergabegeraet meldet sich unter einem Namen an, der den Kurzcode enthaelt.
const PREFIX = 'seitenspiegel-v1-';
const OPEN_TIMEOUT_MS = 15000;

function fail(reason) { const e = new Error(reason); e.reason = reason; return e; }

export function createPeerJsSignal({ peerServer = '' } = {}) {
  let peer = null, role = null, code = null, conn = null, closed = false, retry = 0;
  const conns = new Map();

  function options() {
    const o = { debug: 0 };
    if (peerServer) { // eigener Vermittlungsdienst, z. B. fuer lokale Tests: ?peer=localhost:9000
      const [host, port] = peerServer.split(':');
      Object.assign(o, { host, port: Number(port) || 9000, path: '/', secure: false });
    }
    return o;
  }

  function makePeer(id) {
    if (typeof Peer !== 'function') throw fail('network');
    const p = id ? new Peer(id, options()) : new Peer(options());
    p.on('disconnected', () => {
      if (closed || p.destroyed) return;
      // Verbindung zum Vermittlungsdienst weg: mit wachsendem Abstand neu anmelden.
      const wait = Math.min(8000, 500 * 2 ** retry++);
      setTimeout(() => { if (!closed && !p.destroyed && p.disconnected) { try { p.reconnect(); } catch (_) {} } }, wait);
    });
    p.on('open', () => { retry = 0; });
    return p;
  }

  function waitOpen(p) {
    return new Promise((resolve, reject) => {
      if (p.open) return resolve();
      const timer = setTimeout(() => done(fail('network')), OPEN_TIMEOUT_MS);
      const onErr = (e) => done(fail(e && e.type === 'unavailable-id' ? 'code-taken' : 'network'));
      const onOpen = () => done();
      function done(err) { clearTimeout(timer); p.off('error', onErr); p.off('open', onOpen); err ? reject(err) : resolve(); }
      p.on('error', onErr); p.on('open', onOpen);
    });
  }

  function connectToPlayer() {
    return new Promise((resolve, reject) => {
      const c = peer.connect(PREFIX + code, { reliable: true });
      const timer = setTimeout(() => done(fail('network')), OPEN_TIMEOUT_MS);
      const onErr = (e) => { if (e && e.type === 'peer-unavailable') done(fail('not-found')); else if (e && e.type !== 'disconnected') done(fail('network')); };
      function done(err) {
        clearTimeout(timer); peer.off('error', onErr);
        if (err) { try { c.close(); } catch (_) {} return reject(err); }
        resolve();
      }
      peer.on('error', onErr);
      c.on('open', () => {
        conn = c;
        c.on('data', (d) => api.onMessage(d, 'player'));
        c.on('close', () => { if (!closed && conn === c) { conn = null; api.onState('lost'); } });
        done();
      });
    });
  }

  const api = {
    kind: 'peerjs',
    onMessage() {},
    onState() {},
    async open(c, r) {
      code = c; role = r; closed = false;
      if (role === 'player') {
        peer = makePeer(PREFIX + code);
        peer.on('connection', (dc) => {
          dc.on('open', () => conns.set(dc.peer, dc));
          dc.on('data', (d) => api.onMessage(d, dc.peer));
          dc.on('close', () => conns.delete(dc.peer));
        });
        try { await waitOpen(peer); } catch (e) { api.close(); throw e; }
      } else {
        peer = makePeer(null);
        try { await waitOpen(peer); await connectToPlayer(); } catch (e) { api.close(); throw e; }
      }
    },
    send(body, to = null) {
      const c = role === 'player' ? conns.get(to) : conn;
      if (c && c.open) c.send(body);
    },
    async reopen() {
      if (closed) throw fail('network');
      if (!peer || peer.destroyed) peer = makePeer(role === 'player' ? PREFIX + code : null);
      else if (peer.disconnected) { try { peer.reconnect(); } catch (_) {} }
      await waitOpen(peer);
      if (role === 'recorder' && !(conn && conn.open)) await connectToPlayer();
    },
    close() {
      closed = true;
      conns.clear(); conn = null;
      if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
    },
  };
  return api;
}
