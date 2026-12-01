package com.zeytindefteri.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/**
 * Alt menünün "yüzen ada" zemini: köşeleri yuvarlak kart, yumuşak gölge ve ince kenar. Ortadaki asistan düğmesi
 * adanın üst kenarından taşar; arkasında oyuk yoktur (düğmenin üst yarısının arkasında sayfa içeriği akar).
 */
final class NavAdaZemin extends View {

    private final Paint dolgu = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint kenar = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path yol = new Path();
    private final RectF kutu = new RectF();
    private final float kose;
    private final float golge;

    NavAdaZemin(Context c, int renk, int kenarRengi, float koseYaricapi, float golgeYaricapi) {
        super(c);
        this.kose = koseYaricapi;
        this.golge = golgeYaricapi;
        dolgu.setColor(renk);
        dolgu.setStyle(Paint.Style.FILL);
        // Gölge yalnız yazılımla çizilebilir (setShadowLayer); küçük bir alan olduğu için maliyeti önemsiz.
        dolgu.setShadowLayer(golgeYaricapi, 0f, golgeYaricapi / 3f, 0x66000000);
        kenar.setColor(kenarRengi);
        kenar.setStyle(Paint.Style.STROKE);
        kenar.setStrokeWidth(1f);
        setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float g = golge;
        kutu.set(g, g, getWidth() - g, getHeight() - g);
        if (kutu.width() <= 0 || kutu.height() <= 0) {
            return;
        }
        yol.reset();
        yol.addRoundRect(kutu, kose, kose, Path.Direction.CW);
        canvas.drawPath(yol, dolgu);
        canvas.drawPath(yol, kenar);
    }
}
