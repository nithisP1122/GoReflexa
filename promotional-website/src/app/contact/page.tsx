import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";
import { ContactForm } from "@/components/sections/ContactForm";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Reach the Goreflexa team for product support, habit proof verification questions, download guidance, or general inquiries.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string }>;
}) {
  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Get in Touch"
        title="Contact Us"
        description="Questions about habits, proof verification, downloads, or account activation? Reach our team directly."
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6]">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-7 space-y-4 shadow-warm-sm">
                <h2 className="text-lg font-semibold text-[#263746]">
                  Direct Support Channels
                </h2>
                <div className="space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <span className="h-9 w-9 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                        Product Support
                      </p>
                      <a
                        href={`mailto:${siteConfig.contact.supportEmail}`}
                        className="font-semibold text-[#263746] hover:text-[#174F4B]"
                      >
                        {siteConfig.contact.supportEmail}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="h-9 w-9 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                        General &amp; Press
                      </p>
                      <a
                        href={`mailto:${siteConfig.contact.generalEmail}`}
                        className="font-semibold text-[#263746] hover:text-[#174F4B]"
                      >
                        {siteConfig.contact.generalEmail}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="h-9 w-9 rounded-xl bg-[#FAF7F0] border border-[#E7E0D5] text-[#48565C] flex items-center justify-center shrink-0">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                        Phone Support
                      </p>
                      <p className="text-[#48565C]">
                        {siteConfig.contact.phonePlaceholder}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="h-9 w-9 rounded-xl bg-[#FAF7F0] border border-[#E7E0D5] text-[#48565C] flex items-center justify-center shrink-0">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                        Office Location
                      </p>
                      <p className="text-[#48565C]">
                        {siteConfig.contact.addressPlaceholder}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-[#174F4B] text-[#FAF7F0] p-6 sm:p-7 space-y-2.5 shadow-warm-md">
                <div className="flex items-center gap-2 text-[#DCE7DF] text-xs font-semibold uppercase tracking-wider">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>Support Response</span>
                </div>
                <p className="text-sm text-[#F5F0E6]/90 leading-relaxed">
                  {siteConfig.contact.responseTimeNote} When writing about proof
                  reviews, activation status, or account deletion, include your
                  8-digit User ID for faster assistance.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ContactForm initialSubject={params.subject} />
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
