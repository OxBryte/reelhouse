import "server-only";
import { createToken } from "./tokens";
import { sendMail } from "./mail";
import { siteUrl } from "./site";

export async function sendVerification(userId: string, email: string) {
  const link = `${await siteUrl()}/verify?token=${await createToken(userId, "verify")}`;
  await sendMail({
    kind: "verify", to: email, subject: "Confirm your email for Reelhouse",
    heading: "Confirm your email",
    paragraphs: ["Thanks for joining Reelhouse. Confirm this address so we can reach you about your plan and your account."],
    button: { label: "Confirm email", url: link },
    footer: "The link works for 48 hours. If you didn't sign up, ignore this email.",
  });
}

export async function sendEmailChange(userId: string, newEmail: string) {
  const link = `${await siteUrl()}/verify?kind=email&token=${await createToken(userId, "email", { email: newEmail })}`;
  await sendMail({
    kind: "email", to: newEmail, subject: "Confirm your new email for Reelhouse",
    heading: "Confirm your new email",
    paragraphs: [`Your Reelhouse account will use ${newEmail} once you confirm it.`],
    button: { label: "Use this email", url: link },
    footer: "The link works for 24 hours. If you didn't ask for this, ignore this email; nothing changes.",
  });
}

export async function sendReset(userId: string, email: string) {
  const link = `${await siteUrl()}/reset?token=${await createToken(userId, "reset")}`;
  await sendMail({
    kind: "reset", to: email, subject: "Reset your Reelhouse password",
    heading: "Reset your password",
    paragraphs: ["Someone asked to reset the password for this Reelhouse account. If it was you, choose a new one below."],
    button: { label: "Choose a new password", url: link },
    footer: "The link works for one hour and only once. If you didn't ask, ignore this email; your password stays the same.",
  });
}

export async function sendNotice(email: string, kind: string, subject: string, heading: string, paragraphs: string[], button?: { label: string; path: string }) {
  await sendMail({ kind, to: email, subject, heading, paragraphs, button: button && { label: button.label, url: `${await siteUrl()}${button.path}` } });
}
