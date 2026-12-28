// Onaylı form şeması: formlar.mjs (onay), paket.mjs (yayın) ve test kullanır. Panel tarafındaki aynı kurallar: src/formlar.js gecerli(); alıcı: yayin/katki/sunucu.py
const TURLER = ['no', 'ad', 'kitapcik', 'cevap', 'tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'];
const sayi = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b, tam = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const metin = (v, n) => typeof v === 'string' && v.trim() !== '' && v.length <= n && /^[\p{L}\p{N}_ .,()/'+&:-]+$/u.test(v) && !/\d{7,}/.test(v);
const duz = (v, d) => {
  if (typeof v === 'string') return v.length <= 120 && !/[\u0000-\u001f<>]/.test(v);
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'boolean') return true;
  if (d < 3 && Array.isArray(v)) return v.length <= 16 && v.every((x) => duz(x, d + 1));
  if (d < 3 && v && typeof v === 'object') { const k = Object.keys(v); return k.length <= 8 && k.every((a) => /^[A-Za-z0-9_]{1,24}$/.test(a) && duz(v[a], d + 1)); }
  return false;
};
function alan(a, w, h) {
  if (!a || typeof a !== 'object' || !TURLER.includes(a.tur) || !tam(a.satir, 1, 100) || !tam(a.sutun, 1, 100) || !metin(a.ad == null ? a.tur : a.ad, 40)) return false;
  if (!['x0', 'x1'].every((k) => sayi(a[k], -200, w + 200)) || !['y0', 'y1'].every((k) => sayi(a[k], -200, h + 200)) || !['r', 'rw', 'rh'].every((k) => sayi(a[k] == null ? a.r : a[k], 2, 80))) return false;
  if (a.ters != null && typeof a.ters !== 'boolean') return false;
  if (a.ilk != null && !tam(a.ilk, 0, 9)) return false;
  return a.kose == null || (Array.isArray(a.kose) && a.kose.length === 4 && a.kose.every((p) => Array.isArray(p) && p.length === 2 && sayi(p[0], -200, w + 200) && sayi(p[1], -200, h + 200)));
}
// j: depodaki formlar/<id>.json içeriği → hata metni | null
export function gecerliForm(j, id) {
  if (!j || j.nsrFormlar !== 1 || j.id !== id || !/^[a-z0-9-]{3,40}$/.test(id)) return 'kimlik';
  if (!metin(j.ad, 60) || !tam(j.surum, 1, 9999) || !tam(j.w, 300, 4000) || !tam(j.h, 300, 6000)) return 'ad, sürüm ya da ölçü';
  if (typeof j.ref !== 'string' || j.ref.length > 1200000 || !j.ref.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(j.ref)) return 'resim';
  if (!Array.isArray(j.alanlar) || !j.alanlar.length || j.alanlar.length > 40 || !j.alanlar.every((a) => alan(a, j.w, j.h))) return 'alanlar';
  if (!j.alanlar.some((a) => a.tur === 'cevap') || j.alanlar.reduce((t, a) => t + a.satir * a.sutun, 0) > 8000) return 'alanlar';
  if (j.qr != null && !duz(j.qr, 0)) return 'qr';
  return null;
}
export { TURLER };
