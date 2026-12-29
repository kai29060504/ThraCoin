"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { finishSignInAction, signOutAction, startSignInAction } from "@/app/actions";
import { useFeedback } from "@/components/feedback";
import { Spinner } from "@/components/icons";
import { useTranslator } from "@/components/language";
import { buttonStyle } from "@/components/ui";
import { connect, createKey, deletePass, savePass, signSession, walletAppLink, WalletError } from "@/lib/wallet";

/** The only place that opens the wallet app. */
export function ConnectWallet({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const t = useTranslator();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);

  async function signIn() {
    const app = walletAppLink();
    if (app) {
      toast({ text: t("Opening the MetaMask app. Connect your wallet there. If it does not open, install the app first.") });
      window.location.assign(app);
      return;
    }
    setBusy(true);
    let error: string | undefined;
    try {
      const address = await connect();
      const key = createKey();
      const session = await startSignInAction(address, key.address);
      const signature = await signSession(session);
      const result = await finishSignInAction(session.nonce, signature);
      error = result.error;
      if (result.goTo) {
        savePass({ session, signature, privateKey: key.privateKey });
        router.push(result.goTo);
      }
    } catch (problem) {
      error = problem instanceof WalletError ? problem.message : "Could not connect. Try again.";
    }
    if (error) toast({ text: t(error), warning: true });
    setBusy(false);
  }

  return (
    <button type="button" onClick={signIn} disabled={busy} className={`${buttonStyle} ${compact ? "whitespace-nowrap max-sm:px-3! max-sm:py-2!" : ""}`}>
      {busy && <Spinner />}
      {t(busy ? "Check your wallet…" : "Connect wallet")}
    </button>
  );
}

export function SignOut() {
  const t = useTranslator();
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-lg px-2 py-1 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
      onClick={async () => {
        deletePass();
        await signOutAction();
        router.push("/");
      }}
    >
      {t("Sign out")}
    </button>
  );
}
