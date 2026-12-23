import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../env';
import { createMailer } from './mailer';

const mail = { to: 'ana@example.test', subject: 'Hello', text: 'Plain words', html: '<p>Formatted words</p>' };
let server: Server | undefined;
afterEach(() => server?.close());

/** A mail server that accepts everything, or refuses every recipient. */
async function startServer(refuse = false): Promise<{ port: number; received: string[] }> {
  const received: string[] = [];
  server = createServer((socket) => {
    let inData = false;
    socket.write('220 test\r\n');
    socket.on('data', (data) => {
      received.push(data.toString());
      for (const line of data.toString().split('\r\n').slice(0, -1)) {
        if (inData) {
          if (line !== '.') continue;
          inData = false;
          socket.write('250 ok\r\n');
        } else if (line === 'DATA') {
          inData = true;
          socket.write('354 go\r\n');
        } else if (refuse && line.startsWith('RCPT')) socket.write(`550 no such user ${mail.to}\r\n`);
        else socket.write(line === 'QUIT' ? '221 bye\r\n' : '250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  return { port: (server.address() as { port: number }).port, received };
}

describe('createMailer', () => {
  it('sends over SMTP when a server is set', async () => {
    const { port, received } = await startServer();
    await createMailer({ ...env(), SMTP_HOST: '127.0.0.1', SMTP_PORT: port, SMTP_USER: undefined }).send(mail);
    const all = received.join('');
    for (const part of ['no-reply@example.test', mail.to, mail.subject, mail.text, mail.html]) {
      expect(all).toContain(part);
    }
  });

  it('fails without repeating the address when the server refuses', async () => {
    const { port } = await startServer(true);
    const settings = { ...env(), SMTP_HOST: '127.0.0.1', SMTP_PORT: port, SMTP_USER: undefined };
    const error: Error = await createMailer(settings).send(mail).then(() => { throw new Error('sent'); }, (e) => e);
    expect(error.message).toMatch(/did not accept an email \(EENVELOPE 550\)/);
    expect(error.message).not.toContain(mail.to);
  });

  it('prints emails when there is no server', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await createMailer({ ...env(), SMTP_HOST: undefined }).send(mail);
    expect(log.mock.calls.flat().join()).toContain('Plain words');
    log.mockRestore();
  });
});
