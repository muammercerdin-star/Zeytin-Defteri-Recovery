package androidx.core.view;

import androidx.core.graphics.Insets;

public class WindowInsetsCompat {
    public static final WindowInsetsCompat CONSUMED = new WindowInsetsCompat();

    public Insets getInsets(int typeMask) {
        return Insets.NONE;
    }

    public static final class Type {
        private Type() {
        }

        public static int statusBars() {
            return 1;
        }

        public static int navigationBars() {
            return 2;
        }

        public static int ime() {
            return 8;
        }

        public static int systemBars() {
            return 7;
        }
    }
}
