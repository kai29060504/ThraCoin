import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Compatibility } from "@/components/compatibility";
import { Icon, type IconName } from "@/components/icons";
import logo from "@/components/logo.png";
import { getDb } from "@/lib/db";
import { WAIT_DAYS } from "@/lib/eligibility";
import { getTranslator } from "@/lib/server-language";
import { publicTotals } from "@/lib/organizations";

const STEPS: [IconName, string, string][] = [
  ["heart", "Offer to donate", "Register once and choose a hospital. Its staff will contact you."],
  ["drop", "Give blood", "The hospital checks that you can donate safely and records your donation."],
  ["coin", "Receive ThraCoin", "Confirm the donation on your page. Every donation earns the same thank-you."],
  ["shop", "Use your coins", "Visit a medical store and pay for supplies with your coins."],
];

const ROLES: { icon: IconName; name: string; points: string[] }[] = [
  {
    icon: "building",
    name: "Hospitals",
    points: [
      "See usable blood by group and expiry date",
      "Search other hospitals and alert matching donors",
      "Send bags to a hospital that needs them",
    ],
  },
  {
    icon: "shop",
    name: "Medical stores",
    points: [
      "Show your items and stock to donors",
      "Accept ThraCoin with the donor’s shop code",
      "Claim your money with a PDF of every sale",
    ],
  },
  {
    icon: "ministry",
    name: "The ministry",
    points: [
      "See which blood groups run low, and where",
      "Ask donors for help before stock runs out",
      "Check every store claim before paying it",
    ],
  },
];

const TRUST: [IconName, string, string][] = [
  ["users", "Donors are checked first", "Hospital staff check a donor’s ID card and health before every donation."],
  ["flask", "Blood is tested", "A bag joins the stock only after the hospital records that it passed its lab tests."],
  ["check", "Donors confirm", "Coins are given only when the donor confirms that they really donated."],
  ["eyeOff", "Details stay private", "Names, blood groups and patient records are never put on the blockchain."],
];

const QUESTIONS: [string, string][] = [
  [
    "Can I donate?",
    "You must be 18 or older. Before every donation, hospital staff check your weight, blood pressure and health history, and tell you if you should wait.",
  ],
  [
    "How often can I donate?",
    `Men can donate again after ${WAIT_DAYS.male} days and women after ${WAIT_DAYS.female} days. Your page counts the days for you.`,
  ],
  [
    "What do I need to register?",
    "The MetaMask wallet, in a computer browser or as an app on your phone, and your phone number. The wallet is where you receive your coins. Bring your ID card to the hospital.",
  ],
  [
    "Does it cost anything?",
    "No. Registering, donating and confirming are free for you. The app pays the network fees.",
  ],
  [
    "What can I do with ThraCoin?",
    "Pay for medical supplies at the stores on ThraCoin. Coins can’t be sold or sent to other people.",
  ],
  [
    "Who can see my details?",
    "The hospital you choose sees your name, blood group, city and phone number. Patients never see who donated, and donors never see who was helped.",
  ],
  [
    "What if I lose my wallet?",
    "Contact the ministry with your ID card. If a hospital has recorded your card, your coins and donation history can be moved to a new wallet.",
  ],
];

/** A band of colour across the whole screen. */
const band = "mx-[calc(50%-50vw)] px-[max(1rem,calc(50vw-36rem+1rem))]";
const heading = "text-3xl font-semibold tracking-tight text-balance sm:text-4xl";
const donateButton =
  "inline-block rounded-xl bg-coin px-6 py-3 text-lg sm:px-7 sm:py-3.5 font-semibold text-blood-950 transition hover:bg-white active:scale-[0.98]";

export default async function Home() {
  const t = await getTranslator();
  return (
    <>
      <section className={`${band} -mt-8 overflow-hidden bg-blood-700 text-white`}>
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-2">
          <div className="grid justify-items-start gap-5 pt-10 sm:gap-6 sm:pt-14 lg:py-24">
            <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
              {t("Help someone get the blood they need")}
            </h1>
            <p className="max-w-md text-lg text-blood-100">
              {t("ThraCoin connects blood donors with hospitals, and thanks every donor with coins for medical supplies.")}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/donate" className={donateButton}>{t("Donate now")}</Link>
              <Link href="#how" className="rounded-xl px-5 py-3 font-semibold sm:py-3.5 ring-1 ring-white/40 transition hover:bg-white/10">
                {t("How it works")}
              </Link>
            </div>
          </div>
          <Drop />
        </div>
      </section>

      <Suspense fallback={<div className="h-28" />}>
        <Totals />
      </Suspense>

      <section id="how" className="py-12">
        <h2 className={heading}>{t("How it works")}</h2>
        <ol className="mt-10 grid gap-x-8 sm:grid-cols-2 sm:gap-y-10 lg:grid-cols-4">
          {STEPS.map(([icon, title, text], i) => (
            <li key={title} className="relative flex gap-4 pb-8 last:pb-0 sm:block sm:pb-0">
              {/* The line to the next step: down on phones, across on large screens. */}
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-11 bottom-0 left-[1.375rem] w-px bg-blood-200 sm:hidden lg:top-7 lg:right-[-1.25rem] lg:bottom-auto lg:left-[4.25rem] lg:block lg:h-px lg:w-auto"
                />
              )}
              <span className="grid size-11 shrink-0 place-items-center sm:size-14 rounded-full bg-blood-700 text-white">
                <Icon name={icon} />
              </span>
              <div className="sm:mt-5">
                <h3 className="text-lg font-semibold">{t(String(i + 1))}. {t(title)}</h3>
                <p className="mt-1 text-stone-700">{t(text)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="who" className={`${band} bg-blood-950 py-16 text-white`}>
        <h2 className={`mb-8 ${heading}`}>{t("Who can your blood help?")}</h2>
        <Compatibility />
      </section>

      <section id="roles" className="py-12">
        <h2 className={heading}>{t("One place for everyone who helps")}</h2>
        <p className="mt-3 max-w-2xl text-lg text-stone-700">
          {t("Donors register themselves. The ministry adds hospitals and medical stores, who then connect their wallet to open their page.")}
        </p>
        <ul className="mt-8 grid gap-4 lg:grid-cols-3">
          {ROLES.map(({ icon, name, points }) => (
            <li key={name} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-900/5">
              <h3 className="flex items-center gap-3 text-xl font-semibold">
                <Icon name={icon} className="size-6 text-blood-700" />
                {t(name)}
              </h3>
              <ul className="mt-4 grid gap-3 text-stone-700">
                {points.map((point) => (
                  <li key={point} className="flex gap-3">
                    <Icon name="check" className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                    {t(point)}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-stone-700">
          {t("Want to join as a hospital or store?")}{" "}
          <Link href="/contact" className="font-semibold text-blood-700 underline">{t("Contact the ministry")}</Link>
        </p>
      </section>

      <section className={`${band} border-y border-stone-200 bg-white py-16`}>
        <div className="grid gap-10 lg:grid-cols-3">
          <h2 className={heading}>{t("Safe for donors and patients")}</h2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-2">
            {TRUST.map(([icon, title, text]) => (
              <div key={title}>
                <dt className="flex items-center gap-3 text-lg font-semibold">
                  <Icon name={icon} className="size-6 shrink-0 text-blood-700" />
                  {t(title)}
                </dt>
                <dd className="mt-2 text-stone-700">{t(text)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="faq" className="grid gap-x-10 gap-y-6 py-12 lg:grid-cols-3">
        <div>
          <h2 className={heading}>{t("Questions")}</h2>
          <p className="mt-3 text-stone-700">
            {t("Something else?")}{" "}
            <Link href="/contact" className="font-semibold text-blood-700 underline">{t("Contact us")}</Link>
          </p>
        </div>
        <div className="divide-y divide-stone-300 border-y border-stone-300 lg:col-span-2">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="faq" className="group/faq">
              <summary className="flex list-none items-center justify-between gap-4 py-5 text-lg font-medium transition hover:text-blood-700 [&::-webkit-details-marker]:hidden">
                {t(question)}
                <Icon name="chevron" className="size-5 shrink-0 text-stone-500 transition group-open/faq:rotate-180" />
              </summary>
              <p className="max-w-2xl pb-6 text-stone-700">{t(answer)}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="about" className="grid gap-x-10 gap-y-4 border-t border-stone-300 py-12 text-stone-700 lg:grid-cols-3">
        <h2 className={`${heading} text-stone-900`}>{t("About us")}</h2>
        <p>
          {t("Families often struggle to find blood when they need it most. ThraCoin is a hackathon project that lets hospitals keep track of their blood, helps donors come forward, and gives the ministry a clear view of where stock is running low.")}
        </p>
        <p>
          {t("Coin rewards are recorded on a blockchain so that they can be checked. Only wallet addresses, amounts and random numbers go there.")}
        </p>
      </section>

      <section className={`${band} -mb-18 bg-blood-700 py-16 text-white`}>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <h2 className={heading}>{t("Ready to help?")}</h2>
          <Link href="/donate" className={donateButton}>{t("Donate now")}</Link>
        </div>
      </section>
    </>
  );
}

async function Totals() {
  await connection();
  const t = await getTranslator();
  const { hospitals, stores, donations } = await publicTotals(await getDb());
  return (
    <dl className="relative z-10 -mt-14 grid grid-cols-3 rounded-2xl bg-white py-6 text-center shadow-lg">
      {[
        ["Donations recorded", donations],
        ["Hospitals", hospitals],
        ["Medical stores", stores],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end border-stone-200 px-2 not-first:border-l">
          <dt className="text-sm text-stone-600">{t(String(label))}</dt>
          <dd className="text-3xl font-semibold tabular-nums sm:text-4xl">{t(String(value))}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A drop of blood holding the ThraCoin logo. */
function Drop() {
  return (
    <svg viewBox="0 0 480 440" aria-hidden="true" className="mx-auto w-full max-w-72 self-end sm:max-w-lg">
      <defs>
        <clipPath id="drop">
          <path d="M240 20S96 178 96 280a144 144 0 0 0 288 0C384 178 240 20 240 20Z" />
        </clipPath>
        <linearGradient id="blood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ef4358" />
          <stop offset="1" stopColor="#c81e35" />
        </linearGradient>
      </defs>
      <circle cx="240" cy="270" r="216" fill="var(--color-blood-800)" />
      <g clipPath="url(#drop)">
        <rect width="480" height="440" fill="#ffdfe1" />
        <path
          className="animate-wave"
          d="M0 190q30-22 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0V440H0Z"
          fill="#ff8d99"
        />
        <path
          className="animate-wave [animation-duration:3.5s]"
          d="M0 212q30-22 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0V440H0Z"
          fill="url(#blood)"
        />
        <path d="M240 20c60 70 144 190 144 260a144 144 0 0 1-100 137c40-60 30-220-44-397Z" fill="var(--color-blood-950)" opacity="0.14" />
      </g>
      <path d="M140 268c2-30 18-66 36-96" stroke="white" strokeWidth="13" strokeLinecap="round" fill="none" opacity="0.75" />
      <circle cx="246" cy="307" r="76" fill="var(--color-blood-950)" opacity="0.35" />
      <circle cx="240" cy="300" r="76" fill="white" />
      <image href={logo.src} x="170" y="230" width="140" height="140" />
    </svg>
  );
}
