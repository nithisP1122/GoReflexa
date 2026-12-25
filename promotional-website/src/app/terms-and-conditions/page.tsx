import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description:
    "Review Goreflexa's Terms and Conditions governing user accounts, 8-digit numeric IDs, habit proof verification standards, account activation, and platform availability.",
  alternates: { canonical: "/terms-and-conditions" },
};

const termsSections = [
  {
    title: "1. Acceptance of Terms",
    body: "By accessing or using Goreflexa on the web, PWA, or Android application, you agree to comply with these Terms and Conditions. If you do not agree with any provision, please discontinue use of the platform.",
  },
  {
    title: "2. User Accounts & 8-Digit Numeric IDs",
    body: "Each verified Goreflexa account is assigned a permanent 8-digit numeric User ID. You are responsible for maintaining the confidentiality of your login credentials and all activity conducted under your account.",
  },
  {
    title: "3. Habit Proof Submissions & Community Conduct",
    body: "You agree not to submit unlawful, abusive, deceptive, or copyright-infringing media in habit proof reviews, Social Feed posts, 24-hour Notes, Direct Messages, or Huddles. Moderators reserve the right to reject non-compliant proofs, adjust Honor Points when violations occur, or suspend accounts breaching these standards.",
  },
  {
    title: "4. Honor Points & Fair Verification",
    body: "Honor Points (HP) represent verified habit consistency inside Goreflexa and carry no cash or transferable financial value. Proof approvals (+10 HP per eligible verified routine) and rejections are handled fairly according to platform guidelines.",
  },
  {
    title: "5. Account Activation, Payment & Pause Status",
    body: "Goreflexa is a paid platform operating under a single account activation model: ₹99 per month for the first two months, followed by ₹199 per month for standard account activation. Accounts with verified payment hold ACTIVE status and access available features; unactivated accounts remain in PAUSED status until required payment is completed.",
  },
  {
    title: "6. Software & Network Availability",
    body: "Features including Web Push notifications, built-in alarms, and peer-to-peer WebRTC audio/video calling depend on supported browsers, HTTPS connectivity, device permissions, and network conditions.",
  },
];

export default function TermsAndConditionsPage() {
  return (
    <>
      <PageHeader
        eyebrow="User Agreement"
        title="Terms and Conditions"
        description="Clear rules governing Goreflexa accounts, private friend circles, proof verification, and platform access."
        meta={`Last Revised: November 2026 • ${siteConfig.brandName} (${siteConfig.foundedOrigin})`}
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6]">
        <Container>
          <div className="max-w-3xl mx-auto space-y-5">
            {termsSections.map((section) => (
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
              <p className="font-semibold text-[#174F4B]">
                Related Policies &amp; Questions
              </p>
              <p className="text-[#263746]/85">
                Review our{" "}
                <Link
                  href="/privacy-policy"
                  className="font-semibold text-[#174F4B] hover:underline"
                >
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link
                  href="/refund-policy"
                  className="font-semibold text-[#174F4B] hover:underline"
                >
                  Refund Policy
                </Link>
                , or email{" "}
                <a
                  href={`mailto:${siteConfig.contact.supportEmail}`}
                  className="font-semibold text-[#174F4B] hover:underline"
                >
                  {siteConfig.contact.supportEmail}
                </a>
                .
              </p>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
