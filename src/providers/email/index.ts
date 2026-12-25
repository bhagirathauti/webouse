import nodemailer from "nodemailer";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { EmailMessage, EmailProvider } from "@/providers/contracts";

export interface CapturedEmail extends EmailMessage {
  messageId: string;
  capturedAt: string;
}

const memoryInbox: CapturedEmail[] = [];

export function getCapturedEmails(): CapturedEmail[] {
  return [...memoryInbox];
}

export function clearCapturedEmails(): void {
  memoryInbox.length = 0;
}

export class MemoryEmailProvider implements EmailProvider {
  readonly name = "memory" as const;

  async send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }> {
    const messageId = `<${crypto.randomUUID()}@memory.local>`;
    memoryInbox.push({
      ...message,
      messageId,
      capturedAt: new Date().toISOString(),
    });
    return { messageId, accepted: true };
  }
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name: "smtp" | "local_smtp";
  private readonly transporter: nodemailer.Transporter;
  private readonly from: string;
  private readonly fallbackCaptureDir?: string;

  constructor(options: {
    mode: "smtp" | "local_smtp";
    host: string;
    port: number;
    secure: boolean;
    user?: string;
    password?: string;
    from: string;
    timeoutMs: number;
    fallbackCaptureDir?: string;
  }) {
    this.name = options.mode;
    this.from = options.from;
    this.fallbackCaptureDir = options.fallbackCaptureDir;
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      connectionTimeout: options.timeoutMs,
      greetingTimeout: options.timeoutMs,
      socketTimeout: options.timeoutMs,
      auth:
        options.user && options.password
          ? { user: options.user, pass: options.password }
          : undefined,
    });
  }

  async send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }> {
    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return {
        messageId: info.messageId,
        accepted: (info.accepted?.length ?? 0) > 0,
      };
    } catch (err) {
      // Only local_smtp may fall back to local mailbox file capture if Mailpit isn't running
      if (this.name === "local_smtp" && this.fallbackCaptureDir) {
        const messageId = `<${crypto.randomUUID()}@local-mail.test>`;
        await fs.mkdir(this.fallbackCaptureDir, { recursive: true });
        const filePath = path.join(this.fallbackCaptureDir, `${Date.now()}-${crypto.randomBytes(3).toString("hex")}.json`);
        await fs.writeFile(
          filePath,
          JSON.stringify({ ...message, messageId, from: this.from, capturedAt: new Date().toISOString() }, null, 2)
        );
        return { messageId, accepted: true };
      }
      throw err;
    }
  }
}
