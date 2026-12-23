import { createTransport } from 'nodemailer';
import { env, type Env } from '../env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

/** SMTP when a server is set, which production requires. Otherwise emails are printed. */
export function createMailer(settings: Env): Mailer {
  const { SMTP_HOST, SMTP_PORT = 587, SMTP_USER, SMTP_PASS, MAIL_FROM } = settings;
  if (!SMTP_HOST) {
    return {
      send: async ({ to, subject, text }) => console.log(`--- Email to ${to}: ${subject}\n${text}\n---`),
    };
  }

  const transport = createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    // Never send the password or a link unencrypted, except to this computer.
    requireTLS: !LOCAL_HOSTS.includes(SMTP_HOST),
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS ?? '' } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return {
    async send(mail) {
      try {
        await transport.sendMail({ from: MAIL_FROM, ...mail });
      } catch (error) {
        // The original message can repeat the address, so only its codes are kept.
        const { code, responseCode } = error as { code?: string; responseCode?: number };
        throw new Error(`The mail server did not accept an email (${[code, responseCode].filter(Boolean).join(' ')}).`);
      }
    },
  };
}

let shared: Mailer | undefined;

export function getMailer(): Mailer {
  return (shared ??= createMailer(env()));
}
