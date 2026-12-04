package com.zeytindefteri.app;
/** İmza stub'ı: gerçek TezgahQrUi (ML Kit / ZXing) ile aynı API. */
public final class TezgahQrUi {
    public interface Result { void scanned(String text); }
    public interface Failure { void failed(String message); }
    public static void scan(android.app.Activity activity, Result result, Failure failure) {}
}
