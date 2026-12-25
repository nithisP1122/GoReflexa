import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description:
    "Review Goreflexa's Refund and Cancellation Policy for account activation, PAUSED status, and billing requests.",
  alternates: { canonical: "/refund-policy" },
};

const refundSections = [
  {
    title: "1. Direct App Downloads",
    body: "Downloading the official Goreflexa Android APK or installing the PWA carries no download fee; accessing protected platform features requires an ACTIVE account.",
  },
  {
    title: "2. Single Account Activation Model",
    body: "Goreflexa offers one account activation model: ₹99 per month for the first two months (introductory offer), followed by ₹199 per month for standard account activation.",
  },
  {
    title: "3. Cancellation & Account Pause",
    body: `You may cancel an active monthly activation at any time by emailing ${siteConfig.contact.supportEmail}. Access remains ACTIVE through the end of your current cycle, after which the account transitions to PAUSED until reactivated.`,
  },
  {
    title: "4. 7-Day Technical Refund Eligibility",
    body: `If unresolved technical issues prevent normal platform usage during the first 7 days of an initial paid cycle, contact ${siteConfig.contact.supportEmail} with your 8-digit User ID and payment reference to request a refund review.`,
  },
  {
    title: "5. Processing Timelines",
    body: "Approved refunds are returned to the original payment method within standard payment processor settlement timelines (typically 5 to 7 business days).",
  },
];

export default function RefundPolicyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Consumer Transparency"
        title="Refund & Cancellation Policy"
        description="Straightforward terms for cancellations, billing cycles, and technical refund requests."
        meta={`Last Revised: November 2026 • ${siteConfig.brandName}`}
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6]">
        <Container>
          <div className="max-w-3xl mx-auto space-y-5">
            {refundSections.map((section) => (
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

            <div className="rounded-3xl bg-[#DCE7DF]/70 border border-[#174F4B]/15 p-6 text-sm text-[#263746]">
              Need billing assistance? Contact{" "}
              <a
                href={`mailto:${siteConfig.contact.supportEmail}`}
                className="font-semibold text-[#174F4B] hover:underline"
              >
                {siteConfig.contact.supportEmail}
              </a>{" "}
              or visit{" "}
              <Link
                href="/contact"
                className="font-semibold text-[#174F4B] hover:underline"
              >
                Contact Us
              </Link>
              .
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
