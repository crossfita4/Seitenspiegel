// Kopplung ueber einen Kanal im selben Browser. Nur fuer automatische Tests
// (?signal=local): zwei Fenster desselben Browsers finden sich ohne Internet.
function fail(reason) { const e = new Error(reason); e.reason = reason; return e; }

export function createLocalSignal() {
  const id = 'l' + Math.random().toString(36).slice(2, 10);
  let ch = null, role = null, pong = null;

  function ping(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => { pong = null; resolve(false); }, ms);
      pong = () => { clearTimeout(timer); pong = null; resolve(true); };
      ch.postMessage({ sys: 'ping', from: id });
    });
  }

  const api = {
    kind: 'local',
    onMessage() {},
    onState() {},
    async open(code, r) {
      role = r;
      ch = new BroadcastChannel('seitenspiegel-' + code);
      ch.onmessage = (ev) => {
        const m = ev.data;
        if (!m || m.from === id) return;
        if (m.sys === 'ping') { if (role === 'player') ch.postMessage({ sys: 'pong', from: id, to: m.from }); return; }
        if (m.sys === 'pong') { if (m.to === id && pong) pong(); return; }
        if (m.to && m.to !== id) return;
        if (m.role === role) return;
        api.onMessage(m.body, m.from);
      };
      const found = await ping(600);
      if (role === 'player' && found) { api.close(); throw fail('code-taken'); }
      if (role === 'recorder' && !found) { api.close(); throw fail('not-found'); }
    },
    send(body, to = null) { if (ch) ch.postMessage({ from: id, to, role, body }); },
    async reopen() { if (!ch) throw fail('network'); if (role === 'recorder' && !(await ping(600))) throw fail('network'); },
    close() { if (ch) { ch.close(); ch = null; } },
  };
  return api;
}
