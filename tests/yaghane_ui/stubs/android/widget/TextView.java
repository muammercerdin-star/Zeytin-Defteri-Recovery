package android.widget;
import android.content.Context;
public class TextView extends android.view.View {
    public TextView(Context c) { super(c); }
    public final void setText(CharSequence t) {}
    public CharSequence getText() { return ""; }
    public void setTextSize(float sp) {}
    public void setTextColor(int c) {}
    public void setTypeface(android.graphics.Typeface t) {}
    public void setGravity(int g) {}
    public void setLineSpacing(float add, float mult) {}
    public void setMinHeight(int h) {}
    public void setSingleLine(boolean s) {}
    public final void setHint(CharSequence h) {}
    public final void setHintTextColor(int c) {}
    public void setInputType(int t) {}
    public void addTextChangedListener(android.text.TextWatcher w) {}
}
