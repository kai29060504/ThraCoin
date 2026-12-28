import type { PGlite } from "@electric-sql/pglite";
import { InputError, required } from "./input.ts";

export type ContactMessage = {
  id: number;
  name: string;
  email: string;
  message: string;
  sentOn: string;
};

export async function saveMessage(
  db: PGlite,
  input: { name: string; email: string; message: string },
): Promise<void> {
  const name = required(input.name, "Name");
  const email = required(input.email, "Email", 200);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new InputError("Enter a valid email address.");
  const message = required(input.message, "Message", 2000);
  await db.query("insert into contact_messages (name, email, message) values ($1, $2, $3)", [
    name,
    email,
    message,
  ]);
}

export async function latestMessages(db: PGlite): Promise<ContactMessage[]> {
  const { rows } = await db.query<ContactMessage>(
    `select id, name, email, message, to_char(created_at, 'YYYY-MM-DD') as "sentOn"
     from contact_messages order by id desc limit 20`,
  );
  return rows;
}
