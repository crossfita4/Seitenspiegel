// Sitzung des Wiedergabegeraets: Kurzcode, Ablauf, Belegung.
export const CODE_TTL_MS = 10 * 60 * 1000;

export function newCode(rand = Math.random, avoid = null) {
  let code;
  do {
    code = String(Math.floor(rand() * 10000)).padStart(4, '0');
  } while (code === avoid);
  return code;
}

export class Session {
  constructor({ now = () => Date.now(), rand = Math.random } = {}) {
    this._now = now;
    this._rand = rand;
    this.state = 'offen'; // offen -> belegt -> beendet
    this.recorderId = null;
    this.code = newCode(rand);
    this.createdAt = now();
  }

  // Neuer Code, z. B. wenn der alte beim Kopplungsdienst schon vergeben ist.
  rotate() {
    if (this.state !== 'offen') return false;
    this.code = newCode(this._rand, this.code);
    this.createdAt = this._now();
    return true;
  }

  // Ein offener Code ohne Beitritt verfaellt nach 10 Minuten.
  rotateIfExpired() {
    if (this.state !== 'offen') return false;
    if (this._now() - this.createdAt < CODE_TTL_MS) return false;
    return this.rotate();
  }

  msUntilExpiry() {
    if (this.state !== 'offen') return Infinity;
    return Math.max(0, CODE_TTL_MS - (this._now() - this.createdAt));
  }

  // Genau ein Aufnahmegeraet pro Sitzung. Dasselbe Geraet darf wiederkommen.
  tryJoin(recorderId) {
    if (this.state === 'beendet') return 'ended';
    if (!recorderId) return 'busy';
    if (this.recorderId === null) {
      this.recorderId = recorderId;
      this.state = 'belegt';
      return 'ok';
    }
    return this.recorderId === recorderId ? 'ok' : 'busy';
  }

  end() {
    this.state = 'beendet';
  }
}
