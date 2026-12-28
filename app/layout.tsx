import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://briefready-neer7.vercel.app"),
  title: "BriefReady — Clarity before code",
  description:
    "Turn vague client project requests into evidence-backed, editable project briefs, deliverables checklists, and clarification questions without inventing missing details.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink antialiased">{children}</body>
    </html>
  );
}
