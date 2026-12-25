import { NextResponse } from "next/server";

interface ContactBody {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
  companyWebsite?: string;
}

const EMAIL_PATTERN = /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\]{2,}$/;
const PHONE_PATTERN = /^[+\d\s().-]{6,30}$/;

function resolveBackendApiBaseUrl(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "https://api.goreflexa.com/api";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/api")) {
    return trimmed;
  }
  return `${trimmed}/api`;
}

export async function POST(request: Request) {
  let body: ContactBody;
  try {
    body = (await request.json()) as ContactBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const companyWebsite =
    typeof body.companyWebsite === "string" ? body.companyWebsite.trim() : "";

  if (companyWebsite) {
    return NextResponse.json({
      ok: true,
      receivedAt: new Date().toISOString(),
      message: "Thank you. Your inquiry has been received.",
    });
  }

  if (name.length < 2 || name.length > 120) {
    return NextResponse.json(
      { error: "Please provide your name (at least 2 characters)." },
      { status: 400 }
    );
  }

  if (!EMAIL_PATTERN.test(email) || email.length > 200) {
    return NextResponse.json(
      { error: "Please provide a valid email address." },
      { status: 400 }
    );
  }

  if (phone && !PHONE_PATTERN.test(phone)) {
    return NextResponse.json(
      { error: "Please provide a valid phone number or leave it blank." },
      { status: 400 }
    );
  }

  if (subject.length < 3 || subject.length > 200) {
    return NextResponse.json(
      { error: "Please choose or enter a subject." },
      { status: 400 }
    );
  }

  if (message.length < 10 || message.length > 5000) {
    return NextResponse.json(
      { error: "Please enter a message of at least 10 characters." },
      { status: 400 }
    );
  }

  const backendBase = resolveBackendApiBaseUrl();
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (forwardedFor) {
    headers["x-forwarded-for"] = forwardedFor;
  } else if (realIp) {
    headers["x-forwarded-for"] = realIp;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const backendResponse = await fetch(`${backendBase}/contact`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name,
        email,
        phone,
        subject,
        message,
        source: "Website Contact Form",
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    const payload = (await backendResponse.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      data?: {
        id?: string;
        status?: string;
        source?: string;
        receivedAt?: string;
        emailNotificationSent?: boolean;
      };
    };

    if (!backendResponse.ok || !payload.success) {
      return NextResponse.json(
        {
          error:
            payload.message ||
            "Unable to submit your inquiry right now. Please try again shortly.",
        },
        { status: backendResponse.status || 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        id: payload.data?.id || null,
        receivedAt: payload.data?.receivedAt || new Date().toISOString(),
        message:
          payload.message ||
          "Thank you. We've received your message and our team will reply to your email soon.",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Unable to reach the GoReflexa support service right now. Please try again in a moment.",
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
