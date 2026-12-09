import "server-only";
import { outbox } from "@reelhouse/db/schema";
import { db } from "@/db";

type Mail = { kind: string; to: string; subject: string; heading: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Sends an email. There is no mail service yet, so every message lands in the outbox
 * table, which you can read at /dev/mail. A real sender (Resend, SES, Postmark) would
 * read the same rows.
 */
export async function sendMail(m: Mail) {
  const text = [m.heading, "", ...m.paragraphs.flatMap((p) => [p, ""]), m.button ? `${m.button.label}: ${m.button.url}\n` : "", m.footer ?? "", "Reelhouse"].join("\n").trim();
  const html = `<!doctype html><html><body style="margin:0;background:#141414;font-family:Helvetica,Arial,sans-serif;color:#fff">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;background:#000;border-radius:6px">
<tr><td style="padding:28px 32px 0;font-size:28px;font-weight:700;letter-spacing:1px;color:#e50914">REELHOUSE</td></tr>
<tr><td style="padding:20px 32px 8px"><h1 style="margin:0 0 12px;font-size:22px">${esc(m.heading)}</h1>
${m.paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.5;color:#d6d6d6">${esc(p)}</p>`).join("")}
${m.button ? `<p style="margin:22px 0"><a href="${esc(m.button.url)}" style="display:inline-block;background:#e50914;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:4px">${esc(m.button.label)}</a></p>` : ""}
${m.footer ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#8c8c8c">${esc(m.footer)}</p>` : ""}
</td></tr><tr><td style="padding:16px 32px 28px;font-size:12px;color:#737373">Reelhouse is a portfolio project, not a real service.</td></tr>
</table></td></tr></table></body></html>`;
  await db.insert(outbox).values({ kind: m.kind, to: m.to, subject: m.subject, text, html });
}
