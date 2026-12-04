package com.zeytindefteri.app;
/** İmza stub'ı: gerçek TezgahWebService (Android Service) ile aynı statik API. */
public final class TezgahWebService {
    public static synchronized void launch(android.app.Activity activity, TezgahWebPhone.Qr qr, String owner, String name, boolean full) {}
    public static boolean running(String owner) { return false; }
    public static boolean connected(String owner) { return false; }
    public static boolean connected(String owner, String id) { return false; }
    public static boolean running(String owner, String id) { return false; }
    public static String diagnosis(String owner) { return ""; }
    public static long sinceMs(String owner) { return 0; }
    public static boolean writable(String owner) { return false; }
    public static void downgrade(String owner) {}
    public static void disconnect(android.content.Context context) {}
    public static boolean hasReview(String owner) { return false; }
    public static void review(android.app.Activity activity, String owner) {}
    public static String lastTrace(String owner) { return ""; }
}
