package okhttp3;
/** Derleme stub'ı. */
public final class Request {
    private Request() {}
    public static class Builder {
        public Builder() {}
        public Builder url(String url) { return this; }
        public Builder header(String name, String value) { return this; }
        public Builder get() { return this; }
        public Builder post(RequestBody body) { return this; }
        public Builder delete(RequestBody body) { return this; }
        public Request build() { return new Request(); }
    }
}
