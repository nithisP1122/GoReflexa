import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/ui/MotionPrimitives";

export default function NotFound() {
  return (
    <section className="py-24 sm:py-32 bg-[#F5F0E6]">
      <Container>
        <div className="max-w-xl mx-auto text-center rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-8 sm:p-10 space-y-5 shadow-warm-sm">
          <span className="inline-flex px-3.5 py-1 rounded-full bg-[#DCE7DF] border border-[#174F4B]/15 text-[#174F4B] text-xs font-mono font-semibold">
            404 • Page Not Found
          </span>
          <h1 className="text-3xl font-semibold text-[#263746]">
            This page does not exist
          </h1>
          <p className="text-sm sm:text-base text-[#48565C] leading-relaxed">
            The route you requested may have moved or is unavailable. Return to the
            Goreflexa homepage or explore our features.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <Link
              href="/features"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FAF7F0] text-[#263746] border border-[#E7E0D5] text-sm font-semibold hover:bg-[#DCE7DF]/60 transition-colors"
            >
              <span>Explore Features</span>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
