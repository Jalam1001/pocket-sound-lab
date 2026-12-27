package org.pocketlab.soundlab;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Saves exported files to Download/SoundLab/, or to a document the user
 * chose. An existing file is never replaced unless the page asks again
 * after the user confirmed it.
 */
final class Exporter {
    static final String FOLDER = "SoundLab";

    static final class Pending { final String name, mime; final ByteArrayOutputStream buf = new ByteArrayOutputStream(); Pending(String n, String m) { name = n; mime = m; } }

    static JSONObject saveToDownloads(Context ctx, Pending p, boolean overwrite) throws Exception {
        JSONObject r = new JSONObject();
        byte[] data = p.buf.toByteArray();
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            Uri coll = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            String rel = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/";
            Uri existing = null;
            try (Cursor c = cr.query(coll, new String[]{MediaStore.MediaColumns._ID},
                    MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?", new String[]{p.name, rel}, null)) {
                if (c != null && c.moveToFirst()) existing = Uri.withAppendedPath(coll, String.valueOf(c.getLong(0)));
            }
            if (existing != null && !overwrite) return r.put("ok", false).put("exists", true);
            Uri uri = existing;
            if (uri == null) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, p.name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, p.mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                uri = cr.insert(coll, v);
                if (uri == null) return r.put("ok", false).put("error", "Android refused to create the file");
            }
            try (OutputStream o = cr.openOutputStream(uri, "wt")) { o.write(data); }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            String shown = p.name;
            try (Cursor c = cr.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) shown = c.getString(0); }
            return r.put("ok", true).put("path", "Download/" + FOLDER + "/" + shown);
        }
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER);
        if (!dir.isDirectory() && !dir.mkdirs()) return r.put("ok", false).put("needPermission", true);
        File f = new File(dir, p.name);
        if (f.exists() && !overwrite) return r.put("ok", false).put("exists", true);
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
        android.media.MediaScannerConnection.scanFile(ctx, new String[]{f.getAbsolutePath()}, new String[]{p.mime}, null);
        return r.put("ok", true).put("path", "Download/" + FOLDER + "/" + p.name);
    }

    static JSONObject saveToUri(Context ctx, Pending p, Uri uri) throws Exception {
        try (OutputStream o = ctx.getContentResolver().openOutputStream(uri, "wt")) { o.write(p.buf.toByteArray()); }
        return new JSONObject().put("ok", true).put("path", uri.getLastPathSegment());
    }
}
