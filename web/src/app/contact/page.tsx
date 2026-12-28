import type { Metadata } from "next";
import { contactAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Field, PageTitle, Section, TextArea } from "@/components/ui";

export const metadata: Metadata = { title: "Contact us | ThraCoin" };

export default function ContactPage() {
  return (
    <>
      <PageTitle title="Contact us" />
      <Section title="Send a message">
        <ActionForm action={contactAction} submitLabel="Send message">
          <Field label="Name" name="name" required maxLength={100} />
          <Field label="Email" name="email" type="email" required maxLength={200} />
          <TextArea label="Message" name="message" required maxLength={2000} rows={5} />
        </ActionForm>
        <p className="mt-4 text-sm text-stone-600">
          This is not for emergencies. If someone needs blood urgently, call a hospital.
        </p>
      </Section>
    </>
  );
}
