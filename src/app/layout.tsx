import type { Metadata, Viewport } from "next";
import { Geist_Mono, Google_Sans } from "next/font/google";

import { ProvedorDeTema } from "@/components/shared/provedor-de-tema";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const googleSans = Google_Sans({
  variable: "--fonte-google-sans",
  subsets: ["latin"],
  display: "swap",
});
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Full Hub",
    template: "%s | Full Hub",
  },
  description: "Plataforma interna da Full Connect Key.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EDEEF0" },
    { media: "(prefers-color-scheme: dark)", color: "#17191D" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${googleSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <ProvedorDeTema>
          {children}
          <Toaster position="top-center" richColors />
        </ProvedorDeTema>
      </body>
    </html>
  );
}
