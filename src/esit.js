/* Eşitleme çekirdeği: iki cihazın kaydını parça parça birleştirir. DOM ve ağ yok; globalThis.Esit.
   Kayıt "yol → değer" parçalarına ayrılır: öğrenci, salon, oturum planı, her öğrencinin optiği, yoklaması… Her parçanın bir damgası vardır; büyük damga kazanır.
   iz: {v: 1, saat: son görülen an, k: {yol: [damga, özet]}}   özet 0 = silinmiş, damga '' = fabrika ayarı (kimseye gönderilmez)
   Damga: 9 hane an (36'lık) + cihaz. Saati geri kalmış cihaz da gördüğü en yeni damganın üstüne yazar. */
(function () {
  'use strict';
  // Cihaza özgü alanlar: o bilgisayarın klasöründeki Excel ve taramalar
  const YEREL = ['bicim', 'listeDosya', 'listeHaric', 'okunanTaramalar'], KOL = ['ogrenciler', 'salonlar', 'sablonlar', 'oturumlar', 'kimlikler'], AYRI = ['optik', 'yoklama', 'baski', 'formlar'];
  const nesne = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const kopya = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const yeni = () => ({ v: 1, saat: '', k: {} });

  // ---------- özet: anahtar sırası ve boş alanlar (null, '', false, []) sonucu değiştirmez ----------
  function yaz(x) {
    if (Array.isArray(x)) return '[' + x.map(yaz).join() + ']';
    if (nesne(x)) { let s = '{'; for (const a of Object.keys(x).sort()) { const v = x[a]; if (v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)) continue; s += a + ':' + yaz(v) + ','; } return s + '}'; }
    return JSON.stringify(x === undefined ? null : x);
  }
  function ozet(x) { // 53 bit (cyrb53), 0 olmaz
    const s = yaz(x); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 4294967296 * (2097151 & b) + (a >>> 0) || 1;
  }

  // ---------- kayıt → parçalar ----------
  function plan(o) {
    const p = {}; for (const a of Object.keys(o)) if (!AYRI.includes(a)) p[a] = o[a];
    p.sinavlar = (o.sinavlar || []).map((s) => { const y = Object.assign({}, s); delete y.form; return y; });
    return p;
  }
  function duz(veri) {
    const m = new Map();
    for (const a of Object.keys(veri)) if (!YEREL.includes(a) && !KOL.includes(a) && veri[a] !== undefined) m.set('a|' + a, veri[a]);
    for (const x of veri.ogrenciler) m.set('g|' + x.no, x);
    for (const x of veri.salonlar) m.set('l|' + x.id, x);
    for (const x of veri.sablonlar || []) m.set('f|' + x.id, x);
    for (const no of Object.keys(veri.kimlikler || {})) m.set('t|' + no, veri.kimlikler[no]);
    for (const a of ['ogrenciler', 'salonlar']) if (veri[a].length) m.set('s|' + a, veri[a].map((x) => (a === 'ogrenciler' ? x.no : x.id)));
    for (const o of veri.oturumlar) {
      const b = 'o|' + o.id + '|', y = o.yoklama || {};
      m.set(b + 'plan', plan(o));
      for (const s of o.sinavlar || []) if (s.form) m.set(b + 'sf|' + s.id, s.form);
      for (const no of Object.keys(o.optik || {})) m.set(b + 'op|' + no, o.optik[no]);
      for (const no of Object.keys(y.kisi || {})) m.set(b + 'yk|' + no, y.kisi[no]);
      for (const s of Object.keys(y.salon || {})) m.set(b + 'ys|' + s, y.salon[s]);
      for (const f of Object.keys(o.formlar || {})) m.set(b + 'fm|' + f, o.formlar[f]);
      for (const s of Object.keys(o.baski || {})) for (const z of Object.keys(o.baski[s])) m.set(b + 'bs|' + s + '|' + z, o.baski[s][z]);
    }
    return m;
  }

  // ---------- parça → kayıt ----------
  // Nesneler yerinde güncellenir: açık ekranın elindeki öğrenci/oturum aynı nesne kalır
  const kimligi = (x) => (nesne(x) ? x.id || x.no : null);
  function yedir(h, k) {
    if (Array.isArray(h) && Array.isArray(k)) {
      const eski = new Map(h.filter(kimligi).map((x) => [kimligi(x), x]));
      const l = k.map((x) => { const e = kimligi(x) && eski.get(kimligi(x)); return e ? yedir(e, x) : x; });
      h.length = 0; for (const x of l) h.push(x);
      return h;
    }
    if (nesne(h) && nesne(k)) {
      for (const a of Object.keys(h)) if (!(a in k)) delete h[a];
      for (const a of Object.keys(k)) h[a] = yedir(h[a], k[a]);
      return h;
    }
    return k;
  }
  function gecerli(yol, v) {
    const [t, , c] = yol.split('|');
    if (t === 'g') return nesne(v) && v.no != null && v.ad != null;
    if (t === 'l') return nesne(v) && !!v.id && Array.isArray(v.hucreler) && v.satir > 0 && v.sutun > 0 && v.hucreler.length === v.satir * v.sutun;
    if (t === 'f') return nesne(v) && !!v.id && Array.isArray(v.alanlar) && typeof v.ref === 'string';
    if (t === 't') return nesne(v);
    if (t === 's') return Array.isArray(v);
    if (t === 'a') return !['turler', 'dersler'].includes(yol.slice(2)) || Array.isArray(v);
    if (t === 'o') return c === 'plan' ? nesne(v) && !!v.id && Array.isArray(v.salonIds) && Array.isArray(v.sinavlar) && nesne(v.ayar) : nesne(v) && (c !== 'op' || Array.isArray(v.c));
    return false;
  }
  // v undefined: sil. → uygulandı mı (oturumu burada olmayan parça uygulanmaz)
  function koy(veri, yol, v) {
    const p = yol.split('|'), t = p[0];
    if (t === 'a') { if (v === undefined) delete veri[p[1]]; else veri[p[1]] = yedir(veri[p[1]], v); return true; }
    if (t === 't') { const k = (veri.kimlikler = veri.kimlikler || {}), no = p.slice(1).join('|'); if (v === undefined) delete k[no]; else k[no] = v; return true; }
    if (t === 's') {
      if (!v || !veri[p[1]]) return true;
      const sira = new Map(v.map((x, i) => [x, i])), al = (x) => { const i = sira.get(p[1] === 'ogrenciler' ? x.no : x.id); return i === undefined ? Infinity : i; };
      const l = veri[p[1]].map((x, i) => [al(x), i, x]).sort((x, y) => (x[0] === y[0] ? x[1] - y[1] : x[0] - y[0])).map((x) => x[2]);
      veri[p[1]].length = 0; for (const x of l) veri[p[1]].push(x);
      return true;
    }
    if (t === 'o' && p[2] !== 'plan') {
      const o = veri.oturumlar.find((x) => x.id === p[1]); if (!o) return false;
      const dal = (n, a) => (n[a] = n[a] || {}), ver = (n, a) => { if (v === undefined) delete n[a]; else n[a] = v; };
      const y = () => { const q = dal(o, 'yoklama'); dal(q, 'salon'); dal(q, 'kisi'); return q; }, no = p.slice(3).join('|');
      if (p[2] === 'op') ver(dal(o, 'optik'), no); else if (p[2] === 'yk') ver(y().kisi, no); else if (p[2] === 'ys') ver(y().salon, no); else if (p[2] === 'fm') ver(dal(o, 'formlar'), no);
      else if (p[2] === 'bs') ver(dal(dal(o, 'baski'), p[3]), p[4]); else if (p[2] === 'sf') { const s = o.sinavlar.find((x) => x.id === p[3]); if (!s) return false; ver(s, 'form'); }
      return true;
    }
    const ad = { g: 'ogrenciler', l: 'salonlar', f: 'sablonlar', o: 'oturumlar' }[t]; if (!ad) return false;
    const id = t === 'o' ? p[1] : p.slice(1).join('|'), l = (veri[ad] = veri[ad] || []), i = l.findIndex((x) => (t === 'g' ? x.no : x.id) === id);
    if (v === undefined) { if (i >= 0) l.splice(i, 1); return true; }
    if (i < 0) { l.push(v); return true; }
    if (t === 'o') { // plan değişir, okunanlar ve formlar yerinde kalır
      const o = l[i], sak = {}, form = new Map((o.sinavlar || []).filter((s) => s.form).map((s) => [s.id, s.form]));
      for (const a of AYRI) if (o[a]) sak[a] = o[a];
      yedir(o, v); Object.assign(o, sak); for (const s of o.sinavlar) if (form.has(s.id)) s.form = form.get(s.id);
    } else yedir(l[i], v);
    return true;
  }

  // ---------- damgalar ----------
  function damga(iz, cihaz) {
    const an = Math.max(Date.now(), iz.saat ? parseInt(iz.saat, 36) + 1 : 0);
    iz.saat = an.toString(36).padStart(9, '0');
    return iz.saat + cihaz;
  }
  const doluMu = (veri) => !!(veri.ogrenciler.length || veri.salonlar.length || veri.oturumlar.length);
  // Eşitleme ilk açılırken: eldeki her şey eski sayılır, sonra elle değişen her şey bunun üstündedir. sira: merkez 2, katılan 1
  function basla(veri, cihaz, sira) {
    const iz = yeni(), d = doluMu(veri) ? String(sira).padStart(9, '0') + cihaz : '';
    for (const [y, v] of duz(veri)) iz.k[y] = [d, ozet(v)];
    return iz;
  }
  // Son bakıştan beri burada değişen parçaları damgalar → [yol]
  function fark(iz, veri, cihaz) {
    const m = duz(veri), l = []; let d = '';
    const isle = (y, oz) => { d = d || damga(iz, cihaz); iz.k[y] = [d, oz]; l.push(y); };
    for (const [y, v] of m) { const oz = ozet(v), e = iz.k[y]; if (!e || e[1] !== oz) isle(y, oz); }
    for (const y of Object.keys(iz.k)) {
      if (m.has(y) || !iz.k[y][1]) continue;
      const p = y.split('|');
      if (p[0] === 'o' && p[2] !== 'plan' && !m.has('o|' + p[1] + '|plan')) delete iz.k[y]; // oturumla birlikte gitti; oturum öbür cihazda yaşarsa optikler de geri gelir
      else isle(y, 0);
    }
    return l;
  }
  function damgalar(iz) { const c = {}; for (const y of Object.keys(iz.k)) if (iz.k[y][0]) c[y] = iz.k[y][0]; return c; }
  // Bütün damgaların sıradan bağımsız özeti: eşitse gönderilecek bir şey yok
  function topluOzet(iz) { let t = 0; for (const y of Object.keys(iz.k)) if (iz.k[y][0]) t = (t + (ozet(y + iz.k[y][0]) % 1125899906842624)) % 1125899906842624; return t; }
  function karsilastir(iz, uzak) {
    const ver = [], iste = [];
    for (const y of Object.keys(iz.k)) { const d = iz.k[y][0]; if (d && d > (uzak[y] || '')) ver.push(y); }
    for (const y of Object.keys(uzak)) if (uzak[y] > (iz.k[y] ? iz.k[y][0] : '')) iste.push(y);
    return { ver, iste };
  }
  // → [[yol, damga, değer]]; silinmişte değer yok
  function al(iz, veri, yollar) {
    const m = duz(veri);
    return yollar.filter((y) => iz.k[y] && iz.k[y][0]).map((y) => (iz.k[y][1] && m.has(y) ? [y, iz.k[y][0], m.get(y)] : [y, iz.k[y][0]]));
  }
  const oncelik = (y) => (/^o\|[^|]*\|plan$/.test(y) ? 0 : y[0] === 's' ? 2 : 1);
  // Gelen parçaları kayda işler → burada yeni olanlar (öbür cihazlara da bunlar gider)
  function uygula(iz, veri, gelen) {
    const kabul = [];
    for (const g of gelen.slice().sort((a, b) => oncelik(a[0]) - oncelik(b[0]))) {
      const [y, d, v] = g, e = iz.k[y];
      if (typeof y !== 'string' || typeof d !== 'string' || (e && e[0] >= d)) continue;
      const var0 = v !== undefined && v !== null;
      if (var0 && !gecerli(y, v)) { console.warn('Eşitleme: bozuk parça atlandı ' + y); continue; }
      const oz = var0 ? ozet(v) : 0, an = d.slice(0, 9);
      if (!(e && e[1] === oz) && !koy(veri, y, var0 ? kopya(v) : undefined)) continue;
      if (!var0 && /\|plan$/.test(y)) { const b = y.slice(0, -4); for (const q of Object.keys(iz.k)) if (q !== y && q.startsWith(b)) delete iz.k[q]; }
      iz.k[y] = [d, oz]; if (an > iz.saat) iz.saat = an;
      kabul.push(g);
    }
    return kabul;
  }
  // "Geri al": yalnız o işlemin değiştirdiği parçalar eski hâline döner, bu arada başka cihazdan gelenler kalır
  function geri(veri, once, sonra) {
    const a = duz(once), b = duz(sonra), l = [...new Set([...a.keys(), ...b.keys()])].filter((y) => (a.has(y) ? ozet(a.get(y)) : 0) !== (b.has(y) ? ozet(b.get(y)) : 0));
    for (const y of l.sort((p, q) => oncelik(p) - oncelik(q))) koy(veri, y, kopya(a.get(y)));
    for (const x of YEREL) if (JSON.stringify(once[x]) !== JSON.stringify(sonra[x])) { if (once[x] === undefined) delete veri[x]; else veri[x] = kopya(once[x]); }
  }

  // ---------- bağlanma kodu: telefonun adresi + gizli sayı, 12–15 harf (I L O U yok) ----------
  const HARF = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', BOY = [12, 14, 14, 15];
  function kodYaz(ip, gizli) { // gizli: Uint8Array(8) rastgele
    const p = ip.split('.').map(Number), t = p[0] === 192 && p[1] === 168 ? 0 : p[0] === 10 ? 1 : p[0] === 172 && (p[1] & 240) === 16 ? 2 : 3;
    const a = [[p[2], 8], [p[3], 8]], bit = (l) => l.map(([v, n]) => v.toString(2).padStart(n, '0')).join('');
    let b = bit([[t, 2]]) + bit(t === 0 ? a : t === 1 ? [[p[1], 8], ...a] : t === 2 ? [[p[1] & 15, 4], ...a] : [[p[0], 8], [p[1], 8], ...a]);
    b = (b + bit([...gizli].map((x) => [x, 8]))).slice(0, BOY[t] * 5);
    let s = ''; for (let i = 0; i < b.length; i += 5) s += HARF[parseInt(b.slice(i, i + 5), 2)];
    return s;
  }
  const kodSade = (s) => String(s).replace(/^NSR1:/i, '').replace(/[ıİiIlL]/g, '1').replace(/[oO]/g, '0').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const kodGoster = (s) => (s.length > 12 ? s.match(/.{1,5}/g) : s.match(/.{1,4}/g)).join('-');
  function kodCoz(metin) { // → {kod, ip} | null
    const s = kodSade(metin); if (!s || [...s].some((c) => !HARF.includes(c))) return null;
    const b = [...s].map((c) => HARF.indexOf(c).toString(2).padStart(5, '0')).join(''), t = parseInt(b.slice(0, 2), 2);
    if (s.length !== BOY[t]) return null;
    let i = 2; const al = (n) => { const v = parseInt(b.slice(i, i + n), 2); i += n; return v; };
    const ip = t === 0 ? [192, 168, al(8), al(8)] : t === 1 ? [10, al(8), al(8), al(8)] : t === 2 ? [172, 16 + al(4), al(8), al(8)] : [al(8), al(8), al(8), al(8)];
    return { kod: s, ip: ip.join('.') };
  }

  // ---------- ikili paket: JSON + içindeki sayı dizileri ----------
  function paketle(x) {
    const d = [], j = new TextEncoder().encode(JSON.stringify(x, (a, v) => (v instanceof Uint8Array || v instanceof Float32Array ? (d.push(v), { $: v instanceof Uint8Array ? 'u' : 'f', n: v.length }) : v)));
    const c = new Uint8Array(4 + j.length + d.reduce((t, v) => t + v.byteLength, 0)); new DataView(c.buffer).setUint32(0, j.length); c.set(j, 4);
    let i = 4 + j.length; for (const v of d) { c.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), i); i += v.byteLength; }
    return c;
  }
  function ac(c) {
    const n = new DataView(c.buffer, c.byteOffset).getUint32(0); let i = 4 + n;
    const x = JSON.parse(new TextDecoder().decode(c.subarray(4, i)));
    const gez = (y) => { // paketle ile aynı sırada
      if (!y || typeof y !== 'object') return y;
      if (y.$) { const b = y.$ === 'f' ? y.n * 4 : y.n, p = c.slice(i, i + b); i += b; return y.$ === 'f' ? new Float32Array(p.buffer) : p; }
      for (const a of Object.keys(y)) y[a] = gez(y[a]);
      return y;
    };
    return gez(x);
  }

  globalThis.Esit = { YEREL, yeni, basla, fark, damgalar, topluOzet, karsilastir, al, uygula, geri, duz, ozet, doluMu, kodYaz, kodCoz, kodGoster, paketle, ac };
})();
