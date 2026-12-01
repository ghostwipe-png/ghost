import type { Env } from "../env.d";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<void> {
    console.info("[EmailProvider:console]", {
      to: message.to,
      subject: message.subject,
      text: message.text
    });
  }
}

export class WebhookEmailProvider implements EmailProvider {
  private readonly webhookUrl: string;
  private readonly bearerToken?: string;
  private readonly fromAddress: string;

  constructor(webhookUrl: string, fromAddress: string, bearerToken?: string) {
    this.webhookUrl = webhookUrl;
    this.fromAddress = fromAddress;
    this.bearerToken = bearerToken;
  }

  async send(message: EmailMessage): Promise<void> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json"
    };
    if (this.bearerToken) {
      headers.Authorization = `Bearer ${this.bearerToken}`;
    }
    const res = await fetch(this.webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        from: this.fromAddress,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html
      })
    });
    if (!res.ok) {
      throw new Error(`Email webhook failed with status ${res.status}`);
    }
  }
}

export function createEmailProvider(env: Env): EmailProvider {
  if (env.EMAIL_PROVIDER_MODE === "webhook" && env.EMAIL_WEBHOOK_URL) {
    return new WebhookEmailProvider(env.EMAIL_WEBHOOK_URL, env.EMAIL_FROM, env.EMAIL_WEBHOOK_TOKEN);
  }
  return new ConsoleEmailProvider();
}

export async function dispatchTransactionalEmail(
  env: Env,
  input: {
    kind: "verify" | "reset" | "security_alert";
    to: string;
    username: string;
    tokenOrIp: string;
  }
): Promise<void> {
  const baseUrl = env.APP_URL.replace(/\/+$/, "");
  let subject = `${env.APP_NAME} Notification`;
  let text = "";

  if (input.kind === "verify") {
    const link = `${baseUrl}/api/v1/auth/verify?token=${encodeURIComponent(input.tokenOrIp)}`;
    subject = `Verify your ${env.APP_NAME} account`;
    text = `Hi ${input.username},\n\nVerify your email by visiting:\n${link}\n`;
  } else if (input.kind === "reset") {
    const link = `${baseUrl}/reset-password?token=${encodeURIComponent(input.tokenOrIp)}`;
    subject = `Reset your ${env.APP_NAME} password`;
    text = `Hi ${input.username},\n\nReset your password (valid 15 minutes) at:\n${link}\n`;
  } else {
    subject = `New sign-in alert for ${env.APP_NAME}`;
    text = `Hi ${input.username},\n\nA new session was created from IP hash ${input.tokenOrIp}.\n`;
  }

  const provider = createEmailProvider(env);
  await provider.send({
    to: input.to,
    subject,
    text,
    html: `<pre>${text.replace(/</g, "&lt;")}</pre>`
  });
}
