package android.app;
import android.content.Intent;
import android.os.Bundle;
public class Activity extends android.content.Context {
    protected void onCreate(Bundle savedInstanceState) {}
    protected void onResume() {}
    protected void onPause() {}
    public final void requestPermissions(String[] permissions, int requestCode) {}
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {}
    protected void onDestroy() {}
    public android.view.Window getWindow() { return null; }
    public Intent getIntent() { return null; }
    public void finish() {}
    public boolean isFinishing() { return false; }
    public boolean isTaskRoot() { return false; }
    public void onBackPressed() {}
    public void overridePendingTransition(int enter, int exit) {}
    public void setContentView(android.view.View v) {}
}
