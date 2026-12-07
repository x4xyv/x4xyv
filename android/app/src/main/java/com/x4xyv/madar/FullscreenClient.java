package com.x4xyv.madar;

import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/** Capacitor يلغي ملء الشاشة. نسمح به هنا للمحاضرات ولأنماط التركيز. */
class FullscreenClient extends BridgeWebChromeClient {

    private final Window window;
    private View full;
    private CustomViewCallback callback;

    FullscreenClient(Bridge bridge) {
        super(bridge);
        window = bridge.getActivity().getWindow();
    }

    @Override
    public void onShowCustomView(View view, CustomViewCallback done) {
        if (full != null) {
            done.onCustomViewHidden();
            return;
        }
        full = view;
        callback = done;
        view.setBackgroundColor(Color.BLACK);
        root().addView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onHideCustomView() {
        if (full == null) {
            return;
        }
        root().removeView(full);
        full = null;
        callback.onCustomViewHidden();
        callback = null;
        WindowCompat.getInsetsController(window, window.getDecorView()).show(WindowInsetsCompat.Type.systemBars());
    }

    private ViewGroup root() {
        return (ViewGroup) window.getDecorView();
    }
}
