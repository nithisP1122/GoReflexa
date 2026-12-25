import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Read Goreflexa's Privacy Policy covering 8-digit User IDs, friends-only social feeds, habit proof verification storage, messaging controls, and data deletion rights.",
  alternates: { canonical: "/privacy-policy" },
};

const policySections = [
  {
    title: "1. Information We Collect",
    body: "When you create a Goreflexa account, we collect your name, username, email address (for OTP verification and account recovery), and optional profile details such as your bio, avatar, and cover image. As you use the platform, we securely store your habit schedules, integrated alarms, proof uploads, 24-hour Notes, Social Feed posts, Direct Messages, and Huddle activity.",
  },
  {
    title: "2. Friends-Only Privacy by Default",
    body: "Goreflexa enforces strict friends-only visibility across Social Feed posts, 24-hour Notes, Direct Messages, Huddles, and 1-on-1 WebRTC audio/video calls. Connections occur exclusively through exact 8-digit numeric User IDs or 8-digit Huddle codes rather than public search directories.",
  },
  {
    title: "3. Habit Proof Media & Verification Access",
    body: "Photo, video, or reflection proof submitted during the daily 6:00 PM verification window is stored securely and accessed only by you and authorized platform verification reviewers for Honor Score evaluation. Goreflexa does not sell or monetize your personal media.",
  },
  {
    title: "4. Messaging, Huddles & Local Chat Controls",
    body: "Direct Messages and Huddles between accepted friends are stored securely to deliver your conversations and are never scanned for third-party advertising. WhatsApp-style Clear Chat and Delete Chat controls manage your own view without altering your friend's history or removing your friendship.",
  },
  {
    title: "5. Notifications & Device Permissions",
    body: "Push notifications for habit alarms, incoming calls, messages, and friend requests rely on explicit browser or device permission (such as Service Worker Web Push or Android Exact Alarm permissions) and can be revoked anytime in device settings.",
  },
  {
    title: "6. Data Retention, Export & Account Deletion",
    body: `You may request export or permanent deletion of your account and associated records at any time by contacting ${siteConfig.contact.privacyEmail} or ${siteConfig.contact.supportEmail}.`,
  },
];

export default function PrivacyPolicyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Data Protection & Trust"
        title="Privacy Policy"
        description="How Goreflexa collects, protects, and restricts your schedules, proof uploads, and private friend communications."
        meta={`Last Revised: November 2026 • ${siteConfig.brandName} (${siteConfig.contact.legalEntityPlaceholder})`}
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6]">
        <Container>
          <div className="max-w-3xl mx-auto space-y-5">
            {policySections.map((section) => (
              <article
                key={section.title}
                className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-7 space-y-2.5 shadow-warm-sm"
              >
                <h2 className="text-lg sm:text-xl font-semibold text-[#263746]">
                  {section.title}
                </h2>
                <p className="text-sm sm:text-base text-[#48565C] leading-relaxed">
                  {section.body}
                </p>
              </article>
            ))}

            <div className="rounded-3xl bg-[#DCE7DF]/70 border border-[#174F4B]/15 p-6 text-sm text-[#263746] space-y-2">
              <p className="font-semibold text-[#174F4B]">Privacy Inquiries</p>
              <p className="text-[#263746]/85">
                Direct data privacy requests to{" "}
                <a
                  href={`mailto:${siteConfig.contact.privacyEmail}`}
                  className="font-semibold text-[#174F4B] hover:underline"
                >
                  {siteConfig.contact.privacyEmail}
                </a>{" "}
                or visit our{" "}
                <Link
                  href="/contact"
                  className="font-semibold text-[#174F4B] hover:underline"
                >
                  Contact Us
                </Link>{" "}
                page.
              </p>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
