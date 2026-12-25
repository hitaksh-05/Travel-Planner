import { z } from 'zod';
import { env } from '../env';

export interface Provider {
  /** For the log. */
  name: 'main' | 'fallback';
  baseUrl: string;
  key: string;
  model: string;
}

export interface Message {
  role: 'system' | 'user';
  content: string;
}

/** An answer that is no use. It never holds the key, the question or anything of the answer. */
export class AssistantError extends Error {
  /** `status` is that of the answer, if there was one. */
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AssistantError';
  }
}

/** Room for a few sentences and suggestions, and for models that think before they answer. */
const MAX_TOKENS = 2_000;
export const MAX_ANSWER_BYTES = 256 * 1024;

/** In the order to ask them. */
export function providers(): Provider[] {
  const settings = env();
  return (['main', 'fallback'] as const).flatMap((name): Provider[] => {
    const prefix = name === 'main' ? 'ASSISTANT' : 'ASSISTANT_FALLBACK';
    const { [`${prefix}_BASE_URL` as const]: baseUrl, [`${prefix}_API_KEY` as const]: key, [`${prefix}_MODEL` as const]: model } = settings;
    return baseUrl && key && model ? [{ name, baseUrl: baseUrl.replace(/\/+$/, ''), key, model }] : [];
  });
}

export const hasAssistant = (): boolean => providers().length > 0;

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });

/** The text that a provider answers with. Throws only `AssistantError`. */
export async function complete({ baseUrl, key, model }: Provider, messages: Message[], signal: AbortSignal): Promise<string> {
  let text: string;
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, max_tokens: MAX_TOKENS, temperature: 0.2, response_format: { type: 'json_object' } }),
      cache: 'no-store',
      // To follow a redirect would send the key and the plan elsewhere.
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new AssistantError(`The provider answered ${response.status}.`, response.status);
    }
    text = await readText(response);
  } catch (error) {
    if (error instanceof AssistantError) throw error;
    // The error itself may repeat the address or a header.
    throw new AssistantError(`The provider gave no answer (${error instanceof Error ? error.name : 'unknown'}).`);
  }
  const { success, data } = completion.safeParse(parseJson(text));
  if (!success) throw new AssistantError('The provider answered with something else than a message.');
  return data.choices[0].message.content;
}

/** Undefined for anything else. The parser's own error would repeat the text. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Stops reading as soon as there is too much. */
async function readText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done = true, value } = (await reader?.read()) ?? {};
    if (done || !value) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MAX_ANSWER_BYTES) {
      await reader?.cancel();
      throw new AssistantError('The provider answered with too much.');
    }
    chunks.push(value);
  }
}
