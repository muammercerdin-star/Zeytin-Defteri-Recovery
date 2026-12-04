package android.app;
/** Derleme stub'ı. */
public class NotificationManager {
    public static final int IMPORTANCE_HIGH = 4;
    public void createNotificationChannel(NotificationChannel channel) {}
    public boolean areNotificationsEnabled() { return true; }
    public void notify(String tag, int id, Notification notification) {}
    public void cancel(String tag, int id) {}
}
