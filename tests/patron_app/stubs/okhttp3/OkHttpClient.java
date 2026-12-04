package okhttp3;
/** Derleme stub'ı. */
public class OkHttpClient {
    public Call newCall(Request request) { return null; }
    public Builder newBuilder() { return new Builder(); }
    public static final class Builder {
        public Builder() {}
        public Builder connectTimeout(long timeout, java.util.concurrent.TimeUnit unit) { return this; }
        public Builder readTimeout(long timeout, java.util.concurrent.TimeUnit unit) { return this; }
        public Builder writeTimeout(long timeout, java.util.concurrent.TimeUnit unit) { return this; }
        public Builder followRedirects(boolean followRedirects) { return this; }
        public Builder callTimeout(long timeout, java.util.concurrent.TimeUnit unit) { return this; }
        public OkHttpClient build() { return new OkHttpClient(); }
    }
}
