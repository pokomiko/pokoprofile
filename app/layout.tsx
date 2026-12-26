import type { Metadata, Viewport } from "next";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://poko.caferabbit.com";
const siteName = "Poko Website";
const description =
  "PokoProfile is a pastel-blue PokoOS portfolio for system engineering, DevOps practice, monitoring, automation, and VRChat gallery work.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName} - System Engineer Portfolio`,
    template: `%s | ${siteName}`
  },
  description,
  keywords: [
    "Poko",
    "PokoProfile",
    "System Engineer",
    "DevOps",
    "Linux",
    "Docker",
    "Kubernetes",
    "Monitoring",
    "Automation",
    "VRChat"
  ],
  authors: [{ name: "Poko" }],
  creator: "Poko",
  alternates: {
    canonical: "/"
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName,
    title: `${siteName} - System Engineer Portfolio`,
    description,
    images: [
      {
        url: "/images/poko-logo.webp",
        width: 1200,
        height: 636,
        alt: "PokoProfile logo"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteName} - System Engineer Portfolio`,
    description,
    images: ["/images/poko-logo.webp"]
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1
    }
  },
  icons: {
    icon: "/images/poko-mark.webp",
    shortcut: "/images/poko-mark.webp",
    apple: "/images/poko-mark.webp"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eaf3f8" },
    { media: "(prefers-color-scheme: dark)", color: "#071019" }
  ]
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
