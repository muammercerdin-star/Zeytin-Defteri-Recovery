package android.view;
import android.content.Context;
public abstract class ViewGroup extends View {
    public ViewGroup(Context c) { super(c); }
    public void addView(View child) {}
    public void addView(View child, LayoutParams params) {}
    public void removeAllViews() {}
    public View getChildAt(int index) { return null; }
    public static class LayoutParams { public LayoutParams(int w, int h) {} }
    public static class MarginLayoutParams extends LayoutParams {
        public int leftMargin, topMargin, rightMargin, bottomMargin;
        public MarginLayoutParams(int w, int h) { super(w, h); }
    }
}
