package android.app;
/** Derleme stub'ı (Faz 3 patron bildirimi): yalnız kullanılan API, gerçek imzalarıyla. */
public class Notification {
    public static final int VISIBILITY_PRIVATE = 0;
    public static final String CATEGORY_EVENT = "event";
    @Deprecated
    public static final int PRIORITY_HIGH = 1;
    public abstract static class Style {
    }
    public static class BigTextStyle extends Style {
        public BigTextStyle() {}
        public BigTextStyle bigText(CharSequence cs) { return this; }
    }
    public static class Builder {
        public Builder(android.content.Context context, String channelId) {}
        @Deprecated
        public Builder(android.content.Context context) {}
        public Builder setSmallIcon(int icon) { return this; }
        public Builder setContentTitle(CharSequence title) { return this; }
        public Builder setContentText(CharSequence text) { return this; }
        public Builder setStyle(Style style) { return this; }
        public Builder setContentIntent(PendingIntent intent) { return this; }
        public Builder setAutoCancel(boolean autoCancel) { return this; }
        public Builder setCategory(String category) { return this; }
        public Builder setVisibility(int visibility) { return this; }
        public Builder setPublicVersion(Notification n) { return this; }
        public Builder setNumber(int number) { return this; }
        @Deprecated
        public Builder setPriority(int pri) { return this; }
        public Notification build() { return new Notification(); }
    }
}
