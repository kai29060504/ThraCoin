"use client";

import { useEffect } from "react";
import { useTranslator } from "@/components/language";
import { buttonStyle } from "@/components/ui";
import { IS_LOCAL_CHAIN, NETWORK_NAME } from "@/lib/thracoin";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslator();
  useEffect(() => console.error(error), [error]);
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-2xl font-semibold">{t("This page could not load")}</h1>
      {IS_LOCAL_CHAIN ? (
        <p>
          The blockchain may not be running. Start it with <code>npm run local</code> in the{" "}
          <code>contracts</code> folder, then try again.
        </p>
      ) : (
        <p>{t(`${NETWORK_NAME} did not answer. Check your internet connection, then try again.`)}</p>
      )}
      <button type="button" onClick={() => retry()} className={buttonStyle}>
        {t("Try again")}
      </button>
    </div>
  );
}
