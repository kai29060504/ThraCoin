import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { FeedbackProvider } from "@/components/feedback";
import { Logo } from "@/components/icons";
import { PublicOnly, SiteMenu } from "@/components/site-menu";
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
            <nav className="mx-auto flex min-h-16 max-w-6xl items-center gap-x-2 sm:gap-x-5 px-4 py-2 text-sm">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <Logo /> ThraCoin
              </Link>
              <PublicOnly>
                <SiteMenu />
              </PublicOnly>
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
            <PublicOnly>
              <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
                <div className="lg:col-span-2">
                  <p className="flex items-center gap-2 text-lg font-semibold text-white">
                    <Logo className="size-7" /> ThraCoin
                  </p>
                  <p className="mt-3 max-w-sm">
                    Connects blood donors and hospitals, and thanks every donor for giving.
                  </p>
                </div>
                <FooterLinks
                  title="Donors"
                  links={[["/donate", "Donate now"], ["/#who", "Who can I help?"], ["/#faq", "Questions"]]}
                />
                <FooterLinks
                  title="ThraCoin"
                  links={[["/#how", "How it works"], ["/#about", "About us"], ["/contact", "Contact us"]]}
                />
              </div>
            </PublicOnly>
            <div className="mx-auto max-w-6xl px-4">
              <p className="border-t border-white/15 py-5">
                Not for emergencies. If someone needs blood urgently, call a hospital.
              </p>
            </div>
          </footer>
        </FeedbackProvider>
      </body>
    </html>
  );
}

function FooterLinks({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-semibold text-white">{title}</h2>
      <ul className="mt-3 grid gap-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="hover:text-white hover:underline">{label}</Link>
          </li>
        ))}
      </ul>
    </div>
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
