"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { siteConfig } from "@/config/site";

const subjects = [
  "General Inquiry",
  "Account Activation & Billing",
  "Habit Proof Verification",
  "Android APK / PWA Installation",
  "Privacy & Account Data",
  "Technical Issue or Bug Report",
] as const;

export function ContactForm({ initialSubject }: { initialSubject?: string }) {
  const defaultSubject =
    initialSubject === "activation" || initialSubject === "pricing"
      ? "Account Activation & Billing"
      : subjects[0];

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState<string>(defaultSubject);
  const [message, setMessage] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">(
    "idle"
  );
  const [feedback, setFeedback] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;
    setStatus("submitting");
    setFeedback("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          subject,
          message,
          companyWebsite,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setStatus("error");
        setFeedback(
          data.error ||
            data.message ||
            "Please review the highlighted details and try again."
        );
        return;
      }

      setStatus("success");
      setFeedback(
        data.message ||
          "Thank you. Your inquiry has been received by the Goreflexa team."
      );
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      setCompanyWebsite("");
    } catch {
      setStatus("error");
      setFeedback(
        `Network error while submitting. Please email ${siteConfig.contact.supportEmail} directly.`
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-8 space-y-5 shadow-warm-sm"
    >
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-[#263746]">Send a Message</h2>
        <p className="text-sm text-[#48565C]">
          Have a question about Goreflexa habits, 8-digit User IDs, or downloads?
        </p>
      </div>

      {status === "error" && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FAF7F0] border border-[#263746]/30 p-4 flex items-start gap-2.5 text-sm text-[#263746]"
        >
          <AlertCircle className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {status === "success" && (
        <div
          role="status"
          className="rounded-2xl bg-[#DCE7DF]/70 border border-[#174F4B]/20 p-4 flex items-start gap-2.5 text-sm text-[#174F4B]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="contact-name"
            className="block text-xs font-semibold uppercase tracking-wider text-[#263746]"
          >
            Your Name <span className="text-[#174F4B]">*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your full name"
            className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] text-sm text-[#263746] placeholder:text-[#48565C] focus:bg-[#FFFDF8] focus:border-[#174F4B] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="contact-email"
            className="block text-xs font-semibold uppercase tracking-wider text-[#263746]"
          >
            Email Address <span className="text-[#174F4B]">*</span>
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] text-sm text-[#263746] placeholder:text-[#48565C] focus:bg-[#FFFDF8] focus:border-[#174F4B] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="contact-phone"
            className="block text-xs font-semibold uppercase tracking-wider text-[#263746]"
          >
            Phone Number <span className="text-[#48565C] font-normal">(Optional)</span>
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] text-sm text-[#263746] placeholder:text-[#48565C] focus:bg-[#FFFDF8] focus:border-[#174F4B] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="contact-subject"
            className="block text-xs font-semibold uppercase tracking-wider text-[#263746]"
          >
            Subject <span className="text-[#174F4B]">*</span>
          </label>
          <select
            id="contact-subject"
            name="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] text-sm text-[#263746] focus:bg-[#FFFDF8] focus:border-[#174F4B] focus:outline-none"
          >
            {subjects.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Honeypot anti-spam field */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-company-website">Website</label>
        <input
          id="contact-company-website"
          name="companyWebsite"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={companyWebsite}
          onChange={(e) => setCompanyWebsite(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="contact-message"
          className="block text-xs font-semibold uppercase tracking-wider text-[#263746]"
        >
          Message <span className="text-[#174F4B]">*</span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe your question, 8-digit User ID (if account-related), or feedback..."
          className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] text-sm text-[#263746] placeholder:text-[#48565C] focus:bg-[#FFFDF8] focus:border-[#174F4B] focus:outline-none resize-y"
        />
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] disabled:opacity-60 transition-colors cursor-pointer shadow-warm-sm"
      >
        {status === "submitting" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Sending Inquiry...</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send Inquiry</span>
          </>
        )}
      </button>
    </form>
  );
}
