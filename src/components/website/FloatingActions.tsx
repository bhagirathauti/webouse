"use client";

import { Phone } from "lucide-react";

function sanitizeTel(raw: string): string {
  return raw.replace(/[^0-9+]/g, "");
}

function sanitizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return "";
  // Add India country code if 10-digit local number supplied
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function FloatingActions({
  phone,
  whatsappNumber,
  displayName,
  visible,
}: {
  phone: string;
  whatsappNumber?: string;
  displayName: string;
  visible: boolean;
}) {
  if (!visible) return null;

  const telHref = phone ? `tel:${sanitizeTel(phone)}` : "";
  const waDigits = sanitizeWhatsappDigits(whatsappNumber || phone);
  const waText = encodeURIComponent(`Hello ${displayName}, I would like to inquire about services and timings.`);
  const waHref = waDigits ? `https://wa.me/${waDigits}?text=${waText}` : "";

  if (!telHref && !waHref) return null;

  return (
    <>
      {telHref && (
        <div className="fixed bottom-5 left-5 z-50 flex items-center justify-center">
          {/* Radiating faint-red bubble ripples */}
          <span className="call-bubble-ring" aria-hidden="true" />
          <span className="call-bubble-ring call-bubble-ring-delay" aria-hidden="true" />
          <a
            href={telHref}
            aria-label={`Call ${displayName}`}
            title={`Call ${phone}`}
            className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/35 transition-transform hover:scale-105 hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600"
          >
            <Phone className="h-6 w-6 text-white" strokeWidth={2.2} aria-hidden="true" />
          </a>
        </div>
      )}

      {waHref && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center justify-center">
          {/* Radiating faint-green bubble ripples matching Call button */}
          <span className="whatsapp-bubble-ring" aria-hidden="true" />
          <span className="whatsapp-bubble-ring whatsapp-bubble-ring-delay" aria-hidden="true" />
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chat on WhatsApp with ${displayName}`}
            title="WhatsApp"
            className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-600/35 transition-transform hover:scale-105 hover:bg-[#1fb959] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#25D366]"
          >
            {/* Official-style WhatsApp glyph in crisp white */}
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7 fill-white"
              aria-hidden="true"
            >
              <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.264 8.264 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.183 8.183 0 0 1 2.41 5.83c.02 4.54-3.68 8.23-8.22 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29z" />
            </svg>
          </a>
        </div>
      )}
    </>
  );
}
