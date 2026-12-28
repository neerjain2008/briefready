import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://briefready-neer7.vercel.app";
const SITE_DESCRIPTION =
  "Turn vague client requests into evidence-backed, editable project briefs, checklists, and client questions without inventing missing details.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "BriefReady — Clarity before code",
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "BriefReady — Clarity before code",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "BriefReady",
    type: "website",
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "BriefReady",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  creator: {
    "@type": "Organization",
    name: "Team ByteSizedBrain",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
