// Zeitleiste der zuletzt aufgenommenen Bilder. Jeder Eintrag traegt seine
// Aufnahmezeit `t` (ms), eine laufende Nummer `seq` und das Kennzeichen `key`
// (Schluesselbild: ab hier kann die Wiedergabe einsetzen).
export class Timeline {
  constructor() {
    this.items = [];
    this.nextSeq = 0;
    this.frozen = false; // eingefroren: nichts kommt dazu, nichts faellt heraus
  }
  get length() { return this.items.length; }

  push(entry) {
    if (this.frozen) return null;
    entry.seq = this.nextSeq++;
    this.items.push(entry);
    return entry;
  }

  // Entfernt Eintraege, die aelter als `t` sind, und gibt sie zurueck.
  trimBefore(t) {
    if (this.frozen) return [];
    let n = 0;
    while (n < this.items.length && this.items[n].t < t) n++;
    return n ? this.items.splice(0, n) : [];
  }

  range() {
    if (!this.items.length) return null;
    return { start: this.items[0].t, end: this.items[this.items.length - 1].t };
  }

  // Letzter Eintrag mit t <= Zeitpunkt (binaere Suche); -1, wenn keiner.
  indexAtOrBefore(t) {
    let lo = 0, hi = this.items.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  keyIndexAtOrBefore(idx) {
    for (let i = Math.min(idx, this.items.length - 1); i >= 0; i--) if (this.items[i].key) return i;
    return -1;
  }

  firstKeyIndexFrom(idx) {
    for (let i = Math.max(0, idx); i < this.items.length; i++) if (this.items[i].key) return i;
    return -1;
  }

  indexOfSeq(seq) {
    if (!this.items.length) return -1;
    const i = seq - this.items[0].seq;
    return i >= 0 && i < this.items.length ? i : -1;
  }

  // Abschnitt ab dem Zeitpunkt tStart bis zum Ende, beginnend bei einem
  // Schluesselbild. preferEarlier: lieber etwas frueher anfangen (Rueckblick)
  // statt spaeter (Start einer Aufnahme).
  sliceFrom(tStart, { preferEarlier = true } = {}) {
    if (!this.items.length) return [];
    let idx = this.indexAtOrBefore(tStart);
    if (idx < 0) idx = 0;
    else if (this.items[idx].t < tStart && idx < this.items.length - 1) idx += preferEarlier ? 0 : 1;
    let k = preferEarlier ? this.keyIndexAtOrBefore(idx) : -1;
    if (k < 0) k = this.firstKeyIndexFrom(idx);
    return k < 0 ? [] : this.items.slice(k);
  }

  clear() {
    const all = this.items;
    this.items = [];
    return all;
  }
}
