package io.github.ustacirak.nsrpanel;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

public class MainActivity extends Activity {
    static final String HOST = "nsr.panel";
    static final String KOK = "https://" + HOST + "/";
    static final long GELEN_SINIR = 60L * 1024 * 1024;
    static final int ISTEK_DOSYA = 41, ISTEK_KAMERA = 42;

    private WebView web;
    private FrameLayout kok;
    private final Handler ui = new Handler(Looper.getMainLooper());
    /** Köprü yalnız kendi sayfamız yüklüyken çalışır. */
    private volatile boolean guvenliSayfa = false;

    private ValueCallback<Uri[]> dosyaGeri;
    private PermissionRequest bekleyenIzin;

    // Başka uygulamadan gelen dosyalar
    private static final class Gelen { String ad, mime; File dosya; }
    private final Map<Integer, Gelen> gelenler = new ConcurrentHashMap<>();
    private final AtomicInteger gelenSayac = new AtomicInteger(0);
    private final List<Integer> teslimBekleyen = new ArrayList<>();
    private boolean teslimDonuyor = false;

    // Yerel ağ (Ag.java) → sayfa: küçük ileti doğrudan, büyüğü /ag/<n> adresinden okunur
    private final Map<Integer, byte[]> agGelen = new ConcurrentHashMap<>();
    private final AtomicInteger agSayac = new AtomicInteger(0);
    private final Ag ag = new Ag((tur, c, veri) -> {
        if (!guvenliSayfa) return;
        String ek = "";
        if (veri != null && veri.length <= 32768) ek = ",'" + Base64.encodeToString(veri, Base64.NO_WRAP) + "'";
        else if (veri != null) { int n = agSayac.incrementAndGet(); agGelen.put(n, veri); ek = ",null," + n; }
        final String kod = "window.nsrAg&&window.nsrAg('" + tur + "'," + c + ek + ")";
        ui.post(() -> { if (web != null && guvenliSayfa) web.evaluateJavascript(kod, null); });
    });

    // ---- yaşam döngüsü ----
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        temizleGelen();
        boolean hata = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (hata) WebView.setWebContentsDebuggingEnabled(true);

        kok = new FrameLayout(this);
        kok.setBackgroundColor(0xFF14665A);
        web = new WebView(this);
        kok.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(kok);
        kenarlariAyarla();
        webAyarla();
        if (b == null || web.restoreState(b) == null) web.loadUrl(KOK);
        gelenIsle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        gelenIsle(i);
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        web.saveState(b);
    }

    @Override
    protected void onDestroy() {
        ag.kapat();
        ui.removeCallbacksAndMessages(null);
        if (web != null) { kok.removeView(web); web.destroy(); }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript(
                "(function(){try{return !!(window.nsrGeri&&window.nsrGeri())}catch(e){return false}})()",
                v -> {
                    if ("true".equals(v)) return;
                    if (web.canGoBack()) web.goBack(); else finish();
                });
    }

    private void kenarlariAyarla() {
        kok.setOnApplyWindowInsetsListener((v, ins) -> {
            int l, t, r, bt;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets x = ins.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                l = x.left; t = x.top; r = x.right; bt = x.bottom;
            } else {
                l = ins.getSystemWindowInsetLeft(); t = ins.getSystemWindowInsetTop();
                r = ins.getSystemWindowInsetRight(); bt = ins.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, bt);
            return ins;
        });
        kok.requestApplyInsets();
    }

    // ---- WebView ----
    private void webAyarla() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " NSRMobil/" + surumAdi());
        web.addJavascriptInterface(new Kopru(), "NSRMobil");
        web.setWebViewClient(new IstemciWeb());
        web.setWebChromeClient(new IstemciChrome());
    }

    private String surumAdi() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (Exception e) { return "0"; }
    }

    private static boolean bizim(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost());
    }

    private final class IstemciWeb extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (bizim(u)) return false;
            String sema = u.getScheme();
            if ("https".equals(sema) || "http".equals(sema) || "mailto".equals(sema) || "tel".equals(sema)) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
                catch (Exception ignored) { }
            }
            return true;
        }

        // onPageStarted sayfanın ilk betiklerinden sonra gelebildiği için "güvenli" bayrağı
        // ana çerçeve isteği bizim host'tan sunulurken (shouldInterceptRequest) kaldırılır.
        @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) {
            if (!bizim(Uri.parse(url))) guvenliSayfa = false;
        }

        @Override public void onPageFinished(WebView v, String url) {
            guvenliSayfa = bizim(Uri.parse(url));
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            ui.post(MainActivity.this::recreate);
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!bizim(u)) {
                // Başka adrese alt istek: yalnız https geçer.
                String sema = u.getScheme();
                if ("http".equals(sema) || "ftp".equals(sema)) return bos(403, "Forbidden");
                return null;
            }
            String yol = u.getPath() == null ? "/" : u.getPath();
            if (r.isForMainFrame()) guvenliSayfa = true;
            try {
                if (yol.equals("/") || yol.equals("/NSR Panel.html") || yol.equals("/index.html"))
                    return yanit("text/html", getAssets().open("panel.html"), 200, "OK");
                if (yol.equals("/Sistem/Kayit/sinav-kayit.txt")) {
                    byte[] d = kayitBayt();
                    return yanit("text/plain", new ByteArrayInputStream(d), 200, "OK");
                }
                if (yol.startsWith("/ag/")) {
                    byte[] d = agGelen.remove(Integer.parseInt(yol.substring(4)));
                    if (d != null) return yanit("application/octet-stream", new ByteArrayInputStream(d), 200, "OK");
                }
                if (yol.startsWith("/gelen/")) {
                    Gelen g = gelenler.get(Integer.parseInt(yol.substring(7)));
                    if (g != null && g.dosya.isFile())
                        return yanit(g.mime, new FileInputStream(g.dosya), 200, "OK");
                }
            } catch (Exception ignored) { }
            return bos(404, "Not Found");
        }
    }

    private static WebResourceResponse bos(int kod, String ad) {
        return yanit("text/plain", new ByteArrayInputStream(new byte[0]), kod, ad);
    }

    private static WebResourceResponse yanit(String mime, InputStream in, int kod, String ad) {
        WebResourceResponse r = new WebResourceResponse(mime, "UTF-8", kod, ad, new HashMap<String, String>(), in);
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        r.setResponseHeaders(h);
        return r;
    }

    private final class IstemciChrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            boolean video = false;
            for (String s : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(s)) video = true;
            if (!bizim(r.getOrigin()) || !video) { r.deny(); return; }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                if (bekleyenIzin != null) bekleyenIzin.deny();
                bekleyenIzin = r;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, ISTEK_KAMERA);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest r) {
            if (bekleyenIzin == r) bekleyenIzin = null;
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (dosyaGeri != null) dosyaGeri.onReceiveValue(null);
            dosyaGeri = cb;
            LinkedHashSet<String> turler = new LinkedHashSet<>();
            boolean hepsi = false;
            String[] kabul = p.getAcceptTypes();
            if (kabul != null) for (String k : kabul) {
                if (k == null) continue;
                k = k.trim().toLowerCase(Locale.ROOT);
                if (k.isEmpty()) continue;
                if (k.startsWith(".")) {
                    String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(k.substring(1));
                    if (m == null) hepsi = true; else turler.add(m);
                } else if (k.contains("/")) turler.add(k);
                else hepsi = true;
            }
            // Galeriler çoklu seçimi çoğu zaman desteklemez: fotoğrafta sistemin kendi seçicisi (Android 13+), ötekinde sistem dosya ekranı açılır
            boolean coklu = p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE, resim = !hepsi && !turler.isEmpty();
            for (String t : turler) if (!t.startsWith("image/")) resim = false;
            if (coklu && resim && Build.VERSION.SDK_INT >= 33) {
                try {
                    startActivityForResult(new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit()), ISTEK_DOSYA);
                    return true;
                } catch (Exception ignored) { }
            }
            Intent i = new Intent(coklu ? Intent.ACTION_OPEN_DOCUMENT : Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            if (hepsi || turler.isEmpty()) {
                i.setType("*/*");
            } else if (turler.size() == 1) {
                i.setType(turler.iterator().next());
            } else {
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, turler.toArray(new String[0]));
            }
            if (coklu) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(coklu ? i : Intent.createChooser(i, null), ISTEK_DOSYA);
            } catch (Exception e) {
                dosyaGeri = null;
                cb.onReceiveValue(null);
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int kod, int sonuc, Intent d) {
        if (kod == ISTEK_DOSYA && dosyaGeri != null) {
            Uri[] u = null;
            if (sonuc == RESULT_OK && d != null) {
                if (d.getClipData() != null) {
                    ClipData c = d.getClipData();
                    u = new Uri[c.getItemCount()];
                    for (int i = 0; i < u.length; i++) u[i] = c.getItemAt(i).getUri();
                } else if (d.getData() != null) u = new Uri[]{d.getData()};
            }
            dosyaGeri.onReceiveValue(u);
            dosyaGeri = null;
            return;
        }
        super.onActivityResult(kod, sonuc, d);
    }

    @Override
    public void onRequestPermissionsResult(int kod, String[] izinler, int[] sonuc) {
        if (kod == ISTEK_KAMERA && bekleyenIzin != null) {
            PermissionRequest r = bekleyenIzin;
            bekleyenIzin = null;
            if (sonuc.length > 0 && sonuc[0] == PackageManager.PERMISSION_GRANTED)
                r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else r.deny();
        }
    }

    // ---- kayıt dosyası (atomik) ----
    private AtomicFile kayitDosyasi() { return new AtomicFile(new File(getFilesDir(), "sinav-kayit.txt")); }

    private byte[] kayitBayt() {
        try { return kayitDosyasi().readFully(); } catch (IOException e) { return new byte[0]; }
    }

    // ---- dosya adı ----
    static String adTemizle(String ad) {
        if (ad == null) ad = "";
        ad = ad.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (ad.startsWith(".")) ad = ad.substring(1);
        if (ad.length() > 120) {
            int n = ad.lastIndexOf('.');
            String uz = (n > 0 && ad.length() - n <= 8) ? ad.substring(n) : "";
            ad = ad.substring(0, 120 - uz.length()) + uz;
        }
        return ad.isEmpty() ? "dosya" : ad;
    }

    // ---- JS köprüsü ----
    private final class Kopru {
        @JavascriptInterface public String surum() {
            return guvenliSayfa ? surumAdi() : "";
        }

        /** Sayfanın teması değişti: durum ve gezinme çubuğunun rengi de uysun (stil.css --bant). */
        @JavascriptInterface public void tema(boolean koyu) {
            if (!guvenliSayfa) return;
            final int renk = koyu ? 0xFF123A34 : 0xFF14665A;
            ui.post(() -> {
                kok.setBackgroundColor(renk);
                getWindow().setStatusBarColor(renk);
                getWindow().setNavigationBarColor(renk);
            });
        }

        /** Paneli paylaş: yalnız yazı (indirme bağlantısı) */
        @JavascriptInterface public void metinPaylas(String metin) {
            if (!guvenliSayfa || metin == null) return;
            ui.post(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, metin);
                try { startActivity(Intent.createChooser(i, "Paneli paylaş")); } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public void paylas(String ad, String mime, String b64) {
            if (!guvenliSayfa) return;
            try {
                byte[] veri = Base64.decode(b64, Base64.DEFAULT);
                String temiz = adTemizle(ad);
                File klasor = DosyaSaglayici.klasor(MainActivity.this);
                long esik = System.currentTimeMillis() - 24L * 3600 * 1000;
                File[] eski = klasor.listFiles();
                if (eski != null) for (File f : eski) if (f.lastModified() < esik) f.delete();
                File hedef = new File(klasor, temiz);
                try (FileOutputStream o = new FileOutputStream(hedef)) { o.write(veri); }
                final Uri uri = DosyaSaglayici.uriYap(temiz);
                final String tur = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                ui.post(() -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(tur);
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.putExtra(Intent.EXTRA_SUBJECT, temiz);
                    i.setClipData(ClipData.newRawUri(temiz, uri));
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try { startActivity(Intent.createChooser(i, temiz)); } catch (Exception ignored) { }
                });
            } catch (Exception ignored) { }
        }

        @JavascriptInterface public String kaydet(String ad, String mime, String b64) {
            if (!guvenliSayfa) return "";
            try {
                byte[] veri = Base64.decode(b64, Base64.DEFAULT);
                String temiz = adTemizle(ad);
                String tur = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, temiz);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, tur);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/NSR Panel");
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) return "";
                    try (OutputStream o = cr.openOutputStream(u)) { o.write(veri); }
                    ContentValues bit = new ContentValues();
                    bit.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(u, bit, null, null);
                    String son = temiz;
                    try (Cursor c = cr.query(u, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                        if (c != null && c.moveToFirst() && c.getString(0) != null) son = c.getString(0);
                    }
                    return Environment.DIRECTORY_DOWNLOADS + "/NSR Panel/" + son;
                } else {
                    File d = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "NSR Panel");
                    if (!d.isDirectory() && !d.mkdirs()) return "";
                    File h = new File(d, temiz);
                    int n = 1;
                    int nokta = temiz.lastIndexOf('.');
                    String govde = nokta > 0 ? temiz.substring(0, nokta) : temiz;
                    String uz = nokta > 0 ? temiz.substring(nokta) : "";
                    while (h.exists()) h = new File(d, govde + " (" + (n++) + ")" + uz);
                    try (FileOutputStream o = new FileOutputStream(h)) { o.write(veri); }
                    return h.getAbsolutePath();
                }
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface public void yazdir() {
            if (!guvenliSayfa) return;
            ui.post(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm == null) return;
                PrintAttributes a = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                pm.print("NSR Panel", web.createPrintDocumentAdapter("NSR Panel"), a);
            });
        }

        // ---- yerel ağ ----
        /** Sayfa yeni açıldı: eski sayfadan kalan bağlantılar kapanır. → {"ad": "Xiaomi 14", "ipler": [["wlan0", "192.168.1.5"]]} */
        @JavascriptInterface public String agBilgi() {
            if (!guvenliSayfa) return "{}";
            StringBuilder b = new StringBuilder("{\"ad\":" + js((Build.MODEL.toLowerCase(Locale.ROOT).startsWith(Build.MANUFACTURER.toLowerCase(Locale.ROOT)) ? "" : Build.MANUFACTURER + " ") + Build.MODEL) + ",\"ipler\":[");
            boolean ilk = true;
            try {
                for (java.net.NetworkInterface n : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())) {
                    if (!n.isUp() || n.isLoopback() || n.isPointToPoint() || n.getName().matches("(rmnet|ccmni|tun|ppp|dummy|clat|v4-).*")) continue;
                    for (java.net.InetAddress a : java.util.Collections.list(n.getInetAddresses())) {
                        if (!(a instanceof java.net.Inet4Address) || !Ag.yerel(a)) continue;
                        b.append(ilk ? "" : ",").append("[").append(js(n.getName())).append(",").append(js(a.getHostAddress())).append("]");
                        ilk = false;
                    }
                }
            } catch (Exception ignored) { }
            return b.append("]}").toString();
        }
        @JavascriptInterface public String agAc() { return guvenliSayfa ? ag.ac(Ag.KAPI) : "yok"; }
        @JavascriptInterface public void agKapat() { if (guvenliSayfa) { ag.kapat(); agGelen.clear(); } }
        @JavascriptInterface public int agBaglan(String ip) { return guvenliSayfa && ip != null ? ag.baglan(ip, Ag.KAPI) : 0; }
        @JavascriptInterface public boolean agGonder(int c, String b64) { return guvenliSayfa && b64 != null && ag.gonder(c, Base64.decode(b64, Base64.NO_WRAP)); }
        @JavascriptInterface public void agIzin(int c) { if (guvenliSayfa) ag.izin(c); }
        @JavascriptInterface public void agKes(int c) { if (guvenliSayfa) ag.kes(c); }
        /** Merkez telefonun ekranı bağlı cihaz varken kapanmasın */
        @JavascriptInterface public void ekranAcik(boolean e) {
            if (guvenliSayfa) ui.post(() -> { if (e) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }

        @JavascriptInterface public String kayitOku() {
            if (!guvenliSayfa) return "";
            return new String(kayitBayt(), StandardCharsets.UTF_8);
        }

        @JavascriptInterface public boolean kayitYaz(String metin) {
            if (!guvenliSayfa || metin == null) return false;
            AtomicFile af = kayitDosyasi();
            FileOutputStream o = null;
            try {
                o = af.startWrite();
                o.write(metin.getBytes(StandardCharsets.UTF_8));
                af.finishWrite(o);
                return true;
            } catch (IOException e) {
                if (o != null) af.failWrite(o);
                return false;
            }
        }
    }

    // ---- Başka uygulamadan gelen dosyalar ----
    private File gelenKlasor() {
        File d = new File(getCacheDir(), "gelen");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    private void temizleGelen() {
        File[] l = gelenKlasor().listFiles();
        if (l != null) for (File f : l) f.delete();
    }

    @SuppressWarnings("deprecation")
    private void gelenIsle(Intent i) {
        if (i == null) return;
        String a = i.getAction();
        final List<Uri> liste = new ArrayList<>();
        if (Intent.ACTION_VIEW.equals(a)) {
            if (i.getData() != null) liste.add(i.getData());
        } else if (Intent.ACTION_SEND.equals(a)) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) liste.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(a)) {
            ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) liste.addAll(l);
        }
        if (liste.isEmpty() && i.getClipData() != null && (Intent.ACTION_SEND.equals(a) || Intent.ACTION_SEND_MULTIPLE.equals(a) || Intent.ACTION_VIEW.equals(a))) {
            ClipData c = i.getClipData();
            for (int k = 0; k < c.getItemCount(); k++) if (c.getItemAt(k).getUri() != null) liste.add(c.getItemAt(k).getUri());
        }
        if (liste.isEmpty()) return;
        final String gelenMime = i.getType();
        new Thread(() -> {
            for (Uri u : liste) {
                Gelen g = kopyala(u, gelenMime);
                if (g == null) continue;
                int n = gelenSayac.incrementAndGet();
                gelenler.put(n, g);
                ui.post(() -> { teslimBekleyen.add(n); teslimBaslat(); });
            }
        }, "nsr-gelen").start();
    }

    private Gelen kopyala(Uri u, String ipucuMime) {
        try {
            ContentResolver cr = getContentResolver();
            String ad = null;
            if ("content".equals(u.getScheme())) {
                try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst()) ad = c.getString(0);
                } catch (Exception ignored) { }
            }
            if (ad == null) ad = u.getLastPathSegment();
            ad = adTemizle(ad);
            String mime = cr.getType(u);
            if (mime == null || mime.equals("application/octet-stream") || mime.equals("*/*")) {
                int n = ad.lastIndexOf('.');
                String m = n >= 0 ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(ad.substring(n + 1).toLowerCase(Locale.ROOT)) : null;
                mime = m != null ? m : (ipucuMime != null && !ipucuMime.contains("*") ? ipucuMime : "application/octet-stream");
            }
            File hedef = new File(gelenKlasor(), "g" + System.nanoTime());
            long toplam = 0;
            try (InputStream in = cr.openInputStream(u); OutputStream o = new FileOutputStream(hedef)) {
                if (in == null) return null;
                byte[] tampon = new byte[65536];
                int k;
                while ((k = in.read(tampon)) > 0) {
                    toplam += k;
                    if (toplam > GELEN_SINIR) { hedef.delete(); return null; }
                    o.write(tampon, 0, k);
                }
            }
            Gelen g = new Gelen();
            g.ad = ad; g.mime = mime; g.dosya = hedef;
            return g;
        } catch (Exception e) {
            return null;
        }
    }

    private static String js(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == '\u2028' || c == '\u2029') b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    /** Sayfa hazır olana dek (en çok ~90 sn) kısa aralıkla dener; nsrDosya yoksa sessiz geçer. */
    private void teslimBaslat() {
        if (teslimDonuyor) return;
        teslimDonuyor = true;
        teslimDene(0);
    }

    private void teslimDene(final int deneme) {
        if (teslimBekleyen.isEmpty()) { teslimDonuyor = false; return; }
        if (deneme > 300 || web == null) { teslimBekleyen.clear(); teslimDonuyor = false; return; }
        final int n = teslimBekleyen.get(0);
        final Gelen g = gelenler.get(n);
        if (g == null) { teslimBekleyen.remove(0); teslimDene(0); return; }
        String kod = "(function(){if(!document.documentElement.hasAttribute('data-hazir'))return 0;"
                + "if(typeof window.nsrDosya!=='function')return 2;"
                + "try{window.nsrDosya(" + js(g.ad) + "," + js(g.mime) + "," + js(KOK + "gelen/" + n) + ");}catch(e){}"
                + "return 1;})()";
        web.evaluateJavascript(kod, v -> {
            if ("0".equals(v)) {
                ui.postDelayed(() -> teslimDene(deneme + 1), 300);
            } else {
                teslimBekleyen.remove(0);
                teslimDene(0);
            }
        });
    }
}
