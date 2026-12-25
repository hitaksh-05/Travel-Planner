import { z } from 'zod';
import { MAX_ANSWER, MAX_EARLIER, MAX_QUESTION } from '@/lib/domain/assistant';

const question = z.string().trim().min(1).max(MAX_QUESTION);

/** The chat is kept only in the browser, which sends the last part of it along. */
export const assistantQuestion = z.strictObject({
  question,
  earlier: z.array(z.strictObject({ question, answer: z.string().max(MAX_ANSWER) })).max(MAX_EARLIER),
});
export type AssistantQuestion = z.infer<typeof assistantQuestion>;
