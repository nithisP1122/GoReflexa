package com.goreflexa.app;

import android.app.Activity;
import android.content.Context;
import com.razorpay.Checkout;
import com.razorpay.PaymentData;
import org.json.JSONObject;

/**
 * Official Razorpay Android Standard Checkout SDK Manager for GoReflexa.
 * Strictly receives only public keyId and backend-created orderId from WebView.
 * Never embeds or handles server API secrets on Android.
 */
public class RazorpayNativeManager {
    public interface EventEmitter {
        void emit(JSONObject detail);
    }

    private final EventEmitter emitter;
    private volatile String activeOrderId = "";

    public RazorpayNativeManager(Context context, EventEmitter emitter) {
        this.emitter = emitter;
        try {
            Checkout.preload(context.getApplicationContext());
        } catch (Exception ignored) {}
    }

    public void openCheckout(Activity activity, String optionsJson) {
        if (activity == null || activity.isFinishing()) {
            emitError("failed", -1, "", "Unable to launch checkout because the screen is closing.");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                JSONObject options = new JSONObject(optionsJson != null ? optionsJson : "{}");
                String keyId = options.optString("key", "").trim();
                String orderId = options.optString("order_id", "").trim();
                activeOrderId = orderId;

                if (keyId.isEmpty() || orderId.isEmpty()) {
                    emitError("failed", -1, orderId, "Missing Razorpay order details. Please retry.");
                    return;
                }

                Checkout checkout = new Checkout();
                checkout.setKeyID(keyId);
                checkout.setImage(R.mipmap.ic_launcher);

                // Ensure GoReflexa brand color and retry defaults are set cleanly
                if (!options.has("theme")) {
                    JSONObject theme = new JSONObject();
                    theme.put("color", "#A63D46");
                    options.put("theme", theme);
                }
                if (!options.has("retry")) {
                    JSONObject retry = new JSONObject();
                    retry.put("enabled", true);
                    retry.put("max_count", 2);
                    options.put("retry", retry);
                }

                checkout.open(activity, options);
            } catch (Exception e) {
                emitError(
                        "failed",
                        -1,
                        activeOrderId,
                        "Could not open Razorpay Checkout: " + (e.getMessage() != null ? e.getMessage() : "unexpected error")
                );
            }
        });
    }

    public void handlePaymentSuccess(String razorpayPaymentId, PaymentData paymentData) {
        try {
            String orderId = activeOrderId;
            String paymentId = razorpayPaymentId != null ? razorpayPaymentId.trim() : "";
            String signature = "";

            if (paymentData != null) {
                if (paymentData.getOrderId() != null && !paymentData.getOrderId().trim().isEmpty()) {
                    orderId = paymentData.getOrderId().trim();
                }
                if (paymentData.getPaymentId() != null && !paymentData.getPaymentId().trim().isEmpty()) {
                    paymentId = paymentData.getPaymentId().trim();
                }
                if (paymentData.getSignature() != null && !paymentData.getSignature().trim().isEmpty()) {
                    signature = paymentData.getSignature().trim();
                }
            }

            JSONObject detail = new JSONObject();
            detail.put("type", "success");
            detail.put("razorpay_order_id", orderId);
            detail.put("razorpay_payment_id", paymentId);
            detail.put("razorpay_signature", signature);
            activeOrderId = "";
            emitter.emit(detail);
        } catch (Exception e) {
            emitError("failed", -1, activeOrderId, "Payment succeeded at gateway, but client handoff failed. Check payment history.");
        }
    }

    public void handlePaymentError(int code, String response, PaymentData paymentData) {
        String orderId = activeOrderId;
        if (paymentData != null && paymentData.getOrderId() != null && !paymentData.getOrderId().trim().isEmpty()) {
            orderId = paymentData.getOrderId().trim();
        }
        activeOrderId = "";

        String parsedDescription = extractErrorDescription(response);
        if (code == Checkout.PAYMENT_CANCELED) {
            emitError(
                    "cancelled",
                    code,
                    orderId,
                    parsedDescription != null && !parsedDescription.isEmpty()
                            ? parsedDescription
                            : "Payment was cancelled before completion. Your account status was not changed."
            );
            return;
        }

        if (code == Checkout.NETWORK_ERROR) {
            emitError(
                    "failed",
                    code,
                    orderId,
                    "Network connection was interrupted during payment. Please check your internet connection and try again."
            );
            return;
        }

        emitError(
                "failed",
                code,
                orderId,
                parsedDescription != null && !parsedDescription.isEmpty()
                        ? parsedDescription
                        : "Payment failed at Razorpay checkout. Please try another payment method."
        );
    }

    private String extractErrorDescription(String rawResponse) {
        if (rawResponse == null || rawResponse.trim().isEmpty()) return "";
        String trimmed = rawResponse.trim();
        if (trimmed.startsWith("{")) {
            try {
                JSONObject json = new JSONObject(trimmed);
                JSONObject errObj = json.optJSONObject("error");
                if (errObj != null) {
                    String desc = errObj.optString("description", "").trim();
                    if (!desc.isEmpty()) return desc;
                    String reason = errObj.optString("reason", "").trim();
                    if (!reason.isEmpty()) return reason;
                }
                String msg = json.optString("message", "").trim();
                if (!msg.isEmpty()) return msg;
            } catch (Exception ignored) {}
        }
        return trimmed;
    }

    private void emitError(String type, int code, String orderId, String message) {
        try {
            JSONObject detail = new JSONObject();
            detail.put("type", type);
            detail.put("code", code);
            detail.put("orderId", orderId != null ? orderId : "");
            detail.put("message", message != null ? message : "Payment could not be completed.");
            emitter.emit(detail);
        } catch (Exception ignored) {}
    }
}
