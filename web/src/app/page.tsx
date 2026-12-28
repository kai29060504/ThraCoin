import Link from "next/link";
import { Suspense } from "react";
import { Compatibility } from "@/components/compatibility";
import { getDb } from "@/lib/db";
import { publicTotals } from "@/lib/organizations";
import { connection } from "next/server";

const STEPS = [
  ["Offer to donate", "Register once, choose a hospital and wait for its staff to contact you."],
  ["Give blood", "The hospital checks that you can donate safely and records your donation."],
  ["Receive ThraCoin", "Every donation earns the same thank-you, whatever the amount of blood."],
  ["Use your coins", "See what stores offer, then visit one and pay for medical supplies with ThraCoin."],
];
const ICONS = [
  "M12 21s-8-5-8-11a4.500 4.500 0 0 1 8-3 4.500 4.500 0 0 1 8 3c0 6-8 11-8 11Z",
  "M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z",
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-3 6h6m-3 0v7",
  "M4 9h16l-1 11H5L4 9Zm4 0a4 4 0 0 1 8 0m-4 3v5m-2.500-2.500h5",
];
/** A band of colour across the whole screen. */
const band = "mx-[calc(50%-50vw)] px-[max(1rem,calc(50vw-36rem+1rem))]";

export default function Home() {
  return (
    <>
      <section className={`${band} -mt-8 overflow-hidden bg-blood-700 text-white`}>
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-2">
          <div className="grid justify-items-start gap-6 pt-14 lg:py-24">
            <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
              Help someone get the blood they need
            </h1>
            <p className="max-w-md text-lg text-blood-100">
              ThraCoin connects blood donors with hospitals, and thanks every donor for giving.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/donate"
                className="rounded-xl bg-coin px-7 py-3.5 text-lg font-semibold text-blood-950 transition hover:bg-white active:scale-[0.98]"
              >
                Donate now
              </Link>
              <Link href="#who" className="rounded-xl px-5 py-3.5 font-semibold ring-1 ring-white/40 transition hover:bg-white/10">
                Who can I help?
              </Link>
            </div>
            <p className="max-w-md text-sm text-blood-100">
              Hospitals, medical stores and the ministry: connect your wallet above to open your page.
            </p>
          </div>
          <Drop />
        </div>
      </section>

      <Suspense fallback={<div className="h-28" />}>
        <Totals />
      </Suspense>

      <section className="py-8">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li
              key={title}
              className="group rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-900/5 transition duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-blood-50 text-blood-700 transition group-hover:bg-blood-700 group-hover:text-white">
                <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={ICONS[i]} />
                </svg>
              </span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-stone-700">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="who" className={`${band} bg-blood-950 py-16 text-white`}>
        <h2 className="mb-8 text-3xl font-semibold tracking-tight">Who can your blood help?</h2>
        <Compatibility />
      </section>

      <section id="about" className="grid gap-x-12 gap-y-4 py-10 text-lg text-stone-700 lg:grid-cols-3">
        <h2 className="text-3xl font-semibold tracking-tight text-stone-900">About us</h2>
        <p>
          Families often struggle to find blood when they need it most. ThraCoin is a hackathon
          project that lets hospitals keep track of their blood, helps donors come forward, and
          gives the ministry a clear view of where stock is running low.
        </p>
        <p>
          Coin rewards are recorded on a blockchain so they can be checked. Names, blood groups and
          patient records are never put there. Donors and patients never see each other’s details.
        </p>
      </section>
    </>
  );
}

async function Totals() {
  await connection();
  const { hospitals, stores, donations } = await publicTotals(await getDb());
  return (
    <dl className="relative z-10 -mt-14 grid grid-cols-3 rounded-3xl bg-white py-6 text-center shadow-lg">
      {[
        ["Donations recorded", donations],
        ["Hospitals", hospitals],
        ["Medical stores", stores],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse border-stone-200 px-2 not-first:border-l">
          <dt className="text-sm text-stone-600">{label}</dt>
          <dd className="text-3xl font-semibold tabular-nums sm:text-4xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A drop of blood that becomes a coin. */
function Drop() {
  return (
    <svg viewBox="0 0 480 440" aria-hidden="true" className="mx-auto w-full max-w-lg self-end">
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
      <ellipse cx="246" cy="306" rx="72" ry="72" fill="#c98612" />
      <circle cx="240" cy="300" r="72" fill="var(--color-coin)" />
      <circle cx="240" cy="300" r="57" fill="none" stroke="#e09a1f" strokeWidth="5" />
      <path d="M212 280h56M240 280v48" stroke="var(--color-blood-800)" strokeWidth="13" strokeLinecap="round" />
      <path d="M187 281a57 57 0 0 1 30-33" stroke="white" strokeWidth="6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
