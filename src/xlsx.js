/* Minimal xlsx yazıcı: sıkıştırmasız zip + CRC32, inlineStr. Klasik betik; globalThis.Xlsx. */
(function () {
  'use strict';

  const kodlayici = new TextEncoder();

  // ---------- CRC32 ----------
  let crcTablo = null;
  function crc32(bayt) {
    if (!crcTablo) {
      crcTablo = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTablo[n] = c >>> 0;
      }
    }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bayt.length; i++) c = crcTablo[(c ^ bayt[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // ---------- Zip (store) ----------
  function zipYap(dosyalar) {
    const parcalar = [], merkez = [];
    let kayma = 0;
    for (const d of dosyalar) {
      const ad = kodlayici.encode(d.ad);
      const veri = d.veri;
      const crc = crc32(veri);
      const yerel = new Uint8Array(30 + ad.length);
      const v = new DataView(yerel.buffer);
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(6, 0x0800, true);      // UTF-8 ad
      v.setUint16(8, 0, true);           // store
      v.setUint16(10, 0, true);
      v.setUint16(12, 0x21, true);       // 1980-01-01
      v.setUint32(14, crc, true);
      v.setUint32(18, veri.length, true);
      v.setUint32(22, veri.length, true);
      v.setUint16(26, ad.length, true);
      v.setUint16(28, 0, true);
      yerel.set(ad, 30);
      const m = new Uint8Array(46 + ad.length);
      const w = new DataView(m.buffer);
      w.setUint32(0, 0x02014b50, true);
      w.setUint16(4, 20, true);
      w.setUint16(6, 20, true);
      w.setUint16(8, 0x0800, true);
      w.setUint16(10, 0, true);
      w.setUint16(12, 0, true);
      w.setUint16(14, 0x21, true);
      w.setUint32(16, crc, true);
      w.setUint32(20, veri.length, true);
      w.setUint32(24, veri.length, true);
      w.setUint16(28, ad.length, true);
      w.setUint32(42, kayma, true);
      m.set(ad, 46);
      parcalar.push(yerel, veri);
      merkez.push(m);
      kayma += yerel.length + veri.length;
    }
    let merkezBoy = 0;
    for (const m of merkez) merkezBoy += m.length;
    const son = new Uint8Array(22);
    const s = new DataView(son.buffer);
    s.setUint32(0, 0x06054b50, true);
    s.setUint16(8, dosyalar.length, true);
    s.setUint16(10, dosyalar.length, true);
    s.setUint32(12, merkezBoy, true);
    s.setUint32(16, kayma, true);
    const hepsi = parcalar.concat(merkez, [son]);
    let toplam = 0;
    for (const p of hepsi) toplam += p.length;
    const cikti = new Uint8Array(toplam);
    let o = 0;
    for (const p of hepsi) { cikti.set(p, o); o += p.length; }
    return cikti;
  }

  // ---------- XML ----------
  const GECERSIZ = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
  function xmlKacis(s) {
    return String(s).replace(GECERSIZ, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function sutunHarf(i) {
    let s = '';
    for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }

  function sayfaAdlari(sayfalar) {
    const kullanilan = new Set(), adlar = [];
    for (const sf of sayfalar) {
      let ad = String(sf.ad == null ? '' : sf.ad).replace(GECERSIZ, '').replace(/[\\\/?*\[\]:]/g, '-').trim().replace(/^'+|'+$/g, '');
      if (!ad) ad = 'Sayfa';
      ad = Array.from(ad).slice(0, 31).join('');
      let aday = ad, n = 2;
      while (kullanilan.has(aday.toLocaleLowerCase('tr'))) {
        const ek = ' (' + n++ + ')';
        aday = Array.from(ad).slice(0, 31 - ek.length).join('') + ek;
      }
      kullanilan.add(aday.toLocaleLowerCase('tr'));
      adlar.push(aday);
    }
    return adlar;
  }

  // Hücre biçimleri (cellXfs sırası). rapor sayfası: başlık satırının üstü = büyük ad + alt yazı, gövde çizgili/alacalı.
  const STIL = { duz: 0, baslik: 1, baslikOrta: 2, govde: 3, govdeOrta: 4, ad: 7, alt: 8 }; // alacalı gövde: +2
  function hucreStili(sf, baslik, r, c) {
    const orta = !!(sf.orta && sf.orta.includes(c));
    if (r === baslik) return orta ? STIL.baslikOrta : STIL.baslik;
    if (!sf.rapor) return STIL.duz;
    if (r < baslik) return r === 0 ? STIL.ad : STIL.alt;
    return (orta ? STIL.govdeOrta : STIL.govde) + ((r - baslik) % 2 ? 0 : 2);
  }

  // rapor: Excel'de tablo görünümü (süzgeç, kılavuz çizgisi yok, A4 enine sığar); orta: ortalanacak sütunlar
  function sayfaXml(sf) {
    const baslik = sf.baslikSatiri == null ? -1 : sf.baslikSatiri;
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    const sonSatir = (sf.satirlar || []).length;
    const sonSutun = sutunHarf(Math.max(0, ...(sf.satirlar || []).map((s) => (s || []).length - 1)));
    if (sf.rapor) x += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    if (baslik >= 0) {
      x += '<sheetViews><sheetView' + (sf.rapor ? ' showGridLines="0"' : '') + ' workbookViewId="0"><pane ySplit="' + (baslik + 1) + '" topLeftCell="A' + (baslik + 2) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    }
    x += '<sheetFormatPr defaultRowHeight="15"/>';
    if (sf.genislikler && sf.genislikler.length) {
      x += '<cols>';
      sf.genislikler.forEach((g, i) => { x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (+g || 10) + '" customWidth="1"/>'; });
      x += '</cols>';
    }
    x += '<sheetData>';
    (sf.satirlar || []).forEach((satir, r) => {
      const boy = r === baslik ? 22 : !sf.rapor ? 0 : r > baslik ? 18 : r === 0 ? 26 : 20;
      x += '<row r="' + (r + 1) + '"' + (boy ? ' ht="' + boy + '" customHeight="1"' : '') + '>';
      (satir || []).forEach((h, c) => {
        const ref = sutunHarf(c) + (r + 1);
        const no = hucreStili(sf, baslik, r, c);
        const stil = no ? ' s="' + no + '"' : '';
        if (h == null || h === '') { if (no) x += '<c r="' + ref + '"' + stil + '/>'; return; }
        if (typeof h === 'number') {
          if (isFinite(h)) x += '<c r="' + ref + '"' + stil + '><v>' + h + '</v></c>';
        } else {
          const m = String(h);
          const koru = /^\s|\s$|\n/.test(m) ? ' xml:space="preserve"' : '';
          x += '<c r="' + ref + '"' + stil + ' t="inlineStr"><is><t' + koru + '>' + xmlKacis(m) + '</t></is></c>';
        }
      });
      x += '</row>';
    });
    x += '</sheetData>';
    if (sf.rapor && sonSatir > baslik + 1) x += '<autoFilter ref="A' + (baslik + 1) + ':' + sonSutun + sonSatir + '"/>';
    if (sf.rapor) x += '<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>';
    // Okul no bilerek metin (baştaki sıfır kaybolmasın); Excel'in yeşil "metin sayı" üçgenleri çıkmasın
    if (sonSatir) x += '<ignoredErrors><ignoredError sqref="A1:' + sonSutun + sonSatir + '" numberStoredAsText="1"/></ignoredErrors>';
    x += '</worksheet>';
    return x;
  }

  function olustur(sayfalar) {
    if (!sayfalar || !sayfalar.length) sayfalar = [{ ad: 'Sayfa', satirlar: [] }];
    const adlar = sayfaAdlari(sayfalar);
    const e = (s) => kodlayici.encode(s);
    const baslik = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    let ct = baslik + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    let wb = baslik + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
    let rel = baslik + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    const dosyalar = [];
    let tekrar = ''; // rapor sayfalarında başlık satırı her basılı sayfada yinelensin
    sayfalar.forEach((sf, i) => {
      const n = i + 1;
      if (sf.rapor && sf.baslikSatiri >= 0) tekrar += '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + xmlKacis("'" + adlar[i].replace(/'/g, "''") + "'!$" + (sf.baslikSatiri + 1) + ':$' + (sf.baslikSatiri + 1)) + '</definedName>';
      ct += '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wb += '<sheet name="' + xmlKacis(adlar[i]) + '" sheetId="' + n + '" r:id="rId' + n + '"/>';
      rel += '<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>';
      dosyalar.push({ ad: 'xl/worksheets/sheet' + n + '.xml', veri: e(sayfaXml(sf)) });
    });
    ct += '</Types>';
    wb += '</sheets>' + (tekrar ? '<definedNames>' + tekrar + '</definedNames>' : '') + '</workbook>';
    rel += '<Relationship Id="rId' + (sayfalar.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    const kokRel = baslik + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    const yazi = (boy, renk, kalin) => '<font>' + (kalin ? '<b/>' : '') + '<sz val="' + boy + '"/><color rgb="FF' + renk + '"/><name val="Calibri"/></font>';
    const dolgu = (renk) => '<fill><patternFill patternType="solid"><fgColor rgb="FF' + renk + '"/><bgColor indexed="64"/></patternFill></fill>';
    const bicim = (font, fill, border, yatay) => '<xf numFmtId="0" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' + (yatay ? ' horizontal="' + yatay + '"' : '') + '/></xf>';
    const stiller = baslik + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font>' + yazi(11, '000000', true) + yazi(16, '000000', true) + yazi(11, '000000', false) + '</fonts>' +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + dolgu('D9D9D9') + dolgu('F5F5F5') + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      bicim(1, 2, 0, 'left') + bicim(1, 2, 0, 'center') + bicim(0, 0, 1, 'left') + bicim(0, 0, 1, 'center') + bicim(0, 3, 1, 'left') + bicim(0, 3, 1, 'center') + bicim(2, 0, 0, '') + bicim(3, 0, 0, '') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return zipYap([
      { ad: '[Content_Types].xml', veri: e(ct) },
      { ad: '_rels/.rels', veri: e(kokRel) },
      { ad: 'xl/workbook.xml', veri: e(wb) },
      { ad: 'xl/_rels/workbook.xml.rels', veri: e(rel) },
      { ad: 'xl/styles.xml', veri: e(stiller) },
    ].concat(dosyalar));
  }

  globalThis.Xlsx = { olustur };
})();
