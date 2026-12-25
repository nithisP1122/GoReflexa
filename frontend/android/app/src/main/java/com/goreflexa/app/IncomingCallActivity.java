package com.goreflexa.app;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Lock-screen full-screen incoming call screen (invoked only when Android permits USE_FULL_SCREEN_INTENT).
 * Displays caller identity, avatar, call type, Accept/Decline actions, and closes immediately
 * if the caller cancels or the call is answered/declined from another surface.
 */
public class IncomingCallActivity extends Activity {
    public static final String ACTION_CLOSE_INCOMING_CALL = "com.goreflexa.app.ACTION_CLOSE_INCOMING_CALL";
    private static final long AUTO_DISMISS_MS = 46_000L;

    private String activeCallKey = "";
    private final Handler timeoutHandler = new Handler(Looper.getMainLooper());
    private final Runnable timeoutRunnable = () -> {
        RingtonePlayerManager.stop();
        finishSafely();
    };
    private BroadcastReceiver closeReceiver;

    public static void broadcastClose(Context context, String callKey) {
        if (context == null) return;
        try {
            Intent intent = new Intent(ACTION_CLOSE_INCOMING_CALL);
            intent.setPackage(context.getPackageName());
            if (callKey != null && !callKey.isEmpty()) {
                intent.putExtra("callKey", callKey);
            }
            context.sendBroadcast(intent);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        renderFromIntent(getIntent());
        registerCloseReceiver();

        timeoutHandler.removeCallbacks(timeoutRunnable);
        timeoutHandler.postDelayed(timeoutRunnable, AUTO_DISMISS_MS);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        renderFromIntent(intent);
        timeoutHandler.removeCallbacks(timeoutRunnable);
        timeoutHandler.postDelayed(timeoutRunnable, AUTO_DISMISS_MS);
    }

    private void renderFromIntent(Intent intent) {
        if (intent == null) return;
        String callId = intent.getStringExtra("callId");
        String roomId = intent.getStringExtra("roomId");
        boolean isGroup = intent.getBooleanExtra("isGroup", false);
        String callerName = intent.getStringExtra("callerName");
        String callerAvatar = intent.getStringExtra("callerAvatar");
        String callType = intent.getStringExtra("callType");
        int notifId = intent.getIntExtra("notifId", 0);

        activeCallKey = (isGroup && roomId != null && !roomId.isEmpty())
                ? roomId
                : (callId != null ? callId : "");

        String displayName = (callerName != null && !callerName.trim().isEmpty())
                ? callerName.trim()
                : "GoReflexa Call";

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#0F2E2B"), Color.parseColor("#174F4B"), Color.parseColor("#0D1B21")}
        );
        root.setBackground(bg);
        root.setPadding(64, 96, 64, 96);

        TextView brandPill = new TextView(this);
        brandPill.setText("GOREFLEXA");
        brandPill.setTextColor(Color.parseColor("#DCE7DF"));
        brandPill.setTextSize(11f);
        brandPill.setLetterSpacing(0.18f);
        brandPill.setTypeface(Typeface.DEFAULT_BOLD);
        brandPill.setGravity(Gravity.CENTER);
        brandPill.setPadding(0, 0, 0, 18);
        root.addView(brandPill);

        TextView subtitle = new TextView(this);
        subtitle.setText(isGroup
                ? ("Incoming Group " + ("video".equals(callType) ? "Video" : "Voice") + " Call")
                : ("Incoming " + ("video".equals(callType) ? "Video" : "Voice") + " Call"));
        subtitle.setTextColor(Color.parseColor("#86EFAC"));
        subtitle.setTextSize(15f);
        subtitle.setTypeface(Typeface.DEFAULT_BOLD);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setPadding(0, 0, 0, 36);
        root.addView(subtitle);

        ImageView avatarView = new ImageView(this);
        int sizePx = Math.round(132 * getResources().getDisplayMetrics().density);
        LinearLayout.LayoutParams avatarParams = new LinearLayout.LayoutParams(sizePx, sizePx);
        avatarParams.gravity = Gravity.CENTER;
        avatarView.setLayoutParams(avatarParams);
        avatarView.setImageBitmap(buildInitialAvatar(displayName, sizePx));
        root.addView(avatarView);

        if (callerAvatar != null && !callerAvatar.trim().isEmpty()) {
            loadAvatarAsync(callerAvatar.trim(), sizePx, avatarView);
        }

        TextView title = new TextView(this);
        title.setText(displayName);
        title.setTextColor(Color.parseColor("#FAF7F0"));
        title.setTextSize(28f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setPadding(0, 28, 0, 12);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView statusHint = new TextView(this);
        statusHint.setText("Ringing...");
        statusHint.setTextColor(Color.parseColor("#DCE7DF"));
        statusHint.setTextSize(14f);
        statusHint.setGravity(Gravity.CENTER);
        statusHint.setPadding(0, 0, 0, 72);
        root.addView(statusHint);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER);

        Button declineBtn = new Button(this);
        declineBtn.setText("Decline");
        declineBtn.setAllCaps(false);
        declineBtn.setTextSize(16f);
        declineBtn.setTypeface(Typeface.DEFAULT_BOLD);
        declineBtn.setTextColor(Color.WHITE);
        GradientDrawable declineBg = new GradientDrawable();
        declineBg.setColor(Color.parseColor("#B91C1C"));
        declineBg.setCornerRadius(999f);
        declineBtn.setBackground(declineBg);
        declineBtn.setPadding(56, 32, 56, 32);
        declineBtn.setOnClickListener(v -> {
            Intent i = new Intent(this, CallActionReceiver.class);
            i.setAction(CallActionReceiver.ACTION_DECLINE);
            i.putExtra("callId", callId);
            i.putExtra("roomId", roomId);
            i.putExtra("isGroup", isGroup);
            i.putExtra("notifId", notifId);
            sendBroadcast(i);
            finishSafely();
        });
        LinearLayout.LayoutParams decLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        decLp.setMarginEnd(36);
        declineBtn.setLayoutParams(decLp);
        btnRow.addView(declineBtn);

        Button acceptBtn = new Button(this);
        acceptBtn.setText(isGroup ? "Join Call" : "Accept");
        acceptBtn.setAllCaps(false);
        acceptBtn.setTextSize(16f);
        acceptBtn.setTypeface(Typeface.DEFAULT_BOLD);
        acceptBtn.setTextColor(Color.WHITE);
        GradientDrawable acceptBg = new GradientDrawable();
        acceptBg.setColor(Color.parseColor("#10B981"));
        acceptBg.setCornerRadius(999f);
        acceptBtn.setBackground(acceptBg);
        acceptBtn.setPadding(64, 32, 64, 32);
        acceptBtn.setOnClickListener(v -> {
            Intent i = new Intent(this, CallActionReceiver.class);
            i.setAction(CallActionReceiver.ACTION_ACCEPT);
            i.putExtra("callId", callId);
            i.putExtra("roomId", roomId);
            i.putExtra("isGroup", isGroup);
            i.putExtra("notifId", notifId);
            sendBroadcast(i);
            finishSafely();
        });
        btnRow.addView(acceptBtn);

        root.addView(btnRow);
        setContentView(root);
    }

    private void registerCloseReceiver() {
        if (closeReceiver != null) return;
        closeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String key = intent != null ? intent.getStringExtra("callKey") : null;
                if (key == null || key.isEmpty() || key.equals(activeCallKey)) {
                    finishSafely();
                }
            }
        };
        IntentFilter filter = new IntentFilter(ACTION_CLOSE_INCOMING_CALL);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(closeReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(closeReceiver, filter);
        }
    }

    private void loadAvatarAsync(String urlStr, int sizePx, ImageView target) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(1500);
                conn.setReadTimeout(2000);
                conn.setDoInput(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap raw = BitmapFactory.decodeStream(is);
                    if (raw != null) {
                        Bitmap circular = toCircularBitmap(raw, sizePx);
                        runOnUiThread(() -> target.setImageBitmap(circular));
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private static Bitmap toCircularBitmap(Bitmap src, int sizePx) {
        Bitmap scaled = Bitmap.createScaledBitmap(src, sizePx, sizePx, true);
        Bitmap output = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        Rect rect = new Rect(0, 0, sizePx, sizePx);
        float r = sizePx / 2f;
        canvas.drawCircle(r, r, r, paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        canvas.drawBitmap(scaled, rect, rect, paint);

        Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(Math.max(4f, sizePx * 0.03f));
        ring.setColor(Color.parseColor("#86EFAC"));
        canvas.drawCircle(r, r, r - ring.getStrokeWidth() / 2f, ring);
        return output;
    }

    private static Bitmap buildInitialAvatar(String name, int sizePx) {
        Bitmap output = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        float r = sizePx / 2f;

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setColor(Color.parseColor("#236863"));
        canvas.drawCircle(r, r, r - 4f, bgPaint);

        Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        ringPaint.setStyle(Paint.Style.STROKE);
        ringPaint.setStrokeWidth(Math.max(4f, sizePx * 0.03f));
        ringPaint.setColor(Color.parseColor("#DCE7DF"));
        canvas.drawCircle(r, r, r - ringPaint.getStrokeWidth(), ringPaint);

        String initial = (name != null && !name.isEmpty()) ? name.substring(0, 1).toUpperCase() : "G";
        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setColor(Color.parseColor("#FAF7F0"));
        textPaint.setTextSize(sizePx * 0.42f);
        textPaint.setTypeface(Typeface.DEFAULT_BOLD);
        textPaint.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics fm = textPaint.getFontMetrics();
        float textY = r - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(initial, r, textY, textPaint);
        return output;
    }

    private void finishSafely() {
        timeoutHandler.removeCallbacks(timeoutRunnable);
        if (!isFinishing() && !isDestroyed()) {
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        timeoutHandler.removeCallbacks(timeoutRunnable);
        if (closeReceiver != null) {
            try {
                unregisterReceiver(closeReceiver);
            } catch (Exception ignored) {}
            closeReceiver = null;
        }
        super.onDestroy();
    }
}
