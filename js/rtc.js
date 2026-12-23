// Bildverbindung zwischen Aufnahme- und Wiedergabegeraet (WebRTC, nur Video).
// Nachrichten ueber den Kopplungskanal:
//   hello{id}  Aufnahmegeraet meldet sich      welcome / busy  Antwort
//   offer{n,sdp}, answer{n,sdp}, ice{n,c}      Verbindungsaufbau Nummer n
//   bye                                         Sitzung beendet
//   ctl{cmd,...}  Wiedergabegeraet -> Handy: Aufnahme steuern
//   rec{state,event}  Handy -> Wiedergabegeraet: Stand der Aufnahme
import { createRetry } from './reconnect.js';

const DISCONNECT_GRACE_MS = 4000;
const HELLO_EVERY_MS = 2000;

function tuneSender(pc) {
  for (const s of pc.getSenders()) {
    if (!s.track || s.track.kind !== 'video') continue;
    try {
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = 2_500_000;
      p.degradationPreference = 'maintain-framerate';
      s.setParameters(p).catch(() => {});
    } catch (_) {}
  }
}

export class RecorderLink {
  constructor({ signal, recorderId, config, onState = () => {}, onEnded = () => {}, onBusy = () => {}, onControl = () => {} }) {
    Object.assign(this, { signal, recorderId, config, onState, onEnded, onBusy, onControl });
    this.pc = null; this.gen = 0; this.stream = null; this.ended = false;
    this.everConnected = false; this.signalOk = true;
    this.helloTimer = 0; this.graceTimer = 0; this.pendingIce = []; this.remoteSet = false;
    this.retry = null;
  }

  start(stream) {
    this.stream = stream;
    this.signal.onMessage = (m) => this._onMessage(m);
    this.signal.onState = (s) => { if (s === 'lost') this._signalLost(); };
    this.onState('verbinde');
    this._hello();
  }

  _hello() {
    clearInterval(this.helloTimer);
    if (this.ended) return;
    const send = () => this.signal.send({ t: 'hello', id: this.recorderId });
    send();
    this.helloTimer = setInterval(send, HELLO_EVERY_MS);
  }

  async _onMessage(m) {
    if (!m || this.ended) return;
    try {
      if (m.t === 'welcome') { clearInterval(this.helloTimer); await this._offer(); }
      else if (m.t === 'busy') { clearInterval(this.helloTimer); this.ended = true; this._closePc(); this.onBusy(); }
      else if (m.t === 'bye') { this._finish(); this.onEnded('remote'); }
      else if (m.t === 'ctl') this.onControl(m);
      else if (m.t === 'answer' && m.n === this.gen && this.pc) {
        await this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
        this.remoteSet = true;
        for (const c of this.pendingIce.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
      } else if (m.t === 'ice' && m.n === this.gen && this.pc) {
        if (this.remoteSet) await this.pc.addIceCandidate(m.c).catch(() => {}); else this.pendingIce.push(m.c);
      }
    } catch (_) { this._recover(); }
  }

  async _offer() {
    this._closePc();
    const n = ++this.gen;
    const pc = this.pc = new RTCPeerConnection(this.config);
    this.remoteSet = false; this.pendingIce = [];
    for (const t of this.stream.getVideoTracks()) pc.addTrack(t, this.stream);
    tuneSender(pc);
    pc.onicecandidate = (e) => { if (e.candidate && n === this.gen) this.signal.send({ t: 'ice', n, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => this._pcState(n);
    this.onState(this.everConnected ? 'neu' : 'verbinde');
    await pc.setLocalDescription(await pc.createOffer());
    if (n === this.gen) this.signal.send({ t: 'offer', n, sdp: pc.localDescription.sdp });
  }

  _pcState(n) {
    if (n !== this.gen || !this.pc || this.ended) return;
    const s = this.pc.connectionState;
    clearTimeout(this.graceTimer);
    if (s === 'connected') { this.everConnected = true; this.onState('verbunden'); }
    else if (s === 'failed' || s === 'closed') this._recover();
    else if (s === 'disconnected') {
      this.onState('neu');
      this.graceTimer = setTimeout(() => { if (this.pc && this.pc.connectionState !== 'connected') this._recover(); }, DISCONNECT_GRACE_MS);
    }
  }

  // Bildverbindung neu aufbauen, ohne dass der Nutzer etwas tun muss.
  _recover() {
    if (this.ended) return;
    this.onState(this.everConnected ? 'neu' : 'verbinde');
    if (this.signalOk) this._hello();
  }

  _signalLost() {
    if (this.ended || (this.retry && this.retry.running)) return;
    this.signalOk = false;
    clearInterval(this.helloTimer);
    if (!this.pc || this.pc.connectionState !== 'connected') this.onState(this.everConnected ? 'neu' : 'verbinde');
    this.retry = createRetry(() => this.signal.reopen());
    this.retry.start().then((ok) => {
      if (!ok || this.ended) return;
      this.signalOk = true;
      if (!this.pc || this.pc.connectionState !== 'connected') this._hello();
    });
  }

  // Rueckmeldung an das Wiedergabegeraet (z. B. Stand der Aufnahme).
  sendControl(m) { if (!this.ended) this.signal.send(m); }

  async replaceTrack(track) {
    const sender = this.pc && this.pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (sender) await sender.replaceTrack(track);
  }

  // Nur fuer Tests: Bildverbindung hart kappen.
  drop() { this._closePc(); this._recover(); }

  _closePc() {
    clearTimeout(this.graceTimer);
    if (this.pc) { this.pc.onconnectionstatechange = null; this.pc.onicecandidate = null; try { this.pc.close(); } catch (_) {} this.pc = null; }
  }

  _finish() {
    this.ended = true;
    clearInterval(this.helloTimer);
    if (this.retry) this.retry.stop();
    this._closePc();
  }

  end() {
    if (!this.ended) this.signal.send({ t: 'bye' });
    this._finish();
  }
}

export class PlayerLink {
  constructor({ signal, session, config, onStream = () => {}, onState = () => {}, onJoined = () => {}, onEnded = () => {}, onControl = () => {} }) {
    Object.assign(this, { signal, session, config, onStream, onState, onJoined, onEnded, onControl });
    this.pc = null; this.n = 0; this.from = null; this.everConnected = false;
    this.pendingIce = []; this.remoteSet = false; this.ended = false;
  }

  start() {
    this.signal.onMessage = (m, from) => this._onMessage(m, from);
  }

  async _onMessage(m, from) {
    if (!m || this.ended) return;
    if (m.t === 'hello') {
      const r = this.session.tryJoin(m.id);
      if (r !== 'ok') { this.signal.send({ t: r === 'busy' ? 'busy' : 'bye' }, from); return; }
      const first = this.from === null;
      this.from = from;
      this.signal.send({ t: 'welcome' }, from);
      if (first) this.onJoined();
      this.onState(this.everConnected ? 'neu' : 'verbinde');
      return;
    }
    if (from !== this.from) return;
    try {
      if (m.t === 'offer') await this._answer(m);
      else if (m.t === 'ice' && m.n === this.n && this.pc) {
        if (this.remoteSet) await this.pc.addIceCandidate(m.c).catch(() => {}); else this.pendingIce.push(m.c);
      } else if (m.t === 'bye') { this._finish(); this.onEnded('remote'); }
      else if (m.t === 'rec') this.onControl(m);
    } catch (_) { /* naechstes Angebot des Aufnahmegeraets abwarten */ }
  }

  async _answer(m) {
    this._closePc();
    const n = this.n = m.n;
    const pc = this.pc = new RTCPeerConnection(this.config);
    this.remoteSet = false; this.pendingIce = [];
    pc.ontrack = (e) => {
      try { if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0; else if ('playoutDelayHint' in e.receiver) e.receiver.playoutDelayHint = 0; } catch (_) {}
      this.onStream(e.streams[0] || new MediaStream([e.track]));
    };
    pc.onicecandidate = (e) => { if (e.candidate && n === this.n) this.signal.send({ t: 'ice', n, c: e.candidate.toJSON() }, this.from); };
    pc.onconnectionstatechange = () => {
      if (n !== this.n || this.ended) return;
      const s = pc.connectionState;
      if (s === 'connected') { this.everConnected = true; this.onState('verbunden'); }
      else if (s === 'disconnected' || s === 'failed') this.onState('neu');
    };
    this.onState(this.everConnected ? 'neu' : 'verbinde');
    await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    this.remoteSet = true;
    for (const c of this.pendingIce.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    await pc.setLocalDescription(await pc.createAnswer());
    if (n === this.n) this.signal.send({ t: 'answer', n, sdp: pc.localDescription.sdp }, this.from);
  }

  // Befehl an das Aufnahmegeraet (z. B. Aufnahme starten).
  sendControl(m) { if (!this.ended && this.from) this.signal.send(m, this.from); }

  _closePc() {
    if (this.pc) { this.pc.onconnectionstatechange = null; this.pc.ontrack = null; try { this.pc.close(); } catch (_) {} this.pc = null; }
  }

  _finish() {
    this.ended = true;
    this._closePc();
    this.session.end();
    this.signal.close(); // Kurzcode ist ab jetzt ungueltig
  }

  end() {
    if (!this.ended && this.from) this.signal.send({ t: 'bye' }, this.from);
    // Kurz warten, damit die Abmeldung noch hinausgeht, bevor der Kanal schliesst.
    const done = () => this._finish();
    this.ended = true; this._closePc(); this.session.end();
    setTimeout(done, 150);
  }
}
