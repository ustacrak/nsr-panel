package io.github.ustacirak.nsrpanel;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.Locale;

/** Yalnız cache/paylas altındaki dosyaları paylaşma amacıyla sunan minik sağlayıcı. */
public class DosyaSaglayici extends ContentProvider {
    static final String YETKI = "io.github.ustacirak.nsrpanel.dosya";

    static File klasor(android.content.Context c) {
        File d = new File(c.getCacheDir(), "paylas");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    static Uri uriYap(String ad) {
        return new Uri.Builder().scheme("content").authority(YETKI).appendPath(ad).build();
    }

    private File coz(Uri uri) throws FileNotFoundException {
        String ad = uri.getLastPathSegment();
        if (ad == null || ad.contains("/") || ad.contains("\\") || ad.startsWith("."))
            throw new FileNotFoundException();
        File f = new File(klasor(getContext()), ad);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(coz(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) {
        String ad = uri.getLastPathSegment();
        if (ad == null) return "application/octet-stream";
        int i = ad.lastIndexOf('.');
        if (i >= 0) {
            String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ad.substring(i + 1).toLowerCase(Locale.ROOT));
            if (m != null) return m;
        }
        return "application/octet-stream";
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        try {
            File f = coz(uri);
            String[] kolon = projection != null ? projection
                    : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
            MatrixCursor c = new MatrixCursor(kolon, 1);
            Object[] satir = new Object[kolon.length];
            for (int i = 0; i < kolon.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(kolon[i])) satir[i] = f.getName();
                else if (OpenableColumns.SIZE.equals(kolon[i])) satir[i] = f.length();
            }
            c.addRow(satir);
            return c;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String selection, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String selection, String[] args) { return 0; }
}
