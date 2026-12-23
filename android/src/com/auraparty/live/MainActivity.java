package com.auraparty.live;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String VIRTUAL_HOST = "app.auraparty.local";
    private static int renderRecoveryCount = 0;
    private static final String CHANNEL_ID = "auraparty_alerts";
    private static final String VAULT_PREFS = "auraparty_vault";
    private static final int REQ_PERMISSIONS = 1001;
    private static final int REQ_FILE_CHOOSER = 1002;

    private WebView webView;
    private View nativeSplash;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private long launchTimeMs;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;
    private int notifySeq = 1;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        launchTimeMs = System.currentTimeMillis();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#16082e"));
            getWindow().setNavigationBarColor(Color.parseColor("#07040e"));
        }

        createNotificationChannel();
        ensureAudioMode();
        initTextToSpeech();

        FrameLayout root = new FrameLayout(this);
        GradientDrawable rootBg = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {
                Color.parseColor("#16082e"),
                Color.parseColor("#0a0317"),
                Color.parseColor("#07040e")
            }
        );
        root.setBackground(rootBg);

        // Enforce proper WindowInsets padding on Android 15 (SDK 35 edge-to-edge) & older devices
        // so status bar, navigation bar, notch cutout & IME keyboard never overlap WebView UI.
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                    );
                    android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                    v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                    return WindowInsets.CONSUMED;
                } else {
                    v.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom()
                    );
                    return insets.consumeSystemWindowInsets();
                }
            }
        });

        // Never enable remote WebView inspector in release builds
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(false);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0a0317"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        webView.addJavascriptInterface(new AuraNativeBridge(), "AuraNative");
        webView.setWebViewClient(new LocalAssetClient(getAssets()));
        webView.setWebChromeClient(new AuraChromeClient());

        nativeSplash = buildNativeSplashView();

        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));
        root.addView(nativeSplash, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController ctrl = getWindow().getInsetsController();
            if (ctrl != null) {
                ctrl.setSystemBarsAppearance(
                    0,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        }
        root.requestApplyInsets();
        webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html");
        requestRuntimePermissions();
    }

    private View buildNativeSplashView() {
        FrameLayout wrapper = new FrameLayout(this);
        wrapper.setBackgroundColor(Color.parseColor("#030d0b"));

        // Unified full-bleed Gemini 3D Aura Halo splash backdrop
        ImageView backdrop = new ImageView(this);
        backdrop.setImageResource(R.drawable.splash_royal_bg);
        backdrop.setScaleType(ImageView.ScaleType.CENTER_CROP);
        wrapper.addView(backdrop, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        View scrim = new View(this);
        GradientDrawable scrimGrad = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {
                Color.parseColor("#18030d0b"),
                Color.parseColor("#24030d0b"),
                Color.parseColor("#e0030d0b")
            }
        );
        scrim.setBackground(scrimGrad);
        wrapper.addView(scrim, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        float dp = getResources().getDisplayMetrics().density;

        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.VERTICAL);
        footer.setGravity(Gravity.CENTER_HORIZONTAL);
        footer.setAlpha(0.92f);

        TextView title = new TextView(this);
        title.setText("AURAPARTY");
        title.setTextColor(Color.parseColor("#fef0b8"));
        title.setTextSize(26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            title.setLetterSpacing(0.26f);
        }
        title.setGravity(Gravity.CENTER);
        title.setShadowLayer(12 * dp, 0f, 3 * dp, Color.parseColor("#88000000"));
        footer.addView(title);

        TextView sub = new TextView(this);
        sub.setText("LIVE VOICE • ROYAL STAGE");
        sub.setTextColor(Color.parseColor("#6ee7b7"));
        sub.setTextSize(10.5f);
        sub.setTypeface(Typeface.DEFAULT_BOLD);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            sub.setLetterSpacing(0.2f);
        }
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subParams.topMargin = (int) (6 * dp);
        subParams.bottomMargin = (int) (20 * dp);
        footer.addView(sub, subParams);

        // Slim liquid-gold capsule sweep track (replaces jarring white spinner + box crest)
        int trackW = (int) (156 * dp);
        int barW = (int) (68 * dp);
        int barH = (int) (3.5f * dp);
        FrameLayout track = new FrameLayout(this);
        GradientDrawable trackBg = new GradientDrawable();
        trackBg.setColor(Color.parseColor("#246ee7b7"));
        trackBg.setCornerRadius(99 * dp);
        track.setBackground(trackBg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            track.setClipToOutline(true);
        }

        View shimmerBar = new View(this);
        GradientDrawable barGrad = new GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT,
            new int[] {
                Color.parseColor("#00f5c242"),
                Color.parseColor("#f5c242"),
                Color.parseColor("#fffbeb"),
                Color.parseColor("#00f5c242")
            }
        );
        barGrad.setCornerRadius(99 * dp);
        shimmerBar.setBackground(barGrad);
        track.addView(shimmerBar, new FrameLayout.LayoutParams(barW, barH));

        ObjectAnimator sweep = ObjectAnimator.ofFloat(shimmerBar, "translationX", -barW, trackW);
        sweep.setDuration(1300);
        sweep.setRepeatCount(ValueAnimator.INFINITE);
        sweep.start();

        LinearLayout.LayoutParams trackParams = new LinearLayout.LayoutParams(trackW, barH);
        trackParams.bottomMargin = (int) (14 * dp);
        footer.addView(track, trackParams);

        TextView ver = new TextView(this);
        ver.setText("STABLE EDITION • v2.0.0");
        ver.setTextColor(Color.parseColor("#70fef0b8"));
        ver.setTextSize(9.5f);
        ver.setTypeface(Typeface.DEFAULT_BOLD);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            ver.setLetterSpacing(0.16f);
        }
        footer.addView(ver);

        FrameLayout.LayoutParams footerParams = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
        );
        footerParams.bottomMargin = (int) (50 * dp);
        wrapper.addView(footer, footerParams);

        return wrapper;
    }

    private void hideNativeSplash() {
        if (nativeSplash == null || nativeSplash.getVisibility() != View.VISIBLE) return;
        long elapsed = System.currentTimeMillis() - launchTimeMs;
        long delay = Math.max(0, 280 - elapsed);
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() {
                if (nativeSplash != null && nativeSplash.getVisibility() == View.VISIBLE) {
                    nativeSplash.animate()
                        .alpha(0f)
                        .setDuration(260)
                        .withEndAction(new Runnable() {
                            @Override
                            public void run() {
                                if (nativeSplash != null) {
                                    nativeSplash.setVisibility(View.GONE);
                                }
                            }
                        })
                        .start();
                }
            }
        }, delay);
    }

    private void initTextToSpeech() {
        try {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    if (status == TextToSpeech.SUCCESS && tts != null) {
                        int res = tts.setLanguage(new Locale("en", "IN"));
                        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                            tts.setLanguage(Locale.US);
                        }
                        ttsReady = true;
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void ensureAudioMode() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.setMode(AudioManager.MODE_NORMAL);
                am.setSpeakerphoneOn(true);
            }
        } catch (Exception ignored) {
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "AuraParty Alerts & Gifts",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("Live gifts, lucky bags, messages and big wins");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void requestRuntimePermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        List<String> needed = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                needed.add("android.permission.POST_NOTIFICATIONS");
            }
        }
        if (!needed.isEmpty()) {
            requestPermissions(needed.toArray(new String[0]), REQ_PERMISSIONS);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERMISSIONS && pendingWebPermission != null) {
            final PermissionRequest req = pendingWebPermission;
            pendingWebPermission = null;
            List<String> grantedResources = new ArrayList<>();
            boolean hasAudio = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            boolean hasCamera = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
            for (String res : req.getResources()) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && hasAudio) {
                    grantedResources.add(res);
                } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && hasCamera) {
                    grantedResources.add(res);
                } else if (!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                    grantedResources.add(res);
                }
            }
            if (!grantedResources.isEmpty()) {
                req.grant(grantedResources.toArray(new String[0]));
            } else {
                req.deny();
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{ data.getData() };
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){ return window.__AURAPARTY_HANDLE_BACK__ ? Boolean(window.__AURAPARTY_HANDLE_BACK__()) : false; })()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if ("true".equals(value)) {
                            return;
                        }
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                moveTaskToBack(true);
                            }
                        });
                    }
                }
            );
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
            tts = null;
            ttsReady = false;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private class AuraNativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public void appReady() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    hideNativeSplash();
                }
            });
        }

        @JavascriptInterface
        public void saveVault(String key, String value) {
            if (key == null) return;
            SharedPreferences prefs = getSharedPreferences(VAULT_PREFS, Context.MODE_PRIVATE);
            if (value == null || value.isEmpty()) {
                prefs.edit().remove(key).apply();
            } else {
                prefs.edit().putString(key, value).apply();
            }
        }

        @JavascriptInterface
        public String loadVault(String key) {
            if (key == null) return "";
            SharedPreferences prefs = getSharedPreferences(VAULT_PREFS, Context.MODE_PRIVATE);
            return prefs.getString(key, "");
        }

        @JavascriptInterface
        public void removeVault(String key) {
            if (key == null) return;
            SharedPreferences prefs = getSharedPreferences(VAULT_PREFS, Context.MODE_PRIVATE);
            prefs.edit().remove(key).apply();
        }

        @JavascriptInterface
        public void requestAppPermissions() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    requestRuntimePermissions();
                }
            });
        }

        @JavascriptInterface
        public void vibrate(long ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(Math.max(15, Math.min(400, ms)), VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(Math.max(15, Math.min(400, ms)));
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void notify(String title, String body, String category) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;

                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, notifySeq, openIntent, flags);

                Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(MainActivity.this, CHANNEL_ID)
                    : new Notification.Builder(MainActivity.this);

                Notification notification = builder
                    .setContentTitle(title != null && !title.isEmpty() ? title : "AuraParty")
                    .setContentText(body != null ? body : "")
                    .setSmallIcon(R.drawable.ic_stat_aura)
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .build();

                nm.notify(notifySeq++, notification);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void speakText(final String text, final String gender) {
            if (!ttsReady || tts == null || text == null || text.trim().isEmpty()) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (tts != null && ttsReady) {
                            tts.setPitch("female".equalsIgnoreCase(gender) ? 1.15f : 0.96f);
                            tts.setSpeechRate(1.04f);
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ai_" + System.currentTimeMillis());
                            } else {
                                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void stopSpeech() {
            if (tts == null) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (tts != null) tts.stop();
                    } catch (Exception ignored) {}
                }
            });
        }
    }

    private class AuraChromeClient extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Uri origin = request.getOrigin();
                    if (origin == null || !VIRTUAL_HOST.equals(origin.getHost())) {
                        request.deny();
                        return;
                    }
                    boolean needsAudio = false;
                    boolean needsCamera = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) needsAudio = true;
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) needsCamera = true;
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && (
                        (needsAudio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) ||
                        (needsCamera && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                    )) {
                        pendingWebPermission = request;
                        requestRuntimePermissions();
                        return;
                    }
                    request.grant(request.getResources());
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = callback;
            try {
                Intent intent = params.createIntent();
                startActivityForResult(Intent.createChooser(intent, "Choose Media"), REQ_FILE_CHOOSER);
                return true;
            } catch (Exception e) {
                filePathCallback = null;
                return false;
            }
        }
    }

    private class LocalAssetClient extends WebViewClient {
        private final AssetManager assets;

        LocalAssetClient(AssetManager assets) {
            this.assets = assets;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            renderRecoveryCount = 0;
            hideNativeSplash();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) {
                return false;
            }
            Uri uri = request.getUrl();
            if (uri == null) return true;
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            if ("https".equals(scheme) && VIRTUAL_HOST.equals(uri.getHost())) {
                return false;
            }
            if ("https".equals(scheme) || "http".equals(scheme) || "mailto".equals(scheme)) {
                try {
                    Intent ext = new Intent(Intent.ACTION_VIEW, uri);
                    ext.addCategory(Intent.CATEGORY_BROWSABLE);
                    startActivity(ext);
                } catch (Exception ignored) {
                }
                return true;
            }
            // Block file://, javascript:, content:// navigation attempts
            return true;
        }

        @Override
        public boolean onRenderProcessGone(final WebView view, RenderProcessGoneDetail detail) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                return false;
            }
            if (renderRecoveryCount >= 3) {
                return false;
            }
            renderRecoveryCount++;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (view != null) {
                            android.view.ViewParent p = view.getParent();
                            if (p instanceof android.view.ViewGroup) {
                                ((android.view.ViewGroup) p).removeView(view);
                            }
                            view.destroy();
                        }
                        if (webView == view) {
                            webView = null;
                        }
                    } catch (Throwable ignored) {}
                    Toast.makeText(MainActivity.this, "Recovering display...", Toast.LENGTH_SHORT).show();
                    recreate();
                }
            });
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !VIRTUAL_HOST.equals(uri.getHost())) {
                return null;
            }
            String path = uri.getPath();
            if (path == null || path.equals("/") || path.isEmpty()) {
                path = "/index.html";
            }
            if (path.contains("..") || path.contains("\\")) {
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, null);
            }
            if (path.startsWith("/")) {
                path = path.substring(1);
            }
            while (path.startsWith("./")) {
                path = path.substring(2);
            }
            String assetPath = "www/" + path;
            try {
                String mime = guessMime(path);
                String encoding = isTextMime(mime) ? "UTF-8" : null;
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", "https://" + VIRTUAL_HOST);
                headers.put("Accept-Ranges", "bytes");

                String rangeHdr = request.getRequestHeaders() != null ? request.getRequestHeaders().get("Range") : null;
                if (rangeHdr != null && rangeHdr.startsWith("bytes=")) {
                    byte[] full = readAllBytes(assets.open(assetPath));
                    int total = full.length;
                    String spec = rangeHdr.substring(6).split(",")[0].trim();
                    String[] parts = spec.split("-", -1);
                    int start = parts[0].isEmpty() ? 0 : Integer.parseInt(parts[0]);
                    int end = (parts.length > 1 && !parts[1].isEmpty()) ? Math.min(total - 1, Integer.parseInt(parts[1])) : (total - 1);
                    if (start < 0 || start >= total || end < start) {
                        headers.put("Content-Range", "bytes */" + total);
                        return new WebResourceResponse("text/plain", "UTF-8", 416, "Range Not Satisfiable", headers, new java.io.ByteArrayInputStream(new byte[0]));
                    }
                    int len = end - start + 1;
                    headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                    headers.put("Content-Length", String.valueOf(len));
                    return new WebResourceResponse(mime, encoding, 206, "Partial Content", headers, new java.io.ByteArrayInputStream(full, start, len));
                }

                InputStream stream = assets.open(assetPath);
                return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
            } catch (IOException e) {
                try {
                    InputStream indexStream = assets.open("www/index.html");
                    return new WebResourceResponse("text/html", "UTF-8", 200, "OK", null, indexStream);
                } catch (IOException ignored) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
                }
            }
        }

        private String guessMime(String path) {
            String p = path.toLowerCase();
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".json")) return "application/json";
            if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
            if (p.endsWith(".png")) return "image/png";
            if (p.endsWith(".webp")) return "image/webp";
            if (p.endsWith(".gif")) return "image/gif";
            if (p.endsWith(".svg")) return "image/svg+xml";
            if (p.endsWith(".mp4") || p.endsWith(".m4v")) return "video/mp4";
            if (p.endsWith(".webm")) return "video/webm";
            if (p.endsWith(".mp3")) return "audio/mpeg";
            if (p.endsWith(".m4a")) return "audio/mp4";
            if (p.endsWith(".ogg")) return "audio/ogg";
            if (p.endsWith(".wav")) return "audio/wav";
            if (p.endsWith(".woff2")) return "font/woff2";
            if (p.endsWith(".wasm")) return "application/wasm";
            return "application/octet-stream";
        }

        private boolean isTextMime(String mime) {
            return mime.startsWith("text/")
                || mime.equals("application/javascript")
                || mime.equals("application/json")
                || mime.equals("image/svg+xml");
        }

        private byte[] readAllBytes(InputStream in) throws IOException {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            in.close();
            return out.toByteArray();
        }
    }
}
