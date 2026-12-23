// Schnittstelle fuer die Kopplung (Signalisierung). Jede Umsetzung bietet:
//   open(code, rolle)   verbindet; wirft Fehler mit reason
//                       'code-taken' | 'not-found' | 'network'
//   send(nachricht, an) schickt eine Nachricht (an: nur beim Wiedergabegeraet)
//   onMessage(n, von)   wird fuer jede empfangene Nachricht aufgerufen
//   onState('lost')     Kopplungskanal ist weg
//   reopen()            Kanal nach einem Abbruch wieder aufbauen
//   close()
// So laesst sich der Dienst spaeter austauschen, ohne den Rest anzufassen.
import { createLocalSignal } from './local.js';
import { createPeerJsSignal } from './peerjs.js';

export function createSignal(kind, opts = {}) {
  return kind === 'local' ? createLocalSignal(opts) : createPeerJsSignal(opts);
}
