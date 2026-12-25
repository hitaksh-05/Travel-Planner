import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { env } from '../env';

export interface Asked {
  path: string;
  authorization: string | undefined;
  body: { model: string; messages: { role: string; content: string }[] } & Record<string, unknown>;
}
/** The text of an answer, a status to refuse with, a raw body, or nothing at all, ever. */
export type StubReply = string | { status: number } | { raw: string } | { location: string } | 'silence';

/** Only for tests. A real server on this computer that answers as a provider would. */
export async function startStub() {
  const asked: Asked[] = [];
  let reply: (asked: Asked) => StubReply = () => '';
  const server = createServer(async (request, response) => {
    const question = { path: request.url!, authorization: request.headers.authorization, body: JSON.parse(await textOf(request)) };
    asked.push(question);
    const answer = reply(question);
    if (answer === 'silence') return;
    if (typeof answer === 'string') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: answer } }] }));
    } else if ('raw' in answer) response.end(answer.raw);
    else if ('location' in answer) response.writeHead(307, { Location: answer.location }).end();
    // Some providers repeat the key in their refusal.
    else response.writeHead(answer.status).end(JSON.stringify({ error: `bad key ${request.headers.authorization}` }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    asked,
    answerWith: (next: typeof reply | StubReply) => {
      reply = typeof next === 'function' ? next : () => next;
    },
    /** Sets the site up to use it, with a second provider if `fallback`. */
    use: ({ fallback = false } = {}) => {
      asked.length = 0;
      Object.assign(env(), { ASSISTANT_BASE_URL: `${baseUrl}/main/v1/`, ASSISTANT_API_KEY: 'test-main-key', ASSISTANT_MODEL: 'main-model', ASSISTANT_MINUTE_LIMIT: 1_000 });
      if (!fallback) return;
      Object.assign(env(), {
        ASSISTANT_FALLBACK_BASE_URL: `${baseUrl}/second/v1`, ASSISTANT_FALLBACK_API_KEY: 'test-second-key', ASSISTANT_FALLBACK_MODEL: 'second-model',
      });
    },
    /** As without any key. */
    forget: () => {
      for (const name of Object.keys(env())) if (name.startsWith('ASSISTANT_')) delete env()[name as 'ASSISTANT_MODEL'];
    },
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
export type Stub = Awaited<ReturnType<typeof startStub>>;

async function textOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
}
