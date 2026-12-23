import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, newCode, CODE_TTL_MS } from '../../js/session.js';

test('Code ist immer vierstellig', () => {
  for (const r of [0, 0.00001, 0.0042, 0.5, 0.99999]) assert.match(newCode(() => r), /^\d{4}$/);
  for (let i = 0; i < 2000; i++) assert.match(newCode(), /^\d{4}$/);
});
test('Neuer Code unterscheidet sich vom alten', () => {
  const seq = [0.1234, 0.1234, 0.5678];
  let i = 0;
  assert.equal(newCode(() => seq[i++], '1234'), '5678');
});
test('Code verfaellt nach 10 Minuten ohne Beitritt', () => {
  let t = 1000;
  const s = new Session({ now: () => t });
  const first = s.code;
  t += CODE_TTL_MS - 1;
  assert.equal(s.rotateIfExpired(), false);
  assert.equal(s.code, first);
  t += 1;
  assert.equal(s.rotateIfExpired(), true);
  assert.notEqual(s.code, first);
  assert.equal(s.msUntilExpiry(), CODE_TTL_MS);
});
test('Belegte Sitzung verfaellt nicht', () => {
  let t = 0;
  const s = new Session({ now: () => t });
  const code = s.code;
  assert.equal(s.tryJoin('handy-1'), 'ok');
  assert.equal(s.state, 'belegt');
  t += CODE_TTL_MS * 3;
  assert.equal(s.rotateIfExpired(), false);
  assert.equal(s.code, code);
});
test('Zweites Aufnahmegeraet wird abgelehnt, dasselbe darf wiederkommen', () => {
  const s = new Session();
  assert.equal(s.tryJoin('handy-1'), 'ok');
  assert.equal(s.tryJoin('handy-2'), 'busy');
  assert.equal(s.tryJoin('handy-1'), 'ok');
  assert.equal(s.tryJoin(''), 'busy');
});
test('Nach dem Beenden ist kein Beitritt mehr moeglich', () => {
  const s = new Session();
  s.tryJoin('handy-1');
  s.end();
  assert.equal(s.state, 'beendet');
  assert.equal(s.tryJoin('handy-1'), 'ended');
  assert.equal(s.tryJoin('handy-3'), 'ended');
});
