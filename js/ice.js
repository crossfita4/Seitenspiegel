// Einstellungen fuer den Verbindungsaufbau. STUN hilft den Geraeten, sich im
// gleichen WLAN, am Hotspot und in vielen anderen Netzen direkt zu finden.
// Ein Relay (TURN) fuer schwierige Netze ist optional und noch nicht eingerichtet.
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

export function iceConfig({ ice = 'default', relay = null } = {}) {
  if (ice === 'block') return { iceServers: [], iceTransportPolicy: 'relay' }; // Test: Verbindung kommt nie zustande
  const iceServers = [...STUN];
  if (relay && relay.urls) iceServers.push(relay);
  return { iceServers };
}
