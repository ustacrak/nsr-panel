/* Excel/CSV okuyucu: SheetJS (src/kitaplik) üstüne ince katman. Klasik betik; globalThis.ExcelOku.
   oku(uint8) -> [{ad, satirlar: string[][]}]  (satirlar[i] = Excel'deki i+1. satır, sütun A'dan başlar) */
(function () {
  'use strict';

  const HATA_PAROLA = "Bu Excel dosyası parolalı. Excel'de açıp parolayı kaldır (Dosya > Bilgi > Çalışma Kitabını Koru), kaydet ve yeniden dene.";
  const HATA_BOZUK = "Dosya okunamadı; bozuk ya da Excel dosyası olmayabilir. Excel'de açıp \"Farklı Kaydet\" ile .xlsx olarak yeniden kaydet.";
  const HATA_BOS = 'Dosya boş. Excel dosyasına öğrencileri yazıp kaydet.';
  const SATIR_SINIRI = 200000;

  function kitaplik() {
    const X = globalThis.XLSX;
    if (!X || !X.read) throw new Error('Excel kitaplığı yüklenemedi. Sayfayı yenile.');
    return X;
  }

  function temizle(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\u00a0/g, ' ').trim();
  }

  // ---------- Metin çözme ----------
  function metneCevir(b) {
    if (b.length >= 3 && b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return new TextDecoder('utf-8').decode(b.subarray(3));
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
    // HTML'de charset bildirimi
    const bas = Array.from(b.subarray(0, 2048), (x) => String.fromCharCode(x)).join('');
    const m = /charset\s*=\s*["']?\s*([A-Za-z0-9_\-]+)/i.exec(bas);
    if (m) {
      try { return new TextDecoder(m[1].toLowerCase() === 'iso-8859-9' ? 'windows-1254' : m[1]).decode(b); } catch (e) { /* bilinmeyen ad */ }
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
    catch (e) { return new TextDecoder('windows-1254').decode(b); }
  }

  function csvAyristir(metin) {
    const ilk = metin.split(/\r?\n/).slice(0, 8).join('\n');
    const say = (c) => ilk.split(c).length - 1;
    let ayrac = ',';
    if (say('\t') > 0 && say('\t') >= say(';')) ayrac = '\t';
    else if (say(';') >= say(',') && say(';') > 0) ayrac = ';';
    const satirlar = [];
    let satir = [], h = '', tirnakta = false;
    const bitir = () => { satir.push(temizle(h.replace(/\s+/g, ' '))); h = ''; };
    for (let i = 0; i < metin.length; i++) {
      const c = metin[i];
      if (tirnakta) {
        if (c === '"') { if (metin[i + 1] === '"') { h += '"'; i++; } else tirnakta = false; }
        else h += c;
      } else if (c === '"' && h.trim() === '') tirnakta = true;
      else if (c === ayrac) bitir();
      else if (c === '\n') { bitir(); satirlar.push(satir); satir = []; }
      else if (c !== '\r') h += c;
    }
    bitir(); satirlar.push(satir);
    return satirlar;
  }

  // ---------- Hücre metni ----------
  function hucreMetni(c) {
    if (!c) return '';
    switch (c.t) {
      case 'n':
        if (typeof c.z === 'string' && /^0+$/.test(c.z) && c.w != null) return temizle(c.w); // 00123 biçimi
        return temizle(String(c.v));
      case 'd': return temizle(c.w != null ? c.w : (c.v instanceof Date ? c.v.toISOString().slice(0, 10) : c.v));
      case 'b': return c.v ? 'DOĞRU' : 'YANLIŞ';
      case 'e': return '';
      default: return temizle(c.w != null && c.t !== 's' && c.t !== 'str' ? c.w : c.v);
    }
  }

  function sayfaSatirlari(X, ws) {
    const hucre = {};
    let enR = -1, enC = -1;
    for (const anahtar of Object.keys(ws)) {
      if (anahtar.charCodeAt(0) === 33) continue; // '!'
      const m = X.utils.decode_cell(anahtar);
      const t = hucreMetni(ws[anahtar]);
      if (t === '') continue;
      if (m.r >= SATIR_SINIRI) continue;
      hucre[m.r + ',' + m.c] = t;
      if (m.r > enR) enR = m.r;
      if (m.c > enC) enC = m.c;
    }
    // alt alta birleşik hücreler: değer birleşik bölgenin her satırına yayılır
    for (const b of ws['!merges'] || []) {
      if (b.e.r <= b.s.r) continue;
      const t = hucre[b.s.r + ',' + b.s.c];
      if (t === undefined) continue;
      for (let r = b.s.r; r <= Math.min(b.e.r, SATIR_SINIRI - 1); r++) {
        for (let c = b.s.c; c <= b.e.c; c++) {
          if (hucre[r + ',' + c] === undefined) hucre[r + ',' + c] = t;
          if (r > enR) enR = r;
          if (c > enC) enC = c;
        }
      }
    }
    const satirlar = [];
    for (let r = 0; r <= enR; r++) {
      const s = new Array(enC + 1);
      for (let c = 0; c <= enC; c++) { const t = hucre[r + ',' + c]; s[c] = t === undefined ? '' : t; }
      satirlar.push(s);
    }
    return satirlar;
  }

  function parolaliMi(b) {
    // şifreli .xlsx: OLE kabı içinde UTF-16 "EncryptedPackage"
    if (!(b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0)) return false;
    const ara = 'EncryptedPackage';
    outer: for (let i = 0; i + ara.length * 2 <= b.length; i++) {
      if (b[i] !== 69) continue;
      for (let k = 0; k < ara.length; k++) {
        if (b[i + 2 * k] !== ara.charCodeAt(k) || b[i + 2 * k + 1] !== 0) continue outer;
      }
      return true;
    }
    return false;
  }

  function icerir(b, ara) {
    const n = ara.length;
    outer: for (let i = 0; i + n <= b.length; i++) {
      if (b[i] !== ara.charCodeAt(0)) continue;
      for (let k = 1; k < n; k++) if (b[i + k] !== ara.charCodeAt(k)) continue outer;
      return true;
    }
    return false;
  }

  function oku(girdi) {
    const b = girdi instanceof Uint8Array ? girdi : new Uint8Array(girdi || 0);
    if (!b.length) throw new Error(HATA_BOS);
    const X = kitaplik();
    const zip = b[0] === 0x50 && b[1] === 0x4B;
    const ole = b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
    if (parolaliMi(b)) throw new Error(HATA_PAROLA);
    if (zip && !icerir(b, 'xl/workbook')) throw new Error(HATA_BOZUK);
    let wb;
    try {
      if (zip || ole) {
        wb = X.read(b, { type: 'array', cellNF: true, cellDates: true, WTF: false });
      } else {
        const metin = metneCevir(b);
        const bas = metin.slice(0, 4096).toLowerCase();
        if (/<\s*(table|html|workbook)/.test(bas) || /<\?xml/.test(bas)) {
          wb = X.read(metin, { type: 'string', raw: true, cellNF: true });
        } else {
          if (/[\u0000]/.test(metin.slice(0, 2000))) throw new Error(HATA_BOZUK);
          return [{ ad: 'Sayfa1', satirlar: kirp(csvAyristir(metin)) }];
        }
      }
    } catch (e) {
      const m = String(e && e.message || e);
      if (/password|encrypt|protect/i.test(m)) throw new Error(HATA_PAROLA);
      if (e && /Excel dosyası|Dosya boş/.test(m)) throw e;
      throw new Error(HATA_BOZUK);
    }
    const gizli = (wb.Workbook && wb.Workbook.Sheets) || [];
    const sonuc = [];
    wb.SheetNames.forEach((ad, i) => {
      if (gizli[i] && gizli[i].Hidden > 0) return;
      const ws = wb.Sheets[ad];
      if (!ws) return;
      sonuc.push({ ad, satirlar: sayfaSatirlari(X, ws) });
    });
    return sonuc;
  }

  function kirp(satirlar) {
    while (satirlar.length && satirlar[satirlar.length - 1].every((x) => !x)) satirlar.pop();
    const nc = satirlar.reduce((m, r) => Math.max(m, r.length), 0);
    return satirlar.map((r) => { const y = r.slice(); while (y.length < nc) y.push(''); return y; });
  }

  globalThis.ExcelOku = { oku };
})();
