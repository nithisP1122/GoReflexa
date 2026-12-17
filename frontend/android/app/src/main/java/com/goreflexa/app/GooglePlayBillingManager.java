package com.goreflexa.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Google Play Billing Library v7 Manager for GoReflexa Android Subscriptions.
 *
 * Ensures Google Play policy compliance for apps distributed via Google Play:
 * - Uses official BillingClient.ProductType.SUBS for all digital subscriptions.
 * - Never activates subscriptions locally; emits purchase tokens to the WebView
 *   for strict server-side verification against Google Play Developer API.
 * - Supports pending purchases, purchase restoration, server-verified acknowledgement,
 *   and Google Play subscription management deep links.
 */
public final class GooglePlayBillingManager implements PurchasesUpdatedListener {
    private static final String TAG = "GoReflexaPlayBilling";

    public interface EventEmitter {
        void emit(JSONObject payload);
    }

    private final Context appContext;
    private final EventEmitter emitter;
    private final BillingClient billingClient;
    private final Map<String, ProductDetails> cachedProducts = new ConcurrentHashMap<>();
    private volatile boolean isConnecting = false;

    public GooglePlayBillingManager(@NonNull Context context, @NonNull EventEmitter emitter) {
        this.appContext = context.getApplicationContext();
        this.emitter = emitter;
        this.billingClient = BillingClient.newBuilder(this.appContext)
                .setListener(this)
                .enablePendingPurchases(
                        PendingPurchasesParams.newBuilder()
                                .enableOneTimeProducts()
                                .enablePrepaidPlans()
                                .build()
                )
                .build();
    }

    private void ensureConnected(@NonNull Runnable onReady, @Nullable Runnable onUnavailable) {
        if (billingClient.isReady()) {
            onReady.run();
            return;
        }
        if (isConnecting) {
            return;
        }
        isConnecting = true;
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                isConnecting = false;
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else {
                    Log.w(TAG, "Billing setup failed: " + billingResult.getResponseCode() + " " + billingResult.getDebugMessage());
                    if (onUnavailable != null) {
                        onUnavailable.run();
                    }
                    emitError(
                            "billing_unavailable",
                            billingResult.getResponseCode(),
                            "Google Play Billing is unavailable on this device right now."
                    );
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                isConnecting = false;
                Log.w(TAG, "Google Play Billing service disconnected.");
            }
        });
    }

    public void querySubscriptionProducts(@NonNull List<String> productIds) {
        if (productIds.isEmpty()) return;
        ensureConnected(
                () -> queryProductsInternal(productIds, null),
                () -> {
                    try {
                        JSONObject evt = new JSONObject();
                        evt.put("type", "products_loaded");
                        evt.put("products", new JSONArray());
                        evt.put("billingAvailable", false);
                        emitter.emit(evt);
                    } catch (Exception ignored) {}
                }
        );
    }

    private void queryProductsInternal(@NonNull List<String> productIds, @Nullable Runnable onDone) {
        List<QueryProductDetailsParams.Product> queryList = new ArrayList<>();
        for (String id : productIds) {
            if (id != null && !id.trim().isEmpty()) {
                queryList.add(
                        QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(id.trim())
                                .setProductType(BillingClient.ProductType.SUBS)
                                .build()
                );
            }
        }
        if (queryList.isEmpty()) return;

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(queryList)
                .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
            JSONArray outProducts = new JSONArray();
            if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && productDetailsList != null) {
                for (ProductDetails pd : productDetailsList) {
                    cachedProducts.put(pd.getProductId(), pd);
                    outProducts.put(serializeProductDetails(pd));
                }
            }
            try {
                JSONObject evt = new JSONObject();
                evt.put("type", "products_loaded");
                evt.put("billingAvailable", billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK);
                evt.put("responseCode", billingResult.getResponseCode());
                evt.put("products", outProducts);
                emitter.emit(evt);
            } catch (Exception ignored) {}

            if (onDone != null) {
                onDone.run();
            }
        });
    }

    public void launchSubscriptionPurchase(
            @NonNull Activity activity,
            @NonNull String productId,
            @Nullable String preferredOfferToken,
            @Nullable String obfuscatedUserId
    ) {
        String cleanProductId = productId.trim();
        ensureConnected(
                () -> {
                    ProductDetails cached = cachedProducts.get(cleanProductId);
                    if (cached != null) {
                        launchFlowWithDetails(activity, cached, preferredOfferToken, obfuscatedUserId);
                    } else {
                        queryProductsInternal(
                                Collections.singletonList(cleanProductId),
                                () -> {
                                    ProductDetails fetched = cachedProducts.get(cleanProductId);
                                    if (fetched != null) {
                                        launchFlowWithDetails(activity, fetched, preferredOfferToken, obfuscatedUserId);
                                    } else {
                                        emitError(
                                                "product_not_found",
                                                BillingClient.BillingResponseCode.ITEM_UNAVAILABLE,
                                                "Subscription product is not yet published in Google Play Console."
                                        );
                                    }
                                }
                        );
                    }
                },
                null
        );
    }

    private void launchFlowWithDetails(
            @NonNull Activity activity,
            @NonNull ProductDetails details,
            @Nullable String preferredOfferToken,
            @Nullable String obfuscatedUserId
    ) {
        List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) {
            emitError(
                    "offer_unavailable",
                    BillingClient.BillingResponseCode.ITEM_UNAVAILABLE,
                    "No active Google Play subscription offers are configured for this product."
            );
            return;
        }

        String chosenOfferToken = offers.get(0).getOfferToken();
        if (preferredOfferToken != null && !preferredOfferToken.trim().isEmpty()) {
            for (ProductDetails.SubscriptionOfferDetails offer : offers) {
                if (preferredOfferToken.trim().equals(offer.getOfferToken())) {
                    chosenOfferToken = offer.getOfferToken();
                    break;
                }
            }
        }

        BillingFlowParams.ProductDetailsParams productDetailsParams =
                BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .setOfferToken(chosenOfferToken)
                        .build();

        BillingFlowParams.Builder flowBuilder = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(productDetailsParams));

        if (obfuscatedUserId != null && !obfuscatedUserId.trim().isEmpty()) {
            flowBuilder.setObfuscatedAccountId(obfuscatedUserId.trim());
        }

        activity.runOnUiThread(() -> {
            BillingResult launchResult = billingClient.launchBillingFlow(activity, flowBuilder.build());
            if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                emitError(
                        "purchase_error",
                        launchResult.getResponseCode(),
                        "Could not open Google Play checkout right now."
                );
            }
        });
    }

    public void queryActiveSubscriptions() {
        ensureConnected(
                () -> {
                    QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                            .setProductType(BillingClient.ProductType.SUBS)
                            .build();
                    billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
                        JSONArray arr = new JSONArray();
                        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                            for (Purchase p : purchases) {
                                arr.put(serializePurchase(p));
                            }
                        }
                        try {
                            JSONObject evt = new JSONObject();
                            evt.put("type", "purchases_queried");
                            evt.put("responseCode", billingResult.getResponseCode());
                            evt.put("purchases", arr);
                            emitter.emit(evt);
                        } catch (Exception ignored) {}
                    });
                },
                null
        );
    }

    public void acknowledgePurchase(@NonNull String purchaseToken) {
        String clean = purchaseToken.trim();
        if (clean.isEmpty()) return;
        ensureConnected(
                () -> {
                    AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                            .setPurchaseToken(clean)
                            .build();
                    billingClient.acknowledgePurchase(params, billingResult -> {
                        try {
                            JSONObject evt = new JSONObject();
                            evt.put("type", "purchase_acknowledged");
                            evt.put("ok", billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK);
                            evt.put("responseCode", billingResult.getResponseCode());
                            emitter.emit(evt);
                        } catch (Exception ignored) {}
                    });
                },
                null
        );
    }

    public void openSubscriptionManagement(@NonNull Activity activity, @Nullable String productId) {
        String pkg = appContext.getPackageName();
        String url = (productId != null && !productId.trim().isEmpty())
                ? "https://play.google.com/store/account/subscriptions?sku="
                        + Uri.encode(productId.trim())
                        + "&package="
                        + Uri.encode(pkg)
                : "https://play.google.com/store/account/subscriptions";
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception e) {
                Log.w(TAG, "Unable to open Google Play subscription management: " + e.getMessage());
            }
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, @Nullable List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase purchase : purchases) {
                try {
                    JSONObject evt = new JSONObject();
                    evt.put("type", "purchase_updated");
                    evt.put("purchase", serializePurchase(purchase));
                    emitter.emit(evt);
                } catch (Exception ignored) {}
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            try {
                JSONObject evt = new JSONObject();
                evt.put("type", "purchase_cancelled");
                evt.put("message", "Google Play purchase was cancelled before completion.");
                emitter.emit(evt);
            } catch (Exception ignored) {}
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            try {
                JSONObject evt = new JSONObject();
                evt.put("type", "already_owned");
                evt.put("message", "You already own this Google Play subscription. Restoring your active purchase...");
                emitter.emit(evt);
            } catch (Exception ignored) {}
            queryActiveSubscriptions();
        } else {
            emitError("purchase_error", code, "Google Play payment could not be completed. Please try again.");
        }
    }

    private JSONObject serializeProductDetails(ProductDetails pd) {
        JSONObject out = new JSONObject();
        try {
            out.put("productId", pd.getProductId());
            out.put("title", pd.getTitle());
            out.put("name", pd.getName());
            out.put("description", pd.getDescription());
            JSONArray offersArr = new JSONArray();
            List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
            if (offers != null) {
                for (ProductDetails.SubscriptionOfferDetails offer : offers) {
                    JSONObject o = new JSONObject();
                    o.put("basePlanId", offer.getBasePlanId());
                    o.put("offerId", offer.getOfferId() != null ? offer.getOfferId() : "");
                    o.put("offerToken", offer.getOfferToken());
                    JSONArray phasesArr = new JSONArray();
                    for (ProductDetails.PricingPhase phase : offer.getPricingPhases().getPricingPhaseList()) {
                        JSONObject ph = new JSONObject();
                        ph.put("formattedPrice", phase.getFormattedPrice());
                        ph.put("priceCurrencyCode", phase.getPriceCurrencyCode());
                        ph.put("priceAmountMicros", phase.getPriceAmountMicros());
                        ph.put("billingPeriod", phase.getBillingPeriod());
                        ph.put("billingCycleCount", phase.getBillingCycleCount());
                        ph.put("recurrenceMode", phase.getRecurrenceMode());
                        phasesArr.put(ph);
                    }
                    o.put("pricingPhases", phasesArr);
                    offersArr.put(o);
                }
            }
            out.put("offers", offersArr);
        } catch (Exception ignored) {}
        return out;
    }

    private JSONObject serializePurchase(Purchase p) {
        JSONObject out = new JSONObject();
        try {
            List<String> products = p.getProducts();
            out.put("productId", products != null && !products.isEmpty() ? products.get(0) : "");
            out.put("purchaseToken", p.getPurchaseToken());
            out.put("orderId", p.getOrderId() != null ? p.getOrderId() : "");
            out.put("packageName", p.getPackageName());
            out.put("purchaseTime", p.getPurchaseTime());
            out.put("purchaseState", p.getPurchaseState()); // 1 = PURCHASED, 2 = PENDING
            out.put("isAcknowledged", p.isAcknowledged());
            out.put("isAutoRenewing", p.isAutoRenewing());
        } catch (Exception ignored) {}
        return out;
    }

    private void emitError(String type, int code, String message) {
        try {
            JSONObject evt = new JSONObject();
            evt.put("type", type);
            evt.put("responseCode", code);
            evt.put("message", message);
            emitter.emit(evt);
        } catch (Exception ignored) {}
    }

    public void destroy() {
        try {
            if (billingClient.isReady()) {
                billingClient.endConnection();
            }
        } catch (Exception ignored) {}
    }
}
