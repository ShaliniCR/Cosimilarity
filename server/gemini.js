const MODEL = 'gemini-embedding-2';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:batchEmbedContents`;
// Gemini Embedding 2 ignores the legacy `taskType` field; the task is given as a prompt prefix instead.
// Without it, short sentences cluster by surface form rather than meaning.
const TASK_PREFIX = 'task: sentence similarity | query: ';

/** Embed many texts in one call. Returns an array of number[] in the same order. */
export async function embedTexts(texts) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set on the server');

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${MODEL}`,
        content: { parts: [{ text: TASK_PREFIX + text }] },
      })),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini API error: ${data.error?.message || res.statusText}`);
  return data.embeddings.map((e) => e.values);
}

export const EMBEDDING_MODEL = MODEL;
