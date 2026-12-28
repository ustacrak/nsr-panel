// Onaylı form şeması ve yayın paketi: bozuk form yayına girmez, özet tutar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gecerliForm, metin } from '../yayin/form-sema.mjs';

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 1)]).toString('base64');
const alan = (e = {}) => ({ tur: 'cevap', ad: 'Türkçe', satir: 40, sutun: 5, x0: 500, y0: 600, x1: 600, y1: 1600, r: 9, rw: 9, rh: 9, ...e });
const form = (e = {}) => ({ nsrFormlar: 1, id: 'k-abc123', ad: 'X Yayınları TYT', surum: 1, w: 1200, h: 1700, ref: jpeg, alanlar: [alan(), alan({ tur: 'no', ad: 'no', satir: 10, sutun: 6 })], ...e });

test('geçerli form kabul edilir', () => assert.equal(gecerliForm(form(), 'k-abc123'), null));
test('kimlik dosya adıyla uyuşmalı', () => assert.ok(gecerliForm(form(), 'k-baska')));
for (const [ad, e] of Object.entries({
  'ad etiketli': { ad: '<img src=x>' }, 'ad kimlik numarası': { ad: 'Okul 12345678' }, 'ad boş': { ad: ' ' }, 'ad uzun': { ad: 'a'.repeat(61) },
  'ölçü': { w: 10 }, 'resim JPEG değil': { ref: Buffer.from('<script>').toString('base64') }, 'resim base64 değil': { ref: '/9j/ !!' }, 'sürüm': { surum: 0 },
  'alan türü': { alanlar: [alan({ tur: 'kasa' })] }, 'satır': { alanlar: [alan({ satir: 101 })] }, 'sayı metin': { alanlar: [alan({ x0: '5' })] }, 'sonsuz': { alanlar: [alan({ x0: Infinity })] },
  'cevap yok': { alanlar: [alan({ tur: 'no', ad: 'no' })] }, 'alan yok': { alanlar: [] }, 'qr derin': { qr: [[[[1]]]] }, 'ters bool değil': { alanlar: [alan({ ters: 1 })] },
})) test('bozuk form reddedilir: ' + ad, () => assert.ok(gecerliForm(form(e), 'k-abc123')));
test('qr kalıbı sınırlı serbest', () => { assert.equal(gecerliForm(form({ qr: { kalip: 'a1', x: [1, 2] } }), 'k-abc123'), null); assert.ok(gecerliForm(form({ qr: { 'k e y': 1 } }), 'k-abc123')); });
test('metin: harf, rakam, bazı noktalama', () => { assert.ok(metin('Edebiyat - Sosyal 1', 40)); assert.ok(metin("İnkılap Tarihi (T.C.)", 40)); assert.ok(!metin('a;b', 40)); assert.ok(!metin('', 40)); });

test('paket: onaylı formlar dizine girer, bozuk olan atlanır, özet tutar', () => {
  const d = mkdtempSync(join(tmpdir(), 'nsr-paket-')), fk = join(d, 'formlar'); mkdirSync(fk);
  writeFileSync(join(fk, 'k-abc123.json'), JSON.stringify(form())); writeFileSync(join(fk, 'k-bozuk1.json'), JSON.stringify(form({ id: 'k-bozuk1', alanlar: [] }))); writeFileSync(join(fk, 'k-yanlis.json'), JSON.stringify(form({ id: 'k-baska' }))); writeFileSync(join(fk, 'k-json.json'), '{');
  const r = spawnSync('node', [new URL('../yayin/paket.mjs', import.meta.url).pathname], { env: { ...process.env, NSR_FORMLAR_KLASOR: fk }, encoding: 'utf8' });
  const dist = new URL('../dist/guncelleme/', import.meta.url).pathname;
  if (!existsSync(new URL('../dist/NSR-Panel/NSR Panel.html', import.meta.url))) { rmSync(d, { recursive: true }); return; } // derlenmemişse paket çalışmaz
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(readFileSync(dist + 'formlar.json', 'utf8'));
  assert.deepEqual(j.formlar.map((x) => x.id), ['k-abc123']);
  const b = readFileSync(dist + j.formlar[0].yol); assert.equal(j.formlar[0].sha256, createHash('sha256').update(b).digest('hex')); assert.equal(j.formlar[0].boyut, b.length);
  assert.ok(/atlandı/.test(r.stderr)); rmSync(d, { recursive: true });
});
