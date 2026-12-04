package android.view;
public interface WindowManager {
    class LayoutParams extends ViewGroup.LayoutParams {
        public static final int FLAG_SECURE = 0x00002000;
        public LayoutParams() { super(-1, -1); }
    }
}
