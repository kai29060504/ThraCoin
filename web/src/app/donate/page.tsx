import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { registerDonorAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { BloodGroupField, Field, Loading, PageTitle, Section, Select } from "@/components/ui";
import { ConnectWallet } from "@/components/wallet-buttons";
import { getDb } from "@/lib/db";
import { listOrganizations } from "@/lib/organizations";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Donate now | ThraCoin" };

export default function DonatePage() {
  return (
    <>
      <PageTitle title="Donate blood" detail="One donation can help more than one person." />
      <Suspense fallback={<Loading />}>
        <Registration />
      </Suspense>
    </>
  );
}

async function Registration() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Section title="First, connect your wallet">
        <p className="mb-4 text-stone-700">
          Your wallet is where you receive ThraCoin. Connecting is free, and you do it once: after
          that, you confirm everything here on the website.
        </p>
        <ConnectWallet />
      </Section>
    );
  }
  if (viewer.role === "donor") redirect("/donor");
  if (viewer.role !== "visitor") {
    return <p>This wallet belongs to an organization. To donate, connect a personal wallet.</p>;
  }

  const hospitals = await listOrganizations(await getDb(), "hospital");
  return (
    <Section title="Your details">
      <ActionForm action={registerDonorAction} submitLabel="Offer to donate">
        <Field label="Full name" name="name" required maxLength={100} />
        <Field label="Phone number" name="phone" type="tel" required maxLength={20} />
        <Field label="City" name="city" required maxLength={100} />
        <Field label="Email for blood alerts (optional)" name="email" type="email" maxLength={200} />
        <Select label="Sex" name="sex" required>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </Select>
        <BloodGroupField label="Blood group (the hospital will confirm it)" />
        <Select label="Hospital" name="hospitalId" required>
          {hospitals.map(({ id, name, city }) => (
            <option key={id} value={id}>{name}, {city}</option>
          ))}
        </Select>
        <label className="flex items-start gap-2 text-sm sm:col-span-full">
          <input type="checkbox" name="agreed" required className="mt-0.5 size-4 accent-blood-700" />
          I am 18 or older, and I agree to share these details with the hospital I chose.
        </label>
        <p className="text-sm text-stone-600 sm:col-span-full">
          Your email address is not shared with hospitals. If you add it, an email service sends you
          alerts when your blood is needed. You can remove it at any time.
        </p>
      </ActionForm>
    </Section>
  );
}
