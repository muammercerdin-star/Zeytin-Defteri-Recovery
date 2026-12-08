package android.content;

public class ClipData {
    public int getItemCount() {
        return 0;
    }

    public Item getItemAt(int index) {
        return new Item();
    }

    public static class Item {
        public CharSequence coerceToText(Context context) {
            return "";
        }
    }
}
