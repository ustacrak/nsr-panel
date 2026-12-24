package io.github.ustacirak.nsrpanel;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Deneme: uygulamadaki Ag.java'yı bilgisayarda çalıştırır. 47900'e bağlanan her sayfa bir "telefon"dur (test/ag.py NSRMobil'i taklit eder).
 *  sayfa → [10 aç | 11 kapat | 12 gönder | 13 izin | 14 kes | 15 bağlan][bağlantı][veri], buradan → [20 ac | 21 veri | 22 kapan][bağlantı][veri] */
public class AgDeneme {
    static final class Telefon { Ag ag; final Map<Integer, Integer> gercek = new ConcurrentHashMap<>(), sahte = new ConcurrentHashMap<>(); }
    static final Map<Integer, Telefon> tel = new ConcurrentHashMap<>();
    static Ag kumanda;
    public static void main(String[] a) throws Exception {
        kumanda = new Ag((tur, c, v) -> {
            if (tur.equals("ac")) { kumanda.izin(c); Telefon t = new Telefon(); t.ag = new Ag((tr, k, d) -> {
                synchronized (t) {
                    ByteBuffer b = ByteBuffer.allocate(5 + (d == null ? 0 : d.length)); b.put((byte) (tr.equals("ac") ? 20 : tr.equals("veri") ? 21 : 22)).putInt(t.sahte.getOrDefault(k, k)); if (d != null) b.put(d);
                    kumanda.gonder(c, b.array());
                } }); tel.put(c, t); return; }
            Telefon t = tel.get(c); if (t == null) return;
            if (tur.equals("kapan")) { t.ag.kapat(); tel.remove(c); return; }
            ByteBuffer b = ByteBuffer.wrap(v); int op = b.get(), k = b.getInt(); byte[] d = new byte[b.remaining()]; b.get(d); int g = t.gercek.getOrDefault(k, k);
            if (op == 10) { String e = t.ag.ac(Ag.KAPI); if (!e.isEmpty()) System.out.println("kapı: " + e); } else if (op == 11) t.ag.kapat(); else if (op == 12) t.ag.gonder(g, d); else if (op == 13) t.ag.izin(g); else if (op == 14) t.ag.kes(g);
            else if (op == 15) synchronized (t) { int n = t.ag.baglan(new String(d, StandardCharsets.US_ASCII), Ag.KAPI); t.gercek.put(k, n); t.sahte.put(n, k); }
        });
        System.out.println(kumanda.ac(47900).isEmpty() ? "hazir" : "acilamadi"); System.out.flush();
        while (System.in.read() >= 0) { } // borusu kapanınca biter
    }
}
