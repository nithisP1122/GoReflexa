/**
 * Dedicated Payment Gateway & Account Activation Configuration
 *
 * Kept separate from marketing copy and UI components so a verified backend
 * payment checkout endpoint can be connected without rewriting UI code.
 *
 * IMPORTANT: Never transition an account status to "ACTIVE" in client code.
 * Account activation must only occur after backend payment verification.
 */

export type AccountStatus = "ACTIVE" | "PAUSED";

export interface AccountStatusDefinition {
  status: AccountStatus;
  label: string;
  summary: string;
  rules: string[];
}

export interface PaymentGatewayConfig {
  providerLabel: string;
  currency: "INR";
  currencySymbol: "₹";
  introductoryMonthlyAmount: number;
  introductoryDurationMonths: number;
  standardMonthlyAmount: number;
  checkoutEndpoint: string | null;
  statusVerificationEndpoint: string | null;
  isGatewayConnected: boolean;
}

export const paymentConfig: PaymentGatewayConfig = {
  providerLabel: "Payment Gateway",
  currency: "INR",
  currencySymbol: "₹",
  introductoryMonthlyAmount: 99,
  introductoryDurationMonths: 2,
  standardMonthlyAmount: 199,
  checkoutEndpoint: process.env.NEXT_PUBLIC_ACTIVATION_CHECKOUT_URL || null,
  statusVerificationEndpoint:
    process.env.NEXT_PUBLIC_ACCOUNT_STATUS_API_URL || null,
  isGatewayConnected: Boolean(
    process.env.NEXT_PUBLIC_ACTIVATION_CHECKOUT_URL &&
      process.env.NEXT_PUBLIC_ACCOUNT_STATUS_API_URL
  ),
};

export const accountStatuses: AccountStatusDefinition[] = [
  {
    status: "ACTIVE",
    label: "ACTIVE",
    summary: "Payment verified by backend — full platform access enabled.",
    rules: [
      "The user has completed the required payment.",
      "The account is activated.",
      "The user can access the platform's available features.",
    ],
  },
  {
    status: "PAUSED",
    label: "PAUSED",
    summary:
      "Account not currently activated — protected features remain suspended.",
    rules: [
      "The account is not currently activated through payment.",
      "Access to protected platform features is suspended until the account is activated again.",
      "The user can reactivate the account by completing the required payment.",
    ],
  },
];

export const activationExplanation =
  "Goreflexa follows a simple account activation model. There are no complicated membership tiers or multiple pricing packages. Users can activate their accounts for ₹99 per month during the first two months, after which the standard activation price is ₹199 per month. When an account is not activated, its status remains Paused. Complete the required payment to activate your account and access Goreflexa.";

export const activationSummaryStatement =
  "Goreflexa is a paid platform. Activate your account for ₹99 per month for the first two months, then ₹199 per month to continue enjoying the platform.";
