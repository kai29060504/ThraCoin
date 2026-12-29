import type { Metadata } from "next";
import { Geist, Noto_Serif_Tibetan } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { FeedbackProvider } from "@/components/feedback";
import { Logo } from "@/components/icons";
import { LanguageProvider, LanguageSwitch, T } from "@/components/language";
import { PublicOnly, SiteMenu } from "@/components/site-menu";
import { ConnectWallet, SignOut } from "@/components/wallet-buttons";
import { getLanguage } from "@/lib/server-language";
import { translator, type Translate } from "@/lib/language";
import { shortAddress } from "@/lib/thracoin";
import { signedInWallet } from "@/lib/viewer";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// Only downloaded when a page shows Dzongkha.
const dzongkha = Noto_Serif_Tibetan({ variable: "--font-dzongkha", subsets: ["tibetan"], preload: false });

// The language is in a cookie, so every page waits for the request.
export const instant = false;

export const metadata: Metadata = {
  // Shared links need the full address of the picture.
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3100"),
  title: "ThraCoin",
  description: "Connects blood donors and hospitals, and thanks donors with ThraCoin.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const language = await getLanguage();
  const t = translator(language);
  return (
    <html lang={language} className={`${geistSans.variable} ${dzongkha.variable} antialiased`}>
      <body>
        <LanguageProvider language={language}>
        <FeedbackProvider>
          <p className="bg-blood-950 px-4 py-1.5 text-center text-xs text-white">
            <T>Demo for testing. Please do not enter real personal details.</T>
          </p>
          {language === "dz" && (
            <PublicOnly donor>
              <p className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
                <T>The Dzongkha text has not been checked by a fluent speaker yet. Where the English is shown too, the English counts.</T>
              </p>
            </PublicOnly>
          )}
          <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
            <nav className="mx-auto flex min-h-16 max-w-6xl items-center gap-x-1 px-4 py-2 text-sm sm:gap-x-5">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <Logo /> <span className="max-[359px]:sr-only">ThraCoin</span>
              </Link>
              <PublicOnly>
                <SiteMenu />
              </PublicOnly>
              <div className="ml-auto flex items-center gap-1 sm:gap-3">
                <PublicOnly donor>
                  <LanguageSwitch />
                </PublicOnly>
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
                    {t("Connects blood donors and hospitals, and thanks every donor for giving.")}
                  </p>
                </div>
                <FooterLinks
                  title={t("Donors")}
                  t={t}
                  links={[["/donate", "Donate now"], ["/#who", "Who can I help?"], ["/#faq", "Questions"]]}
                />
                <FooterLinks
                  title="ThraCoin"
                  t={t}
                  links={[["/#how", "How it works"], ["/#about", "About us"], ["/contact", "Contact us"]]}
                />
              </div>
            </PublicOnly>
            <div className="mx-auto max-w-6xl px-4">
              <p className="border-t border-white/15 py-5">
                <T>Not for emergencies. If someone needs blood urgently, call a hospital.</T>
              </p>
            </div>
          </footer>
        </FeedbackProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}

function FooterLinks({ title, links, t }: { title: string; links: [string, string][]; t: Translate }) {
  return (
    <div>
      <h2 className="font-semibold text-white">{title}</h2>
      <ul className="mt-3 grid gap-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="hover:text-white hover:underline">{t(label)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function Account() {
  const wallet = await signedInWallet();
  if (!wallet) return <ConnectWallet compact />;
  return (
    <div className="flex items-center gap-1 sm:gap-3">
      <span className="hidden items-center gap-2 rounded-full bg-stone-100 px-3 py-1.5 tabular-nums sm:flex">
        <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
        {shortAddress(wallet)}
      </span>
      <Link href="/dashboard" className="rounded-lg px-2 py-1 font-semibold text-blood-700 hover:bg-blood-50">
        <T>My page</T>
      </Link>
      <SignOut />
    </div>
  );
}
