import { siteConfig } from "../config/site";

const resendApiKey = process.env.RESEND_API_KEY;
export const isResendConfigured = Boolean(
  resendApiKey && resendApiKey !== "re_your_api_key_here"
);

export interface SendEarlyAccessEmailParams {
  name: string;
  email: string;
  country: string;
  interests?: string[];
}

export function generateEmailHtml(name: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to GoReflexa</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #F7F6F0;
      color: #24352D;
      margin: 0;
      padding: 32px 16px;
    }
    .container {
      max-width: 580px;
      margin: 0 auto;
      background-color: #FFFFFF;
      border: 1px solid #E4E9E1;
      border-radius: 16px;
      padding: 40px 32px;
    }
    .logo-badge {
      display: inline-block;
      font-weight: 800;
      font-size: 14px;
      letter-spacing: 0.1em;
      color: #203D30;
      background: #EBF3EA;
      padding: 6px 14px;
      border-radius: 9999px;
      margin-bottom: 24px;
    }
    h1 {
      font-size: 26px;
      font-weight: 700;
      color: #203D30;
      line-height: 1.3;
      margin-top: 0;
      margin-bottom: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo-badge">GOREFLEXA</div>
    <h1>Welcome, ${name}!</h1>
    <p>Thank you for joining the GoReflexa Early Access journey. You'll be among the first to experience our mindful habit tracking and social accountability software.</p>
  </div>
</body>
</html>
  `.trim();
}

export async function sendEarlyAccessConfirmationEmail(
  params: SendEarlyAccessEmailParams
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!isResendConfigured) {
      console.log(`[Resend Simulated] Early access email sent to ${params.email} (${params.name})`);
      return { success: true };
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `GoReflexa Team <${siteConfig.supportEmail || "notifications@goreflexa.com"}>`,
        to: [params.email],
        subject: "You're on the GoReflexa Early Access List! 🌟",
        html: generateEmailHtml(params.name),
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return { success: false, error: err };
    }

    return { success: true };
  } catch (err: any) {
    console.error("[Resend Error]:", err);
    return { success: false, error: err.message };
  }
}
