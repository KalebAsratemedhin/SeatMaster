import type { Metadata } from "next";
import { Fraunces, DM_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/components/providers/store-provider";
import { NavigationTracker } from "@/lib/navHistory";
import { AuthHydrator } from "@/components/auth/auth-hydrator";
import { SessionValidator } from "@/components/auth/session-validator";
import { Toaster } from "sonner";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SeatMaster",
  description: "Event seating management: create events, invite guests, manage tables and seats, and handle RSVPs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${fraunces.variable} ${dmSans.variable} font-sans antialiased`}
      >
        <StoreProvider>
          <AuthHydrator />
          <SessionValidator />
          <NavigationTracker />
          {children}
          <Toaster richColors position="top-center" closeButton />
        </StoreProvider>
      </body>
    </html>
  );
}
