import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';
import '../src/sablon.js';
const S = globalThis.Sablon;
// 900x700 beyaz sayfa, 10 soru × 5 şık halka; dolu: [soru, şık]
function sayfa(dolu) {
  const w = 900, h = 700, g = new Uint8Array(w * h).fill(250);
  const daire = (cx, cy, r, ic, v) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d <= r && d >= ic) g[(cy + y) * w + cx + x] = v; } };
  for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) daire(200 + j * 40, 150 + i * 36, 12, 10, 170);
  for (const [i, j] of dolu) daire(200 + j * 40, 150 + i * 36, 11, 0, 60);
  return { g, w, h };
}
test('ızgara dolu formda da bulunur; formun kendisi doğru okunur', () => {
  const im = sayfa([[0, 0], [1, 4], [3, 2], [3, 3], [9, 1]]), z = S.izgaraBul(im, 170, 125, 230, 370);
  assert.deepEqual([z.satir, z.sutun], [10, 5]);
  assert.ok(Math.abs(z.x0 - 200) < 1.5 && Math.abs(z.y1 - (150 + 9 * 36)) < 1.5);
  const F = S.yukle({ alanlar: [{ tur: 'cevap', ad: 'X', ...z }] }, im), r = S.oku(F, S.kendisi(im));
  assert.deepEqual(r.cevaplar, ['AE *     B']);
  assert.deepEqual(S.form(F.sablon), { sik: 5, bolumler: [{ ad: 'X', soru: 10 }] });
});
test('aynı adlı iki sütun tek ders sayılır; boş yerde ızgara yok', () => {
  const im = sayfa([]), z = S.izgaraBul(im, 170, 125, 230, 370);
  assert.deepEqual(S.form({ alanlar: [{ tur: 'cevap', ad: 'T', ...z }, { tur: 'cevap', ad: 'T', ...z }] }).bolumler, [{ ad: 'T', soru: 20 }]);
  assert.equal(S.izgaraBul(im, 500, 500, 200, 150), null);
});
