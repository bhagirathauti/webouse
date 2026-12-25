import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Niventra Health",
    template: "%s | Niventra Health",
  },
  description:
    "Accessible, multilingual websites and published service rate cards for hospitals, clinics, dental clinics, pathology labs, and diagnostic centres.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-surface-muted text-navy-900">{children}</body>
    </html>
  );
}
