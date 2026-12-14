package com.zeytindefteri.app;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.io.InputStream;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;

/**
 * Galeriden seçilen resimdeki (ekran görüntüsü) kurulum QR'ını mevcut zxing-core ile okur.
 * Yeni bağımlılık ve depolama izni gerekmez: resim sistem seçicisinden (ACTION_GET_CONTENT) gelir.
 * Okunan metin hiçbir yere yazılmaz; yalnız çağırana döner.
 */
final class IstasyonQrResim {

    private static final int EN_BUYUK_KENAR = 1600;

    private IstasyonQrResim() {
    }

    /** Okunamazsa null döner. Arka plan iş parçacığında çağrılmalıdır. */
    static String oku(ContentResolver cr, Uri uri) {
        Bitmap resim = resimYukle(cr, uri);
        if (resim == null) {
            return null;
        }
        try {
            return coz(resim);
        } finally {
            resim.recycle();
        }
    }

    private static Bitmap resimYukle(ContentResolver cr, Uri uri) {
        BitmapFactory.Options sinir = new BitmapFactory.Options();
        sinir.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) {
                return null;
            }
            BitmapFactory.decodeStream(in, null, sinir);
        } catch (Exception e) {
            return null;
        }
        int kenar = Math.max(sinir.outWidth, sinir.outHeight);
        if (kenar <= 0) {
            return null;
        }
        int oran = 1;
        while (kenar / (oran * 2) >= EN_BUYUK_KENAR) {
            oran *= 2;
        }
        BitmapFactory.Options secenek = new BitmapFactory.Options();
        secenek.inSampleSize = oran;
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) {
                return null;
            }
            return BitmapFactory.decodeStream(in, null, secenek);
        } catch (Exception | OutOfMemoryError e) {
            return null;
        }
    }

    private static String coz(Bitmap resim) {
        int genislik = resim.getWidth();
        int yukseklik = resim.getHeight();
        int[] pikseller = new int[genislik * yukseklik];
        resim.getPixels(pikseller, 0, genislik, 0, 0, genislik, yukseklik);
        LuminanceSource kaynak = new RGBLuminanceSource(genislik, yukseklik, pikseller);
        Map<DecodeHintType, Object> ipucu = new EnumMap<>(DecodeHintType.class);
        ipucu.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        ipucu.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        String sonuc = dene(new BinaryBitmap(new HybridBinarizer(kaynak)), ipucu);
        if (sonuc != null) {
            return sonuc;
        }
        sonuc = dene(new BinaryBitmap(new GlobalHistogramBinarizer(kaynak)), ipucu);
        if (sonuc != null) {
            return sonuc;
        }
        return dene(new BinaryBitmap(new HybridBinarizer(kaynak.invert())), ipucu);
    }

    private static String dene(BinaryBitmap bit, Map<DecodeHintType, Object> ipucu) {
        try {
            Result r = new QRCodeReader().decode(bit, ipucu);
            return r == null ? null : r.getText();
        } catch (Exception e) {
            return null;
        }
    }
}
