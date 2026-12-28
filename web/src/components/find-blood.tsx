"use client";

import { useState, type FormEvent } from "react";
import {
  draftRequestAction,
  findBloodAction,
  sendAlertAction,
  type Result,
} from "@/app/actions";
import { buttonStyle, Field, Section, Select, TextArea } from "@/components/ui";
import { BLOOD_GROUPS, URGENCY } from "@/lib/blood-groups";

const EMPTY = { bloodGroup: "", bags: "1", urgency: "", message: "" };

export function FindBlood() {
  const [note, setNote] = useState("");
  const [language, setLanguage] = useState("English");
  const [request, setRequest] = useState(EMPTY);
  const [found, setFound] = useState<Result["found"]>();
  const [status, setStatus] = useState<Result>({});
  const [busy, setBusy] = useState<string>();

  async function perform(label: string, work: () => Promise<Result>): Promise<Result> {
    setBusy(label);
    setStatus({});
    const result = await work().catch(() => ({ error: "Could not reach the server. Try again." }));
    setStatus(result);
    setBusy(undefined);
    return result;
  }

  function data(): FormData {
    const form = new FormData();
    for (const [name, value] of Object.entries(request)) form.set(name, value);
    return form;
  }

  /** Results no longer apply once the request changes. */
  function change(name: keyof typeof EMPTY, value: string) {
    setRequest({ ...request, [name]: value });
    if (name !== "message") setFound(undefined);
  }

  async function readNote(event: FormEvent) {
    event.preventDefault();
    const { draft } = await perform("read", () => draftRequestAction(note, language));
    if (!draft) return;
    setFound(undefined);
    setRequest({
      bloodGroup: draft.bloodGroup ?? "",
      bags: String(draft.bags ?? ""),
      urgency: draft.urgency ?? "",
      message: draft.message,
    });
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const result = await perform("search", () => findBloodAction(data()));
    setFound(result.found);
    if (result.found && !request.message.trim()) {
      setRequest({ ...request, message: result.found.standardMessage });
    }
  }

  async function sendToDonors(event: FormEvent) {
    event.preventDefault();
    const result = await perform("send", () => sendAlertAction(data()));
    if (result.error) return;
    setRequest(EMPTY);
    setNote("");
    setFound(undefined);
  }

  return (
    <>
      <Section title="Describe what you need (optional)">
        <form method="post" onSubmit={readNote} className="grid gap-4 sm:grid-cols-2">
          <TextArea
            label="In your own words"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Need 2 bags of O-, urgent, tonight"
            maxLength={500}
            rows={2}
            required
          />
          <Field
            label="Language for the donor alert"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            maxLength={40}
            required
          />
          <div className="sm:col-span-full">
            <button type="submit" disabled={!!busy} className={buttonStyle}>
              {busy === "read" ? "Reading…" : "Fill in with AI"}
            </button>
            <p className="mt-3 text-sm text-stone-600">
              This text is sent to an AI service. Leave out names and other patient details.
            </p>
          </div>
        </form>
      </Section>

      <Section title="Request">
        <form method="post" onSubmit={search} className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Patient's blood group"
            name="bloodGroup"
            value={request.bloodGroup}
            defaultValue={undefined}
            onChange={(event) => change("bloodGroup", event.target.value)}
            required
          >
            {BLOOD_GROUPS.map((group) => <option key={group}>{group}</option>)}
          </Select>
          <Field
            label="Bags needed"
            name="bags"
            type="number"
            min={1}
            max={50}
            value={request.bags}
            onChange={(event) => change("bags", event.target.value)}
            required
          />
          <Select
            label="Needed"
            name="urgency"
            value={request.urgency}
            defaultValue={undefined}
            onChange={(event) => change("urgency", event.target.value)}
            required
          >
            {Object.entries(URGENCY).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <div className="sm:col-span-full">
            <button type="submit" disabled={!!busy} className={buttonStyle}>
              {busy === "search" ? "Searching…" : "Search"}
            </button>
          </div>
        </form>
        <p role="status" className={`mt-3 text-sm font-medium ${status.error ? "text-blood-700" : "text-emerald-800"}`}>
          {status.error ??
            status.message ??
            (status.draft && "Filled in by AI. Check every field, then search.")}
        </p>
      </Section>

      {found && (
        <Section title={`Blood that suits a ${request.bloodGroup} patient`}>
          <div className="grid gap-5">
            <div>
              <h3 className="font-medium">In your hospital</h3>
              <p>{found.own ? <Bags bags={found.own.bags} /> : "None"}</p>
            </div>
            <div>
              <h3 className="font-medium">In other hospitals</h3>
              {found.others.length === 0 && <p>None</p>}
              <ul>
                {found.others.map(({ name, city, bags }) => (
                  <li key={name}>{name}, {city}: <Bags bags={bags} /></li>
                ))}
              </ul>
            </div>
            <p className="text-sm text-stone-600">
              Based on red cell rules only. Staff must cross-match before using any bag.
            </p>
            <div>
              <h3 className="font-medium">Donors who can give now</h3>
              <p>{found.donors === 0 ? "No registered donors match yet." : `${found.donors} matching`}</p>
            </div>
            <form method="post" onSubmit={sendToDonors} className="grid gap-4">
              <TextArea
                label="Alert to donors"
                name="message"
                value={request.message}
                onChange={(event) => change("message", event.target.value)}
                maxLength={400}
                rows={4}
                required
              />
              <p className="text-sm text-stone-600">
                Check that it says nothing about the patient. Donors who register later and match
                will also see it.
              </p>
              <div>
                <button type="submit" disabled={!!busy} className={buttonStyle}>
                  {busy === "send" ? "Sending…" : "Send alert"}
                </button>
              </div>
            </form>
          </div>
        </Section>
      )}
    </>
  );
}

function Bags({ bags }: { bags: [string, number][] }) {
  return bags.map(([group, count]) => `${group} × ${count}`).join(", ");
}
