package cn.traesite.funds;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.ViewGroup;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/**
 * 记账 PWA 的原生外壳（诊断版）。
 * 正常时与标准 TWA 行为一致：用 Custom Tabs 全屏打开已通过数字资产链接验证的站点。
 * 若 5 秒内没有成功离开启动页，就在当前页面显示设备诊断信息，便于定位白屏原因。
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    private boolean leftApp = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        try {
            super.onCreate(savedInstanceState);
        } catch (Throwable error) {
            showDiagnostics("启动时抛出异常", error);
            return;
        }
        // 成功拉起浏览器的标志是当前 Activity 进入 onStop；否则说明没有跳转成功
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (!leftApp && !isFinishing() && !isDestroyed()) {
                showDiagnostics("启动后 5 秒仍停留在启动页，没有成功打开网页", null);
            }
        }, 5000);
    }

    @Override
    protected void onStop() {
        super.onStop();
        leftApp = true;
    }

    private void showDiagnostics(String reason, Throwable error) {
        StringBuilder sb = new StringBuilder();
        sb.append("记账启动诊断\n\n");
        sb.append("原因：").append(reason).append("\n\n");
        if (error != null) {
            sb.append(error.toString()).append("\n\n");
        }
        sb.append("Android 版本：").append(Build.VERSION.RELEASE)
                .append("（API ").append(Build.VERSION.SDK_INT).append("）\n");
        sb.append("Chrome：").append(installed("com.android.chrome") ? "已安装" : "未安装").append("\n");
        sb.append("WebView：").append(
                installed("com.google.android.webview") || installed("com.android.webview")
                        ? "存在" : "未找到").append("\n\n");

        sb.append("支持 Custom Tabs 的应用：\n");
        List<ResolveInfo> services = getPackageManager().queryIntentServices(
                new Intent("android.support.customtabs.action.CustomTabsService"), 0);
        if (services.isEmpty()) {
            sb.append("  无\n");
        } else {
            for (ResolveInfo info : services) {
                sb.append("  - ").append(info.serviceInfo.packageName).append("\n");
            }
        }

        sb.append("\n请把这一屏截图发给开发者。\n");

        TextView view = new TextView(this);
        view.setText(sb.toString());
        view.setTextColor(Color.parseColor("#1A1D1F"));
        view.setBackgroundColor(Color.parseColor("#F5F6F8"));
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        view.setPadding(pad, pad, pad, pad);
        view.setTextIsSelectable(true);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#F5F6F8"));
        scroll.addView(view, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(scroll);
    }

    private boolean installed(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
