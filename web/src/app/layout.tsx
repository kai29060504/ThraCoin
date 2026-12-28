import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { FeedbackProvider } from "@/components/feedback";
import { Logo } from "@/components/icons";
import { ConnectWallet, SignOut } from "@/components/wallet-buttons";
import { shortAddress } from "@/lib/thracoin";
import { signedInWallet } from "@/lib/viewer";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ThraCoin",
  description: "Connects blood donors and hospitals, and thanks donors with ThraCoin.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} antialiased`}>
      <body>
        <FeedbackProvider>
          <p className="bg-blood-950 px-4 py-1.5 text-center text-xs text-white">
            Demo for testing. Please do not enter real personal details.
          </p>
          <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
            <nav className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 text-sm">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <Logo /> ThraCoin
              </Link>
              <Link href="/#about" className="hidden hover:text-blood-700 sm:block">About us</Link>
              <Link href="/contact" className="hidden hover:text-blood-700 sm:block">Contact us</Link>
              <div className="ml-auto">
                <Suspense>
                  <Account />
                </Suspense>
              </div>
            </nav>
          </header>
          <main className="mx-auto grid min-h-[75vh] max-w-6xl grid-cols-1 content-start gap-6 px-4 py-8">
            {children}
          </main>
          <footer className="mt-10 bg-blood-950 text-sm text-blood-200">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-8">
              <span className="flex items-center gap-2 font-semibold text-white">
                <Logo className="size-6" /> ThraCoin
              </span>
              <Link href="/#about" className="hover:text-white">About us</Link>
              <Link href="/contact" className="hover:text-white">Contact us</Link>
              <span className="sm:ml-auto">Not for emergencies. Call a hospital.</span>
            </div>
          </footer>
        </FeedbackProvider>
      </body>
    </html>
  );
}

async function Account() {
  const wallet = await signedInWallet();
  if (!wallet) return <ConnectWallet />;
  return (
    <div className="flex items-center gap-1 sm:gap-3">
      <span className="hidden items-center gap-2 rounded-full bg-stone-100 px-3 py-1.5 tabular-nums sm:flex">
        <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
        {shortAddress(wallet)}
      </span>
      <Link href="/dashboard" className="rounded-lg px-2 py-1 font-semibold text-blood-700 hover:bg-blood-50">
        My page
      </Link>
      <SignOut />
    </div>
  );
}
