import type { Metadata } from "next";
import { contactAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Field, PageTitle, Section, TextArea } from "@/components/ui";
import { getTranslator } from "@/lib/server-language";

export const metadata: Metadata = { title: "Contact us | ThraCoin" };

export default async function ContactPage() {
  const t = await getTranslator();
  return (
    <>
      <PageTitle title={t("Contact us")} detail="Your message goes to the ministry, which runs ThraCoin." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
      <Section title={t("Send a message")}>
        <ActionForm action={contactAction} submitLabel={t("Send message")}>
          <Field label={t("Name")} name="name" required maxLength={100} />
          <Field label={t("Email")} name="email" type="email" required maxLength={200} />
          <TextArea label={t("Message")} name="message" required maxLength={2000} rows={5} />
        </ActionForm>
      </Section>
      </div>
      <div className="grid gap-6">
        <Section title="Is it urgent?">
          <p className="text-sm text-stone-700">
            This is not for emergencies. If someone needs blood urgently, call a hospital.
          </p>
        </Section>
        <Section title={t("Hospitals and medical stores")}>
          <p className="text-sm text-stone-700">
            To join, send your organization’s name, city and wallet address. The ministry checks
            them and adds you.
          </p>
        </Section>
      </div>
      </div>
    </>
  );
}
