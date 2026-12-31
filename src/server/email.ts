import "server-only";
import { canEmail, mail } from "@/server/services";

interface Email {
  to: string;
  subject: string;
  text: string;
  button: string;
  url: string;
  after: string;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign]!);

// Styles are written into each part, because mail programs drop everything else.
const html = ({ subject, text, button, url, after }: Email) => `<!doctype html>
<html lang="en"><body style="margin:0;padding:32px 16px;background:#eef2f2;font-family:Helvetica,Arial,sans-serif;color:#16262b">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:14px;font-weight:bold;color:#006d75">Surgescape</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:28px">${escape(subject)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:22px">${escape(text)}</p>
<a href="${escape(url)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#006d75;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">${escape(button)}</a>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#5b6b6f">${escape(after)}</p>
</td></tr></table></body></html>`;

// Never throws: an account must not fail because an email did.
export async function sendEmail(email: Email) {
  const { to, subject, text, button, url, after } = email;
  if (!mail) {
    if (canEmail) console.info(`\n[email to ${to}] ${subject}\n${button}: ${url}\n`);
    return;
  }
  const answer = await fetch(mail.url, {
    method: "POST",
    headers: { authorization: `Bearer ${mail.key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: mail.from,
      to,
      subject,
      text: `${text}\n\n${url}\n\n${after}`,
      html: html(email),
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!answer?.ok) console.error(`An email could not be sent (${answer?.status ?? "no answer"}).`);
}
