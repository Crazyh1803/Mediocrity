package com.mediocrity.game;

import android.annotation.SuppressLint;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.service.wallpaper.WallpaperService;
import android.view.SurfaceHolder;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Live wallpaper that hosts the web game's zen mode (wallpaper flag set, so
 * no weights are dropped). Only compiled in the liveWallpaper flavor
 * (-PliveWallpaper=true); the default build does not include it.
 *
 * The WebView is never attached to a window: it is laid out at the surface
 * size and drawn onto the wallpaper surface on a timer while visible.
 */
public class ZenWallpaperService extends WallpaperService {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String START_URL = ORIGIN + "/assets/www/index.html?wallpaper=1";
    private static final long FRAME_MS = 33;
    private static final String START_ZEN_JS =
            "(function(){var m=window.Mediocrity;"
                    + "if(m&&m.app&&m.app.startMode){m.app.startMode('zen');}})();";

    @Override
    public Engine onCreateEngine() {
        return new ZenEngine();
    }

    private class ZenEngine extends Engine {
        private final Handler handler = new Handler(Looper.getMainLooper());
        private WebView webView;
        private WebViewAssetLoader assetLoader;
        private String shimSource = "";
        private boolean shimAtDocumentStart;
        private boolean visible;
        private int width;
        private int height;

        private final Runnable drawFrame = new Runnable() {
            @Override
            public void run() {
                drawWebView();
                if (visible && webView != null) {
                    handler.postDelayed(this, FRAME_MS);
                }
            }
        };

        @SuppressLint("SetJavaScriptEnabled")
        @Override
        public void onCreate(SurfaceHolder surfaceHolder) {
            super.onCreate(surfaceHolder);
            setTouchEventsEnabled(false);

            assetLoader = new WebViewAssetLoader.Builder()
                    .setDomain(HOST)
                    .addPathHandler("/assets/",
                            new WebViewAssetLoader.AssetsPathHandler(ZenWallpaperService.this))
                    .build();

            webView = new WebView(ZenWallpaperService.this);
            webView.setBackgroundColor(Color.parseColor("#2B2825"));
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);

            shimSource = readRawText(R.raw.lifecycle_shim);
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(
                        webView, shimSource, Collections.singleton(ORIGIN));
                shimAtDocumentStart = true;
            }

            webView.setWebViewClient(new WebViewClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(
                        WebView view, WebResourceRequest request) {
                    return assetLoader.shouldInterceptRequest(request.getUrl());
                }

                @Override
                public boolean shouldOverrideUrlLoading(
                        @NonNull WebView view, @NonNull WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    return !(uri != null && HOST.equals(uri.getHost()));
                }

                @Override
                public void onPageStarted(WebView view, String url, android.graphics.Bitmap f) {
                    super.onPageStarted(view, url, f);
                    if (!shimAtDocumentStart && !shimSource.isEmpty()) {
                        view.evaluateJavascript(shimSource, null);
                    }
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    view.evaluateJavascript(START_ZEN_JS, null);
                }
            });

            webView.loadUrl(START_URL);
        }

        @Override
        public void onSurfaceChanged(SurfaceHolder holder, int format, int w, int h) {
            super.onSurfaceChanged(holder, format, w, h);
            width = w;
            height = h;
            if (webView != null) {
                webView.measure(
                        android.view.View.MeasureSpec.makeMeasureSpec(w, android.view.View.MeasureSpec.EXACTLY),
                        android.view.View.MeasureSpec.makeMeasureSpec(h, android.view.View.MeasureSpec.EXACTLY));
                webView.layout(0, 0, w, h);
            }
        }

        @Override
        public void onVisibilityChanged(boolean isVisible) {
            visible = isVisible;
            if (webView == null) {
                return;
            }
            handler.removeCallbacks(drawFrame);
            if (isVisible) {
                webView.onResume();
                webView.resumeTimers();
                webView.evaluateJavascript(
                        "window.__mediocrityAndroid && window.__mediocrityAndroid.resume();", null);
                handler.post(drawFrame);
            } else {
                webView.evaluateJavascript(
                        "window.__mediocrityAndroid && window.__mediocrityAndroid.pause();", null);
                webView.onPause();
                webView.pauseTimers();
            }
        }

        @Override
        public void onSurfaceDestroyed(SurfaceHolder holder) {
            visible = false;
            handler.removeCallbacks(drawFrame);
            super.onSurfaceDestroyed(holder);
        }

        @Override
        public void onDestroy() {
            visible = false;
            handler.removeCallbacksAndMessages(null);
            if (webView != null) {
                webView.destroy();
                webView = null;
            }
            super.onDestroy();
        }

        private void drawWebView() {
            if (webView == null || width <= 0 || height <= 0) {
                return;
            }
            SurfaceHolder holder = getSurfaceHolder();
            Canvas canvas = null;
            try {
                canvas = holder.lockCanvas();
                if (canvas != null) {
                    webView.draw(canvas);
                }
            } catch (IllegalStateException | IllegalArgumentException ignored) {
                // Surface went away between frames.
            } finally {
                if (canvas != null) {
                    try {
                        holder.unlockCanvasAndPost(canvas);
                    } catch (IllegalStateException | IllegalArgumentException ignored) {
                        // Ignore.
                    }
                }
            }
        }
    }

    private String readRawText(int resId) {
        try (InputStream in = getResources().openRawResource(resId);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int n;
            while ((n = in.read(buffer)) != -1) {
                out.write(buffer, 0, n);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            return "";
        }
    }
}
