import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { registerDonorAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { BloodGroupField, Field, Loading, PageTitle, Section, Select } from "@/components/ui";
import { ConnectWallet } from "@/components/wallet-buttons";
import { getDb } from "@/lib/db";
import { getTranslator } from "@/lib/server-language";
import { listOrganizations } from "@/lib/organizations";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: `${t("Donate now")} | ThraCoin` };
}

const NEXT = [
  "Connect your wallet and fill in your details.",
  "The hospital you choose calls you to agree on a time.",
  "Bring your ID card. Staff check your health before you donate.",
  "Confirm the donation on your page to receive your ThraCoin.",
];

export default async function DonatePage() {
  const t = await getTranslator();
  return (
    <>
      <PageTitle title={t("Donate blood")} detail={t("One donation can help more than one person.")} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 gap-6 lg:col-span-2">
          <Suspense fallback={<Loading />}>
            <Registration />
          </Suspense>
        </div>
        <Section title={t("What happens next")}>
          <ol className="grid gap-4 text-sm text-stone-700">
            {NEXT.map((text, i) => (
              <li key={text} className="flex gap-3">
                <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-blood-50 font-semibold text-blood-700">
                  {t(String(i + 1))}
                </span>
                <span className="pt-1">{t(text)}</span>
              </li>
            ))}
          </ol>
        </Section>
      </div>
    </>
  );
}

async function Registration() {
  const [viewer, t] = await Promise.all([getViewer(), getTranslator()]);
  if (!viewer) {
    return (
      <Section title={t("First, connect your wallet")}>
        <p className="mb-4 text-stone-700">
          {t("Your wallet is where you receive ThraCoin. Connecting is free, and you do it once: after that, you confirm everything here on the website.")}
        </p>
        <ConnectWallet />
        <p className="mt-4 text-sm text-stone-600">
          {t("No wallet yet?")}{" "}
          <a href="https://metamask.io/download" target="_blank" rel="noreferrer" className="font-medium text-blood-700 underline">
            {t("Get MetaMask")}
          </a>
          {" "}
          {t("It is a free browser extension, or an app on your phone. Then come back and reload this page.")}
        </p>
      </Section>
    );
  }
  if (viewer.role === "donor") redirect("/donor");
  if (viewer.role !== "visitor") {
    return <p>{t("This wallet belongs to an organization. To donate, connect a personal wallet.")}</p>;
  }

  const hospitals = await listOrganizations(await getDb(), "hospital");
  return (
    <Section title={t("Your details")} detail={t("Only the hospital you choose sees them.")}>
      <ActionForm action={registerDonorAction} submitLabel={t("Offer to donate")}>
        <Field label={t("Full name")} name="name" required maxLength={100} />
        <Field label={t("Phone number")} name="phone" type="tel" required maxLength={20} />
        <Field label={t("City")} name="city" required maxLength={100} />
        <Field label={t("Email for blood alerts (optional)")} name="email" type="email" maxLength={200} />
        <Select label={t("Sex")} name="sex" required>
          <option value="male">{t("Male")}</option>
          <option value="female">{t("Female")}</option>
        </Select>
        <BloodGroupField label={t("Blood group (the hospital will confirm it)")} />
        <Select label={t("Hospital")} name="hospitalId" required>
          {hospitals.map(({ id, name, city }) => (
            <option key={id} value={id}>{name}, {city}</option>
          ))}
        </Select>
        <label className="flex items-start gap-2 text-sm sm:col-span-full">
          <input type="checkbox" name="agreed" required className="mt-0.5 size-4 accent-blood-700" />
          {t("I am 18 or older, and I agree to share these details with the hospital I chose.")}
        </label>
        <p className="text-sm text-stone-600 sm:col-span-full">
          {t("Your email address is not shared with hospitals. If you add it, an email service sends you alerts when your blood is needed. You can remove it at any time.")}
        </p>
      </ActionForm>
    </Section>
  );
}
