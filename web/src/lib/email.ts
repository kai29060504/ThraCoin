/** One request may hold this many emails. */
const BATCH = 1000;

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailBody(message: string, site?: string): string {
  const link = site ? `<p><a href="${escape(`${site}/donor`)}">Open ThraCoin to answer</a></p>` : "";
  return `<html><body><p>${escape(message).replace(/\r?\n/g, "<br>")}</p>${
    link || "<p>To answer, open your donor page on ThraCoin.</p>"
  }<p><small>You get this because you asked ThraCoin for blood alerts. To stop, remove your email address under “My details” on your donor page.</small></p></body></html>`;
}

/**
 * Emails each donor separately, so nobody sees another donor's address.
 * Returns how many were handed to the email service, or null if none is set up.
 */
export async function emailDonors(
  addresses: string[],
  subject: string,
  message: string,
): Promise<number | null> {
  const { BREVO_API_KEY: key, EMAIL_FROM: from, SITE_URL: site } = process.env;
  if (!key || !from) return null;
  for (let i = 0; i < addresses.length; i += BATCH) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        sender: { name: "ThraCoin", email: from },
        subject,
        htmlContent: emailBody(message, site?.replace(/\/+$/, "")),
        messageVersions: addresses.slice(i, i + BATCH).map((email) => ({ to: [{ email }] })),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      // Only the code is logged: the full answer could repeat a donor's address.
      const { code } = await response.json().catch(() => ({ code: "unknown" }));
      throw new Error(`Brevo answered ${response.status} (${code})`);
    }
  }
  return addresses.length;
}
