package com.zeytindefteri.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.Binarizer;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import java.io.InputStream;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;

/**
 * Galeriden seçilen fotoğraftaki QR'ı telefonda çözer (ZXing; internet gerekmez, resim hiçbir yere gönderilmez).
 * Arka planda çağrılmalı. Dönen: QR'ın ham metni ya da null (bulunamadı / okunamadı).
 */
final class SiraQrResim {

    private static final int[] BOYUTLAR = {1600, 900};

    private SiraQrResim() {
    }

    static String coz(Context c, Uri uri) {
        for (int boyut : BOYUTLAR) {
            Bitmap bmp = null;
            try {
                bmp = yukle(c, uri, boyut);
                if (bmp == null) {
                    return null;
                }
                String ham = bitmaptenOku(bmp);
                if (ham != null) {
                    return ham;
                }
            } catch (Exception | OutOfMemoryError e) {
                // Bir sonraki (daha küçük) boyutla dene.
            } finally {
                if (bmp != null) {
                    bmp.recycle();
                }
            }
        }
        return null;
    }

    private static Bitmap yukle(Context c, Uri uri, int enBuyuk) throws Exception {
        BitmapFactory.Options sinir = new BitmapFactory.Options();
        sinir.inJustDecodeBounds = true;
        try (InputStream in = c.getContentResolver().openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, sinir);
        }
        if (sinir.outWidth <= 0 || sinir.outHeight <= 0) {
            return null;
        }
        int oran = 1;
        int uzun = Math.max(sinir.outWidth, sinir.outHeight);
        while (uzun / (oran * 2) >= enBuyuk) {
            oran *= 2;
        }
        BitmapFactory.Options op = new BitmapFactory.Options();
        op.inSampleSize = oran;
        try (InputStream in = c.getContentResolver().openInputStream(uri)) {
            return BitmapFactory.decodeStream(in, null, op);
        }
    }

    private static String bitmaptenOku(Bitmap bmp) {
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        int[] pikseller = new int[w * h];
        bmp.getPixels(pikseller, 0, w, 0, 0, w, h);
        LuminanceSource kaynak = new RGBLuminanceSource(w, h, pikseller);

        Map<DecodeHintType, Object> ipucu = new EnumMap<>(DecodeHintType.class);
        ipucu.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        ipucu.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);

        String ham = dene(new HybridBinarizer(kaynak), ipucu);
        if (ham != null) {
            return ham;
        }
        return dene(new GlobalHistogramBinarizer(kaynak), ipucu);
    }

    private static String dene(Binarizer ikili, Map<DecodeHintType, Object> ipucu) {
        try {
            MultiFormatReader okuyucu = new MultiFormatReader();
            Result sonuc = okuyucu.decode(new BinaryBitmap(ikili), ipucu);
            return sonuc == null ? null : sonuc.getText();
        } catch (Exception e) {
            return null;
        }
    }
}
