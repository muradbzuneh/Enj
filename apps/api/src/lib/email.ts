/**
 * Transactional email helper backed by Resend REST API.
 * Used for Better Auth password reset / verification flows and security notices.
 */

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function getFromAddress(): string {
  return process.env.RESEND_FROM_EMAIL?.trim() || "Enj <onboarding@resend.dev>";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendEmail(input: SendEmailInput): Promise<{ sent: boolean; id?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY is not set; skipping email delivery");
    return { sent: false };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: getFromAddress(),
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`Resend API error (${response.status}): ${details}`);
  }

  const json = (await response.json().catch(() => null)) as { id?: string } | null;
  return { sent: true, id: json?.id };
}

export function buildPasswordResetEmail(opts: {
  name?: string | null;
  resetUrl: string;
}): { subject: string; html: string; text: string } {
  const greetingName = escapeHtml(opts.name?.trim() || "there");
  const safeUrl = escapeHtml(opts.resetUrl);

  const subject = "Reset your Enj. password";
  const text = `Hi ${opts.name?.trim() || "there"},\n\nWe received a request to reset your Enj. password. Use the link below to set a new password:\n\n${opts.resetUrl}\n\nIf you didn't request this, you can safely ignore this email.\n\n— Enj.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:32px 16px; color:#0f172a;">
      <div style="max-width:480px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:32px;">
        <div style="font-size:22px; font-weight:800; letter-spacing:-0.03em; margin-bottom:20px;">
          enj<span style="color:#FFAA00;">.</span>
        </div>
        <h1 style="font-size:18px; font-weight:700; margin:0 0 8px;">Reset your password</h1>
        <p style="font-size:14px; line-height:1.6; color:#475569; margin:0 0 24px;">
          Hi ${greetingName}, click the button below to choose a new password for your Enj. account.
        </p>
        <a href="${safeUrl}" style="display:inline-block; background:#FF3366; color:#ffffff; text-decoration:none; font-size:14px; font-weight:600; padding:12px 24px; border-radius:12px;">
          Reset password
        </a>
        <p style="font-size:12px; line-height:1.5; color:#94a3b8; margin:24px 0 0;">
          If you didn't ask to reset your password, you can ignore this email — your account remains secure.
        </p>
      </div>
    </div>
  `.trim();

  return { subject, html, text };
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  name?: string | null;
  url: string;
}): Promise<void> {
  const email = buildPasswordResetEmail({ name: opts.name, resetUrl: opts.url });
  await sendEmail({ to: opts.to, ...email });
}
