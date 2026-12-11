package android.content;
public class Intent {
    public static final int FLAG_ACTIVITY_NEW_TASK = 0x10000000;
    public static final int FLAG_ACTIVITY_CLEAR_TASK = 0x00008000;
    public static final int FLAG_ACTIVITY_CLEAR_TOP = 0x04000000;
    public static final int FLAG_ACTIVITY_SINGLE_TOP = 0x20000000;
    public Intent(Context packageContext, Class<?> cls) {}
    public Intent(String action) {}
    public static final String ACTION_DIAL = "android.intent.action.DIAL";
    public Intent(String action, android.net.Uri uri) {}
    public Intent putExtra(String name, String value) { return this; }
    public Intent putExtra(String name, boolean value) { return this; }
    public Intent putExtra(String name, long value) { return this; }
    public Intent addFlags(int flags) { return this; }
    public String getStringExtra(String name) { return null; }
    public boolean getBooleanExtra(String name, boolean defaultValue) { return defaultValue; }
    public boolean hasExtra(String name) { return false; }
    public long getLongExtra(String name, long defaultValue) { return defaultValue; }
}
