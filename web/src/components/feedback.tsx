"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Logo, Spinner } from "@/components/icons";
import { useTranslator } from "@/components/language";
import { explorerLink } from "@/lib/thracoin";

/** What the confirmation box shows. */
export type Question = {
  title: string;
  text?: string;
  rows?: [string, string][];
  confirmLabel?: string;
};
type Message = { id: number; text: string; warning?: boolean; hash?: string };
type Feedback = {
  /** Opens the box. Resolves to whether the user confirmed. */
  ask: (question: Question) => Promise<boolean>;
  /** Shows progress in the box until it is called without a text. */
  progress: (text?: string) => void;
  toast: (message: Omit<Message, "id">) => void;
};

const Context = createContext<Feedback | null>(null);
export const useFeedback = () => useContext(Context)!;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question>();
  const [working, setWorking] = useState<string>();
  const [messages, setMessages] = useState<Message[]>([]);
  const answer = useRef<(yes: boolean) => void>(undefined);
  const nextId = useRef(0);

  const ask = useCallback((next: Question) => {
    answer.current?.(false);
    setQuestion(next);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);
  const reply = (yes: boolean) => {
    answer.current?.(yes);
    answer.current = undefined;
    setQuestion(undefined);
  };
  const dismiss = useCallback(
    (id: number) => setMessages((all) => all.filter((message) => message.id !== id)),
    [],
  );
  const toast = useCallback(
    (message: Omit<Message, "id">) => {
      const id = nextId.current++;
      setMessages((all) => [...all.slice(-2), { ...message, id }]);
      setTimeout(() => dismiss(id), message.hash || message.warning ? 15_000 : 6_000);
    },
    [dismiss],
  );
  const feedback = useMemo(() => ({ ask, progress: setWorking, toast }), [ask, toast]);

  return (
    <Context value={feedback}>
      {children}
      {(question || working) && (
        <Box question={question} working={working} onReply={reply} />
      )}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 grid justify-items-end gap-3 sm:left-auto"
      >
        {messages.map((message) => (
          <Toast key={message.id} message={message} onClose={() => dismiss(message.id)} />
        ))}
      </div>
    </Context>
  );
}

function Box({
  question,
  working,
  onReply,
}: {
  question?: Question;
  working?: string;
  onReply: (yes: boolean) => void;
}) {
  const t = useTranslator();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const box = dialog.current;
    box?.showModal();
    return () => box?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="box-title"
      onCancel={(event) => {
        event.preventDefault();
        if (question) onReply(false);
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] animate-pop rounded-3xl bg-white p-0 shadow-2xl"
    >
      {question ? (
        <>
          <div className="flex items-center gap-3 bg-blood-950 px-6 py-5 text-white">
            <Logo className="size-9 shrink-0" />
            <div>
              <p className="text-sm text-blood-200">{t("Please confirm")}</p>
              <h2 id="box-title" className="text-lg leading-tight font-semibold">{question.title}</h2>
            </div>
          </div>
          <div className="grid gap-4 p-6 text-sm">
            {question.text && <p className="text-base">{question.text}</p>}
            {question.rows && (
              <dl className="grid gap-2 rounded-2xl bg-stone-100 p-4">
                {question.rows.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="text-stone-600">{label}</dt>
                    <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onReply(false)}
                className="rounded-xl border border-stone-300 px-4 py-3 font-semibold hover:bg-stone-100"
              >
                {t("Reject")}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => onReply(true)}
                className="rounded-xl bg-blood-700 px-4 py-3 font-semibold text-white hover:bg-blood-800"
              >
                {question.confirmLabel ?? t("Confirm")}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="grid justify-items-center gap-4 p-8 text-center" aria-live="polite">
          <Logo className="size-16 animate-bounce" />
          <h2 id="box-title" className="text-lg font-semibold">{working}</h2>
          <p className="flex items-center gap-2 text-sm text-stone-600">
            <Spinner /> {t("Please keep this page open.")}
          </p>
        </div>
      )}
    </dialog>
  );
}

function Toast({ message, onClose }: { message: Message; onClose: () => void }) {
  const t = useTranslator();
  const link = message.hash && explorerLink(message.hash);
  return (
    <div
      className={`pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 rounded-2xl p-4 text-sm shadow-xl ${message.warning ? "bg-amber-100 text-amber-950" : "bg-stone-900 text-white"}`}
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${message.warning ? "bg-amber-700 text-white" : "bg-emerald-400 text-stone-900"}`}
      >
        {message.warning ? "!" : "✓"}
      </span>
      <div className="min-w-0 grow">
        <p>{message.text}</p>
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium underline">
            {t("See it on the blockchain")}
          </a>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label={t("Close message")} className="px-1 text-lg leading-none">
        ×
      </button>
    </div>
  );
}
