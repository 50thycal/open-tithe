import { MODE } from "./db";

// Email goes through an ordinary Gmail account kept for the project, so there is no mail service to pay for and no domain to own.
// Two settings switch it on: MAIL_USER (the account's address) and MAIL_APP_PASSWORD (a Google "app password" for it).
export const ADDRESS = (process.env.MAIL_USER ?? "").trim();
const PASS = (process.env.MAIL_APP_PASSWORD ?? "").replace(/\s/g, "");
// Only the automated test sets this: a stand-in mail server on the same machine, as "smtpPort:imapPort".
const TEST = process.env.MAIL_TEST_PORTS?.split(":").map(Number);

/** Mail works only on the live site. Everywhere else a message can be written but never leaves. */
export const mailOn = () => !!ADDRESS && !!PASS && MODE === "live" && (process.env.VERCEL_ENV === "production" || !!TEST);
/** The address to show visitors, once it works. */
export const publicAddress = () => (mailOn() ? ADDRESS : null);

/** "refused": it certainly didn't go. "unsure": the connection broke at a point where it may have gone. */
export class MailError extends Error {
  kind: "refused" | "unsure";
  constructor(kind: "refused" | "unsure", message: string) { super(message); this.kind = kind; }
}

export async function sendMail(m: { id: string; to: string; subject: string; text: string; replyTo?: string | null }): Promise<string> {
  const { createTransport } = await import("nodemailer");
  const post = createTransport({
    ...(TEST ? { host: "127.0.0.1", port: TEST[0], secure: false, ignoreTLS: true } : { host: "smtp.gmail.com", port: 465, secure: true }),
    auth: { user: ADDRESS, pass: PASS }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  const messageId = `<${m.id}@opentithe.mail>`;
  // Sign in first: whatever fails here fails before the message exists.
  try { await post.verify(); } catch (e) { post.close(); throw new MailError("refused", (e as Error).message); }
  try {
    await post.sendMail({
      messageId, from: { name: "OpenTithe", address: ADDRESS }, to: { name: "", address: m.to }, subject: m.subject, text: m.text,
      ...(m.replyTo ? { inReplyTo: m.replyTo, references: m.replyTo } : {}),
    });
    return messageId;
  } catch (e) {
    // A numbered answer from the server is a clear no. Silence isn't.
    throw new MailError((e as { responseCode?: number }).responseCode ? "refused" : "unsure", (e as Error).message);
  } finally {
    post.close();
  }
}

export interface Received { uid: number; from: string; name: string; subject: string; text: string; message_id: string | null }

// Google writes to the account itself (sign-in alerts, codes). Those are the owner's business, not the review desk's.
const fromGoogle = (a: string) => /@([a-z0-9-]+\.)*google\.com$/i.test(a);

/**
 * Reads what arrived in the inbox after `last`. The mailbox is opened read-only, so nothing in it is marked, moved or deleted.
 * With no `last` (the first look) or a rebuilt mailbox it only notes where the inbox stands, so older mail never enters the site.
 */
export async function readInbox(last: { box: string; uid: number } | null): Promise<{ box: string; uid: number; mail: Received[]; more: boolean }> {
  const { ImapFlow } = await import("imapflow");
  const { simpleParser } = await import("mailparser");
  const box = new ImapFlow({
    ...(TEST ? { host: "127.0.0.1", port: TEST[1], secure: false, doSTARTTLS: false } : { host: "imap.gmail.com", port: 993, secure: true }),
    auth: { user: ADDRESS, pass: PASS }, logger: false, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  // A dropped connection must reach the caller as a failed call, not take the process down.
  box.on("error", () => {});
  try {
    await box.connect();
    const inbox = await box.mailboxOpen("INBOX", { readOnly: true });
    const now = String(inbox.uidValidity);
    const end = Number(inbox.uidNext) - 1;
    if (!last || last.box !== now) return { box: now, uid: end, mail: [], more: false };
    const uids = end > last.uid ? ((await box.search({ uid: `${last.uid + 1}:${end}` }, { uid: true })) || []).filter((u) => u > last.uid).sort((a, b) => a - b) : [];
    const batch = uids.slice(0, 25);
    const mail: Received[] = [];
    if (batch.length) for await (const m of box.fetch(batch.join(","), { uid: true, source: { maxLength: 2_000_000 } }, { uid: true })) {
      if (!m.source) continue;
      const p = await simpleParser(m.source, { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true });
      const who = p.from?.value[0];
      const from = (who?.address ?? "").slice(0, 200);
      if (fromGoogle(from)) continue;
      mail.push({
        uid: m.uid, from, name: (who?.name ?? "").slice(0, 100), subject: (p.subject ?? "").slice(0, 300), message_id: p.messageId?.slice(0, 300) ?? null,
        // Only plain text is kept, so nothing in a stranger's email can run or load on the site.
        text: (p.text || plain(p.html || "")).replaceAll("\u0000", "").trim().slice(0, 20000),
      });
    }
    const more = uids.length > batch.length;
    return { box: now, uid: more ? batch[batch.length - 1] : end, mail, more };
  } finally {
    await box.logout().catch(() => box.close());
  }
}

export function plain(html: string): string {
  return html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
}
