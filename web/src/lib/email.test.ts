import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { emailBody, emailDonors } from "./email.ts";

let answer: () => Response;
const calls: { url: string; init: RequestInit }[] = [];

beforeEach(() => {
  calls.length = 0;
  answer = () => Response.json({ messageIds: [] }, { status: 201 });
  process.env.BREVO_API_KEY = "test-key";
  process.env.EMAIL_FROM = "from@example.com";
  delete process.env.SITE_URL;
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer();
  });
});
afterEach(() => mock.restoreAll());

const body = (call: number) => JSON.parse(String(calls[call].init.body));

test("each donor gets a separate email", async () => {
  assert.equal(await emailDonors(["a@example.com", "b@example.com"], "Subject", "Help"), 2);
  assert.equal(calls.length, 1);
  assert.deepEqual(body(0).messageVersions, [
    { to: [{ email: "a@example.com" }] },
    { to: [{ email: "b@example.com" }] },
  ]);
  assert.equal(body(0).to, undefined);
});

test("nothing is sent without a key or without donors", async () => {
  assert.equal(await emailDonors([], "Subject", "Help"), 0);
  delete process.env.BREVO_API_KEY;
  assert.equal(await emailDonors(["a@example.com"], "Subject", "Help"), null);
  assert.equal(calls.length, 0);
});

test("many donors are split into several requests", async () => {
  const many = Array.from({ length: 1001 }, (_, i) => `d${i}@example.com`);
  assert.equal(await emailDonors(many, "Subject", "Help"), 1001);
  assert.deepEqual([body(0).messageVersions.length, body(1).messageVersions.length], [1000, 1]);
});

test("a refused email is an error that does not contain any address", async () => {
  answer = () => Response.json({ code: "invalid", message: "a@example.com" }, { status: 400 });
  await assert.rejects(emailDonors(["a@example.com"], "Subject", "Help"), (error: Error) => {
    assert.match(error.message, /400 \(invalid\)/);
    return !error.message.includes("@");
  });
});

test("the message cannot add HTML to the email", () => {
  const html = emailBody("<b>Hi</b>\nthere", "https://example.com");
  assert.ok(html.includes("&lt;b&gt;Hi&lt;/b&gt;<br>there"));
  assert.ok(html.includes('href="https://example.com/donor"'));
});
