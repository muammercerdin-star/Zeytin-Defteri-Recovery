package android.view;
import android.content.Context;
import android.graphics.drawable.Drawable;
public class View {
    public static final int VISIBLE = 0; public static final int GONE = 8;
    public interface OnClickListener { void onClick(View v); }
    public View(Context c) {}
    public final Context getContext() { return null; }
    public void setOnClickListener(OnClickListener l) {}
    public void setContentDescription(CharSequence d) {}
    public void setBackground(Drawable d) {}
    public void setBackgroundColor(int c) {}
    public void setPadding(int l, int t, int r, int b) {}
    public void setVisibility(int v) {}
    public int getVisibility() { return VISIBLE; }
    public void setTag(Object tag) {}
    public void setMinimumHeight(int h) {}
    public void setEnabled(boolean enabled) {}
    public void setAlpha(float alpha) {}
    public boolean post(Runnable is) { return true; }
    public void scrollTo(int x, int y) {}
    public final int getLeft() { return 0; }
    public void setHorizontalScrollBarEnabled(boolean b) {}
    public final <T extends View> T findViewWithTag(Object tag) { return null; }
}
