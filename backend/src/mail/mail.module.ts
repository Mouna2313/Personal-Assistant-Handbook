import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  /** Short lines of plain text. Shown as they are, and wrapped in a simple layout for the HTML version. */
  lines: string[];
  /** One button, e.g. "Choose a new password". */
  action?: { label: string; url: string };
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    this.from = config.get<string>('MAIL_FROM') || 'Daybook <no-reply@daybook.local>';
    const user = config.get<string>('SMTP_USER');
    const port = Number(config.get('SMTP_PORT')) || 587;
    this.transport = host
      ? createTransport({
          host,
          port,
          secure: port === 465,
          auth: user ? { user, pass: config.get<string>('SMTP_PASS') } : undefined,
        })
      : null;
  }

  get configured(): boolean {
    return !!this.transport;
  }

  async send(mail: Mail): Promise<void> {
    const text = [...mail.lines, ...(mail.action ? ['', `${mail.action.label}: ${mail.action.url}`] : [])].join('\n');
    if (!this.transport) {
      // No mail server set. In development the message is printed so the link can still be used.
      if (this.config.get('NODE_ENV') === 'production') this.logger.error(`Mail is not set up, so "${mail.subject}" was not sent`);
      else this.logger.warn(`Mail is not set up. Message for ${mail.to}:\n${text}`);
      return;
    }
    const html =
      `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#241C2E;max-width:480px">` +
      mail.lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`).join('') +
      (mail.action
        ? `<p style="margin:20px 0"><a href="${escapeHtml(mail.action.url)}" style="background:#A8215F;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 18px;border-radius:10px;display:inline-block">${escapeHtml(mail.action.label)}</a></p>` +
          `<p style="margin:0;font-size:13px;color:#6E6479">If the button does not work, copy this link into your browser:<br>${escapeHtml(mail.action.url)}</p>`
        : '') +
      `</div>`;
    try {
      await this.transport.sendMail({ from: this.from, to: mail.to, subject: mail.subject, text, html });
    } catch (e) {
      // A mail failure must not reveal anything to the person at the form, so it is logged and swallowed.
      this.logger.error(`Could not send "${mail.subject}": ${(e as Error).message}`);
    }
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
