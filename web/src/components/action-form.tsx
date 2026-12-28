"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { checkOrderAction, sendConfirmedAction, type Result } from "@/app/actions";
import { useFeedback } from "@/components/feedback";
import { Spinner } from "@/components/icons";
import { useTranslator } from "@/components/language";
import { buttonStyle } from "@/components/ui";
import type { Translate } from "@/lib/language";
import { describe, NETWORK_NAME, shortAddress, type Tx } from "@/lib/thracoin";
import { signAction, WalletError } from "@/lib/wallet";

function question(tx: Tx, t: Translate) {
  const { title, detail } = describe(tx.method, tx.args);
  const rows: [string, string][] = [[t("Details"), t(detail)]];
  if (tx.about) rows.push([t("For"), tx.about]);
  rows.push(
    [t("Your wallet"), shortAddress(tx.from)],
    [t("Saved on"), NETWORK_NAME],
    [t("Network fee"), t("Free for you")],
  );
  return { title: t(title), rows };
}

/**
 * Runs a server action. If it asks for a blockchain step, the user confirms or rejects that in a
 * box first. Keeps what was typed when there is an error, and clears on success.
 */
export function ActionForm({
  action,
  submitLabel,
  confirmText,
  className = "grid gap-4 sm:grid-cols-2",
  quiet = false,
  children,
}: {
  action: (form: FormData) => Promise<Result>;
  submitLabel: string;
  /** Asks this before anything happens. The blockchain step then needs no second question. */
  confirmText?: string;
  className?: string;
  quiet?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const t = useTranslator();
  const { ask, progress, toast } = useFeedback();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function perform(data: FormData): Promise<Result> {
    try {
      const result = await action(data);
      const { tx, saved } = result;
      if (!tx) return result;

      let problem: string | undefined;
      let hash: string | undefined;
      if (confirmText || (await ask(question(tx, t)))) {
        progress(t(`Saving on ${NETWORK_NAME}…`));
        try {
          const sent = await sendConfirmedAction(await signAction(tx));
          problem = sent.error;
          hash = sent.hash;
        } catch (error) {
          if (!(error instanceof WalletError)) throw error;
          problem = error.message;
        }
      } else {
        problem = "You rejected this. Nothing was sent.";
      }
      if (problem) {
        return saved ? { message: saved, error: problem } : { error: problem };
      }
      if (result.checkOrder) return { hash, ...(await checkOrderAction(result.checkOrder)) };
      return { ...(result.runAgain ? await action(data) : result), hash };
    } catch {
      return { error: "Could not reach the server. Check the page before trying again." };
    } finally {
      progress();
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(undefined);
    if (confirmText && !(await ask({ title: t(submitLabel), text: t(confirmText) }))) return;
    setBusy(true);
    const next = await perform(data);
    setBusy(false);
    if (next.error && next.message) {
      // Part of it is stored already, so the form must not be sent again.
      toast({ text: `${t(next.message)} ${t("Blockchain step not done:")} ${t(next.error)}`, warning: true });
    } else {
      setError(next.error);
      if (next.message) toast({ text: t(next.message), hash: next.hash });
    }
    if (!next.error || next.message) form.reset();
    if (next.goTo) router.push(next.goTo);
    else router.refresh();
  }

  return (
    <form method="post" onSubmit={submit} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-full">
        <button
          type="submit"
          disabled={busy}
          className={
            quiet
              ? "inline-flex items-center gap-2 rounded-lg bg-blood-50 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-blood-700 transition hover:bg-blood-100 disabled:opacity-60"
              : buttonStyle
          }
        >
          {busy && <Spinner />}
          {t(submitLabel)}
        </button>
        {error && <p role="alert" className="text-sm font-medium text-blood-700">{t(error)}</p>}
      </div>
    </form>
  );
}
