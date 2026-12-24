package io.github.ustacirak.nsrpanel;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Yerel ağ bağlantısı: merkez telefon WebSocket kabul eder, öbür telefonlar ona bağlanır. İçeriği bilmez; şifre ve anlam sayfadadır (ag.js).
 * İlk baytı 1 olan çerçeve [1][hedef: 4 bayt] ile başlar; hedef 0 değilse sayfaya uğramadan o bağlantıya aktarılır (hedefin yerine gönderen yazılır).
 * Android sınıfı kullanmaz: test/ag.py aynı dosyayı bilgisayarda çalıştırır.
 */
final class Ag {
    static final int KAPI = 47815;
    private static final int SINIR = 32 << 20, ILK_SINIR = 8 << 10, EN_COK = 24;
    private static final long KUYRUK = 64L << 20;
    private static final int NABIZ = 12, SESSIZ = 40000; // sn, ms

    interface Dinle { /** tur: "ac", "veri", "kapan" */ void olay(String tur, int c, byte[] veri); }

    private final Dinle dinle;
    private final Map<Integer, Hat> hatlar = new ConcurrentHashMap<>();
    private final AtomicInteger sayac = new AtomicInteger(0);
    private final SecureRandom rast = new SecureRandom();
    private ServerSocket sunucu;

    Ag(Dinle d) { dinle = d; }

    /** Bağlantı kabul etmeye başlar. → "" ya da hata */
    synchronized String ac(int kapi) {
        if (sunucu != null) return "";
        try {
            final ServerSocket s = new ServerSocket();
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(kapi), 16);
            sunucu = s;
            basla("nsr-merkez", () -> {
                while (!s.isClosed()) {
                    try {
                        Socket k = s.accept();
                        InetAddress a = k.getInetAddress();
                        if (hatlar.size() >= EN_COK || !yerel(a)) { k.close(); continue; }
                        Hat h = new Hat(sayac.incrementAndGet(), k, true);
                        hatlar.put(h.no, h);
                        h.baslat(null);
                    } catch (IOException e) { if (s.isClosed()) return; }
                }
            });
            return "";
        } catch (IOException e) {
            return String.valueOf(e.getMessage());
        }
    }

    synchronized void kapat() {
        try { if (sunucu != null) sunucu.close(); } catch (IOException ignored) { }
        sunucu = null;
        for (Hat h : hatlar.values()) h.kapat();
    }

    /** Başka telefondaki merkeze bağlanır → bağlantı no (sonucu "ac" ya da "kapan" olayı söyler), adres yerel değilse 0 */
    int baglan(final String ip, final int kapi) {
        if (!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return 0;
        try {
            if (!yerel(InetAddress.getByName(ip))) return 0;
        } catch (IOException e) { return 0; }
        Hat h = new Hat(sayac.incrementAndGet(), new Socket(), false);
        hatlar.put(h.no, h);
        h.baslat(new InetSocketAddress(ip, kapi));
        return h.no;
    }

    boolean gonder(int c, byte[] b) { Hat h = hatlar.get(c); return h != null && h.sirala(b); }
    /** Sayfa bu bağlantının şifresini doğruladı: büyük ileti ve aktarma açılır */
    void izin(int c) { Hat h = hatlar.get(c); if (h != null) h.izinli = true; }
    void kes(int c) { Hat h = hatlar.get(c); if (h != null) h.kapat(); }

    static boolean yerel(InetAddress a) {
        if (!(a instanceof Inet4Address)) return false;
        byte[] b = a.getAddress();
        return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || ((b[0] & 255) == 100 && (b[1] & 192) == 64);
    }

    private static void basla(String ad, Runnable r) { Thread t = new Thread(r, ad); t.setDaemon(true); t.start(); }

    private final class Hat {
        final int no;
        final Socket s;
        final boolean gelen;
        final LinkedBlockingQueue<byte[]> kuyruk = new LinkedBlockingQueue<>();
        final AtomicLong bekleyen = new AtomicLong();
        volatile boolean izinli, acik, bitti;
        private OutputStream cikis;

        Hat(int no, Socket s, boolean gelen) { this.no = no; this.s = s; this.gelen = gelen; izinli = !gelen; }

        void baslat(final InetSocketAddress hedef) {
            basla("nsr-hat-" + no, () -> {
                try {
                    if (hedef != null) s.connect(hedef, 2500);
                    s.setTcpNoDelay(true);
                    s.setSoTimeout(8000);
                    InputStream in = new BufferedInputStream(s.getInputStream(), 65536);
                    cikis = s.getOutputStream();
                    if (gelen) karsila(in); else selamla(in, hedef);
                    s.setSoTimeout(SESSIZ);
                    acik = true;
                    basla("nsr-yaz-" + no, this::yazar);
                    dinle.olay("ac", no, null);
                    okur(new DataInputStream(in));
                } catch (IOException | RuntimeException ignored) {
                } finally { kapat(); }
            });
        }

        boolean sirala(byte[] b) {
            if (bitti) return false;
            if (bekleyen.addAndGet(b.length) > KUYRUK) { kapat(); return false; } // karşı taraf almıyor
            kuyruk.add(b);
            return true;
        }

        void kapat() {
            synchronized (this) { if (bitti) return; bitti = true; }
            try { s.close(); } catch (IOException ignored) { }
            hatlar.remove(no);
            kuyruk.clear(); kuyruk.add(new byte[0]);
            dinle.olay("kapan", no, null);
        }

        // ---- el sıkışma ----
        private String basliklar(InputStream in) throws IOException {
            StringBuilder b = new StringBuilder();
            while (b.length() < 8192) {
                int c = in.read();
                if (c < 0) throw new IOException("kapandı");
                b.append((char) c);
                if (c == '\n' && b.length() > 3 && b.substring(b.length() - 4).equals("\r\n\r\n")) return b.toString();
            }
            throw new IOException("uzun başlık");
        }
        private String alan(String bas, String ad) {
            for (String l : bas.split("\r\n")) { int i = l.indexOf(':'); if (i > 0 && l.substring(0, i).trim().equalsIgnoreCase(ad)) return l.substring(i + 1).trim(); }
            return "";
        }
        private void karsila(InputStream in) throws IOException {
            String bas = basliklar(in), k = alan(bas, "Sec-WebSocket-Key");
            if (!bas.startsWith("GET ") || k.isEmpty()) {
                cikis.write("HTTP/1.1 426 Upgrade Required\r\nConnection: close\r\nContent-Length: 0\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                throw new IOException("WebSocket değil");
            }
            cikis.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + kabul(k) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            cikis.flush();
        }
        private void selamla(InputStream in, InetSocketAddress h) throws IOException {
            byte[] r = new byte[16]; rast.nextBytes(r);
            String k = b64(r);
            cikis.write(("GET / HTTP/1.1\r\nHost: " + h.getAddress().getHostAddress() + ":" + h.getPort() + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " + k + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            cikis.flush();
            String bas = basliklar(in);
            if (!bas.startsWith("HTTP/1.1 101") || !kabul(k).equals(alan(bas, "Sec-WebSocket-Accept"))) throw new IOException("merkez değil");
        }

        // ---- okuma ----
        private void okur(DataInputStream in) throws IOException {
            byte[] parca = null; int tur = 0;
            while (!bitti) {
                int a = in.readUnsignedByte(), b = in.readUnsignedByte(), op = a & 15;
                boolean son = (a & 128) != 0, maske = (b & 128) != 0;
                long n = b & 127;
                if (n == 126) n = in.readUnsignedShort(); else if (n == 127) n = in.readLong();
                int sinir = izinli ? SINIR : ILK_SINIR, var0 = parca == null ? 0 : parca.length;
                if (n < 0 || n + var0 > sinir || maske != gelen) throw new IOException("kural dışı çerçeve");
                byte[] m = new byte[4];
                if (maske) in.readFully(m);
                byte[] d = new byte[(int) n];
                in.readFully(d);
                if (maske) for (int i = 0; i < d.length; i++) d[i] ^= m[i & 3];
                if (op == 8) return;
                if (op == 9) { yaz(10, d); continue; }
                if (op == 10) continue;
                if (op != 0) { tur = op; parca = null; }
                if (parca != null) { byte[] t = new byte[parca.length + d.length]; System.arraycopy(parca, 0, t, 0, parca.length); System.arraycopy(d, 0, t, parca.length, d.length); d = t; }
                if (!son) { parca = d; continue; }
                parca = null;
                if (tur == 2) isle(d);
            }
        }
        private void isle(byte[] d) {
            if (gelen && izinli && d.length > 5 && d[0] == 1) {
                int h = (d[1] & 255) << 24 | (d[2] & 255) << 16 | (d[3] & 255) << 8 | (d[4] & 255);
                if (h != 0) {
                    Hat x = hatlar.get(h);
                    if (x != null && x.gelen && x.izinli) { d[1] = (byte) (no >>> 24); d[2] = (byte) (no >>> 16); d[3] = (byte) (no >>> 8); d[4] = (byte) no; x.sirala(d); }
                    return;
                }
            }
            dinle.olay("veri", no, d);
        }

        // ---- yazma ----
        private void yazar() {
            try {
                while (!bitti) {
                    byte[] b = kuyruk.poll(NABIZ, TimeUnit.SECONDS);
                    if (bitti) return;
                    if (b == null) { yaz(9, new byte[0]); continue; }
                    yaz(2, b);
                    bekleyen.addAndGet(-b.length);
                }
            } catch (IOException | InterruptedException e) { kapat(); }
        }
        private synchronized void yaz(int op, byte[] d) throws IOException {
            int n = d.length, i = 2;
            byte[] b = new byte[14];
            b[0] = (byte) (128 | op);
            if (n < 126) b[1] = (byte) n;
            else if (n < 65536) { b[1] = 126; b[2] = (byte) (n >>> 8); b[3] = (byte) n; i = 4; }
            else { b[1] = 127; b[6] = (byte) (n >>> 24); b[7] = (byte) (n >>> 16); b[8] = (byte) (n >>> 8); b[9] = (byte) n; i = 10; }
            if (!gelen) {
                byte[] m = new byte[4]; rast.nextBytes(m);
                b[1] |= (byte) 128;
                System.arraycopy(m, 0, b, i, 4); i += 4;
                byte[] t = new byte[n];
                for (int k = 0; k < n; k++) t[k] = (byte) (d[k] ^ m[k & 3]);
                d = t;
            }
            cikis.write(b, 0, i);
            cikis.write(d);
            cikis.flush();
        }
    }

    private static String kabul(String k) throws IOException {
        try { return b64(MessageDigest.getInstance("SHA-1").digest((k + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    private static String b64(byte[] b) { // java.util.Base64 Android 8'den önce yok
        String h = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) {
            int v = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(h.charAt(v >> 18)).append(h.charAt(v >> 12 & 63)).append(i + 1 < b.length ? h.charAt(v >> 6 & 63) : '=').append(i + 2 < b.length ? h.charAt(v & 63) : '=');
        }
        return s.toString();
    }
}
