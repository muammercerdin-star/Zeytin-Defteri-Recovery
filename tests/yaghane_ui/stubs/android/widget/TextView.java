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
    public interface OnEditorActionListener {
        boolean onEditorAction(TextView v, int actionId, android.view.KeyEvent event);
    }
    public void setMinHeight(int h) {}
    public void setMinWidth(int w) {}
    public void setMinLines(int lines) {}
    public void setMaxLines(int lines) {}
    public void setImeOptions(int imeOptions) {}
    public void setOnEditorActionListener(OnEditorActionListener l) {}
    public void setSingleLine(boolean s) {}
    public final void setHint(CharSequence h) {}
    public final void setHintTextColor(int c) {}
    public void setInputType(int t) {}
    public void addTextChangedListener(android.text.TextWatcher w) {}
}
