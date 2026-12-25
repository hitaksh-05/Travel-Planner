import { createServer } from 'node:http';
import PostalMime from 'postal-mime';
import { SMTPServer } from 'smtp-server';
import { MAILBOX_URL, SMTP_PORT } from './settings';

/** An email as it arrived. */
export interface ReceivedMail {
  to: string;
  subject: string;
  text: string;
}

const received: ReceivedMail[] = [];

// Takes every email the app sends and delivers none of them.
new SMTPServer({
  disabledCommands: ['STARTTLS'],
  allowInsecureAuth: true,
  onAuth: (_auth, _session, done) => done(null, { user: 'e2e' }),
  onData(stream, session, done) {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => {
      PostalMime.parse(Buffer.concat(chunks)).then(({ subject = '', text = '' }) => {
        for (const { address } of session.envelope.rcptTo) received.push({ to: address, subject, text });
        done();
      }, done);
    });
  },
}).listen(SMTP_PORT, 'localhost');

// `GET /?to=address` answers with what that address was sent, oldest first.
createServer((request, response) => {
  const to = new URL(request.url ?? '/', MAILBOX_URL).searchParams.get('to');
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(received.filter((mail) => mail.to === to)));
}).listen(new URL(MAILBOX_URL).port);
