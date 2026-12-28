#!/usr/bin/env node
// Başka okullardan gelen yeni optik formlarını inceleme ve onaylama. Gelen form kendiliğinden yayımlanmaz; yalnız burada onaylananlar formlar/<id>.json olur.
//   node yayin/formlar.mjs listele [--hepsi]            bekleyenler (alıcıdan çekilir)
//   node yayin/formlar.mjs goster <kod>                 temiz resim + bölüm kutuları: HTML (ve temiz JPEG) üretir, yolunu yazar
//   node yayin/formlar.mjs onayla <kod> "Form adı" [--id <varolan-id>]   formlar/<id>.json yazar (--id: varolan formun yeni sürümü)
//   node yayin/formlar.mjs reddet <kod>                 yerel deftere yazar; alıcıdaki klasörü SİLMEZ, silme komutunu yazar
//   node yayin/formlar.mjs al                           inceleme sayfasında (yonetim.py) onaylanmış ama depoya alınmamış formları formlar/<id>.json olarak alır (ağdan yalnız okur)
// Sonra: node derle.mjs && node yayin/paket.mjs, dist/guncelleme/ içeriğini "yayin" dalına koy.
// Kaynak: KATKI_KLASOR verilmişse yerel klasör (deneme); yoksa ssh ile okunur (yalnız okuma: ssh $NSR_SSH, $NSR_KATKI_YOL klasörü, tar ile çekilir).
//   NSR_SSH (varsayılan: server)  NSR_KATKI_YOL (alıcının veri klasörü, Pi'de)  NSR_FORMLAR_KLASOR (varsayılan: <depo>/formlar)  NSR_CIKTI (önizleme klasörü)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gecerliForm, metin } from './form-sema.mjs';
const kok = new URL('../', import.meta.url).pathname, formKlasor = (process.env.NSR_FORMLAR_KLASOR || kok + 'formlar').replace(/\/*$/, '/'), defterYol = process.env.NSR_DEFTER || kok + 'yayin/formlar-defter.json';
const SSH = process.env.NSR_SSH || 'server', YOL = process.env.NSR_KATKI_YOL || 'nsr-katki/veri';
const dur = (m) => { console.error(m); process.exit(1); };
const defter = () => (existsSync(defterYol) ? JSON.parse(readFileSync(defterYol, 'utf8')) : { onayli: {}, reddedilen: [] });
const defterYaz = (d) => writeFileSync(defterYol, JSON.stringify(d, null, 1) + '\n');
const kodMu = (k) => /^[A-Z0-9]{8}$/.test(k || '');

// İnceleme sayfasının kararı (yonetim.py yazar): {durum: onaylandi|reddedildi, ad?} ya da null
const kararOku = (yol) => { try { const k = JSON.parse(readFileSync(yol, 'utf8')); return ['onaylandi', 'reddedildi'].includes(k.durum) ? k : null; } catch (_) { return null; } };

// Bekleyenleri {kod → {klasor, j (form.json), ref (Buffer)}} olarak getirir. Alıcıda hiçbir şey değişmez.
function cek() {
  let dizin = process.env.KATKI_KLASOR;
  if (!dizin) {
    dizin = mkdtempSync(join(tmpdir(), 'nsr-formlar-')); process.on('exit', () => rmSync(dizin, { recursive: true, force: true }));
    const komut = 'cd ' + JSON.stringify(YOL) + ' && ls -d form_* 2>/dev/null | xargs -r tar -cf -';
    let tar; try { tar = execFileSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', SSH, komut], { maxBuffer: 1 << 29 }); } catch (e) { dur('Alıcıya bağlanılamadı (ssh ' + SSH + '): ' + e.message.split('\n')[0]); }
    if (tar.length) execFileSync('tar', ['-xf', '-', '-C', dizin], { input: tar });
  }
  const m = new Map();
  for (const a of existsSync(dizin) ? readdirSync(dizin).filter((x) => /^form_\d{4}-\d\d-\d\d_[A-Z0-9]{8}$/.test(x)).sort() : []) {
    try { const j = JSON.parse(readFileSync(join(dizin, a, 'form.json'), 'utf8')), ref = readFileSync(join(dizin, a, 'ref.jpg')); if (kodMu(j.kod)) m.set(j.kod, { klasor: a, j, ref, karar: kararOku(join(dizin, a, 'karar.json')) }); } catch (_) { /* yarım ya da bozuk klasör: listede yok */ }
  }
  return m;
}
const bul = (m, kod) => m.get(kod) || dur('Böyle bir bekleyen form yok: ' + kod);
const html = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const RENK = { no: '#1d4ed8', ad: '#7e22ce', kitapcik: '#be185d', cevap: '#14655b', tc: '#0e7490', sinif: '#4d7c0f', sube: '#4d7c0f', alan: '#92400e', oturum: '#92400e', grup: '#0e7490' };
const kutu = (a) => { const X = [a.x0, a.x1, ...(a.kose || []).map((k) => k[0])], Y = [a.y0, a.y1, ...(a.kose || []).map((k) => k[1])], p = a.r * 1.8; return [Math.min(...X) - p, Math.min(...Y) - p, Math.max(...X) - Math.min(...X) + 2 * p, Math.max(...Y) - Math.min(...Y) + 2 * p]; };

function goster(kod) {
  const { j, ref } = bul(cek(), kod), cikti = process.env.NSR_CIKTI || mkdtempSync(join(tmpdir(), 'nsr-onizleme-')); mkdirSync(cikti, { recursive: true });
  const taslak = { nsrFormlar: 1, id: 'x-' + kod.toLowerCase(), ad: j.ad, surum: 1, w: j.w, h: j.h, ref: ref.toString('base64'), alanlar: j.alanlar, qr: j.qr }, hata = gecerliForm(taslak, taslak.id);
  const kutular = j.alanlar.map((a) => { const [x, y, w, h] = kutu(a), r = RENK[a.tur] || '#666', e = a.tur === 'cevap' ? a.ad : a.tur;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${r}" fill-opacity=".10" stroke="${r}" stroke-width="3"/><text x="${(x + 4).toFixed(1)}" y="${(y - 6).toFixed(1)}" font-size="22" font-weight="700" fill="${r}">${html(e)}</text>`; }).join('');
  const satirlar = j.alanlar.map((a) => `<tr><td>${html(a.tur)}</td><td>${html(a.ad)}</td><td>${a.satir} × ${a.sutun}</td></tr>`).join('');
  writeFileSync(join(cikti, kod + '-temiz.jpg'), ref);
  const dosya = join(cikti, kod + '.html');
  writeFileSync(dosya, `<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Form ${html(kod)}</title>
<style>body{font:15px system-ui,sans-serif;margin:16px;color:#1a2421}h1{font-size:20px}.k{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:3px 8px;text-align:left}.u{background:#fcf3e6;border:1px solid #dfbd94;padding:8px 12px;border-radius:6px;max-width:560px}svg{max-width:min(100%,720px);height:auto;border:1px solid #bbb;background:#fff}</style>
<h1>${html(j.ad)} <small>(${html(kod)})</small></h1>
<p>${j.w} × ${j.h} · ${j.alanlar.length} bölüm · panel ${html(j.surum)} · tekrar gönderilme: ${j.tekrar || 1} · ${html(j.tarih || '')}${j.qr != null ? ' · qr kalıbı var' : ''}</p>
${hata ? `<p class="u">ŞEMA HATASI: ${html(hata)} — onaylanamaz.</p>` : ''}
<p class="u"><b>Onaylamadan önce bak:</b> resimde öğrenci adı, numarası, imza ya da okul adı var mı? Form adı bir okulu ya da kişiyi gösteriyor mu? Bölüm kutuları yuvarlakların üstüne oturuyor mu?</p>
<div class="k"><svg viewBox="0 0 ${j.w} ${j.h}"><image href="data:image/jpeg;base64,${ref.toString('base64')}" width="${j.w}" height="${j.h}"/>${kutular}</svg>
<table><tr><th>tür</th><th>ad</th><th>satır × sütun</th></tr>${satirlar}</table></div></html>\n`);
  console.log(dosya + (hata ? '\nUYARI: şema hatası: ' + hata : ''));
}

// Onaylanan formu formlar/<id>.json yapar (şemaya uyar), deftere yazar → {yol, surum} | {hata}
function depoyaYaz(kod, j, ref, ad, eskiId) {
  const id = eskiId || 'k-' + createHash('sha256').update(ref).digest('hex').slice(0, 10), yol = formKlasor + id + '.json';
  let surum = 1; if (existsSync(yol)) { if (!eskiId) return { hata: 'Bu resim zaten onaylı: ' + id, var: id }; surum = JSON.parse(readFileSync(yol, 'utf8')).surum + 1; } else if (eskiId) return { hata: 'Böyle bir onaylı form yok: ' + eskiId };
  const o = { nsrFormlar: 1, id, ad, surum, onay: new Date().toISOString().slice(0, 10), w: j.w, h: j.h, ref: ref.toString('base64'), alanlar: j.alanlar }; if (j.qr != null) o.qr = j.qr;
  const hata = gecerliForm(o, id); if (hata) return { hata: 'Form şemaya uymuyor (' + hata + '), onaylanmadı.' };
  mkdirSync(formKlasor, { recursive: true }); writeFileSync(yol, JSON.stringify(o)); const d = defter(); d.onayli[kod] = id; d.reddedilen = d.reddedilen.filter((x) => x !== kod); defterYaz(d);
  return { yol, surum };
}

const [, , komut, ...a] = process.argv, bayrak = (n) => { const i = a.indexOf(n); return i < 0 ? null : a.splice(i, 2)[1]; }, var_ = (n) => { const i = a.indexOf(n); if (i < 0) return false; a.splice(i, 1); return true; };
if (komut === 'listele') {
  const hepsi = var_('--hepsi'), d = defter(), m = cek(); let n = 0;
  for (const [kod, { j, karar }] of m) {
    const onay = d.onayli[kod], red = d.reddedilen.includes(kod) || (karar && karar.durum === 'reddedildi' && !onay); if ((onay || red) && !hepsi) continue; n++;
    console.log(`${kod}  ${j.tarih || ''}  ${(j.ad || '').padEnd(28)} ${j.w}x${j.h}  ${String(j.alanlar.length).padStart(2)} bölüm  tekrar ${j.tekrar || 1}  ${onay ? 'ONAYLI ' + onay : red ? 'reddedildi' : karar ? 'sayfada ONAYLANDI (al ile alınır)' : 'bekliyor'}`);
  }
  console.log(n ? n + ' form.' : 'Bekleyen form yok.');
} else if (komut === 'goster' && kodMu(a[0])) goster(a[0]);
else if (komut === 'onayla' && kodMu(a[0])) {
  const eskiId = bayrak('--id'), ad = (a[1] || '').trim(); if (!metin(ad, 60)) dur('Form adı gerekli (en çok 60 karakter, harf/rakam/noktalama; okul ya da kişi adı yazma). Örnek: onayla ' + a[0] + ' "X Yayınları TYT"');
  const { j, ref } = bul(cek(), a[0]), r = depoyaYaz(a[0], j, ref, ad, eskiId); if (r.hata) dur(r.hata);
  console.log('Onaylandı: ' + r.yol + ' (sürüm ' + r.surum + ')\nYayınlamak için: node derle.mjs && node yayin/paket.mjs, sonra dist/guncelleme/ içeriğini "yayin" dalına koy.');
} else if (komut === 'al') {
  const d = defter(); let n = 0, hata = 0;
  for (const [kod, { j, ref, karar }] of cek()) {
    if (!karar || karar.durum !== 'onaylandi' || d.onayli[kod]) continue;
    const ad = (karar.ad || j.ad || '').trim(); if (!metin(ad, 60)) { console.error('Atlandı ' + kod + ': form adı uygun değil.'); hata++; continue; }
    const r = depoyaYaz(kod, j, ref, ad);
    if (r.var) { const dd = defter(); dd.onayli[kod] = r.var; defterYaz(dd); console.log('Zaten depoda: ' + kod + ' (' + r.var + ')'); continue; }
    if (r.hata) { console.error('Atlandı ' + kod + ': ' + r.hata); hata++; continue; }
    n++; console.log('Alındı: ' + r.yol + ' (' + ad + ')');
  }
  console.log(n ? n + ' form alındı. Yayınlamak için: node derle.mjs && node yayin/paket.mjs, sonra dist/guncelleme/ içeriğini "yayin" dalına koy.' : 'Sayfada onaylanmış yeni form yok.'); if (hata) process.exit(1);
} else if (komut === 'reddet' && kodMu(a[0])) {
  bul(cek(), a[0]); const d = defter(); if (!d.reddedilen.includes(a[0])) d.reddedilen.push(a[0]); delete d.onayli[a[0]]; defterYaz(d);
  console.log('Reddedildi (yerel defter). Alıcıdaki klasör silinmedi; istersen elle: ssh ' + SSH + ' \'rm -r ' + YOL + '/form_*_' + a[0] + '\'');
} else dur(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n').replace(/^\/\/ ?/gm, ''));
