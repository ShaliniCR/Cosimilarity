import 'dotenv/config';
import express from 'express';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedTexts, EMBEDDING_MODEL } from './gemini.js';
import { createVectorStore } from './vectorStore.js';
import { cosineSimilarity, allPairs } from './similarity.js';

const EMBEDDING_DIM = 3072;
const MAX_TEXTS_PER_REQUEST = 50;
const MAX_TEXT_LENGTH = 2000;

const app = express();
app.use(express.json({ limit: '1mb' }));

const store = createVectorStore();
await store.init(EMBEDDING_DIM);

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

app.get('/api/health', (_req, res) => res.json({ ok: true, model: EMBEDDING_MODEL, vectorStore: store.name }));

app.get('/api/texts', wrap(async (_req, res) => {
  res.json({ texts: await store.list() });
}));

// Embed new texts with Gemini and store them (text + vector) in the vector DB.
app.post('/api/texts', wrap(async (req, res) => {
  const incoming = Array.isArray(req.body?.texts) ? req.body.texts : [];
  const cleaned = [...new Set(incoming.map((t) => String(t ?? '').trim()).filter(Boolean))];
  if (cleaned.length === 0) return res.status(400).json({ error: 'Provide at least one non-empty text.' });
  if (cleaned.length > MAX_TEXTS_PER_REQUEST) {
    return res.status(400).json({ error: `At most ${MAX_TEXTS_PER_REQUEST} texts per request.` });
  }
  if (cleaned.some((t) => t.length > MAX_TEXT_LENGTH)) {
    return res.status(400).json({ error: `Each text must be at most ${MAX_TEXT_LENGTH} characters.` });
  }

  const existing = new Set((await store.list()).map((t) => t.text));
  const fresh = cleaned.filter((t) => !existing.has(t));
  if (fresh.length) {
    const vectors = await embedTexts(fresh);
    const now = Date.now();
    await store.upsert(fresh.map((text, i) => ({ id: randomUUID(), text, vector: vectors[i], createdAt: now + i })));
  }
  res.json({ added: fresh.length, skippedDuplicates: cleaned.length - fresh.length, texts: await store.list() });
}));

app.delete('/api/texts/:id', wrap(async (req, res) => {
  await store.remove(req.params.id);
  res.json({ texts: await store.list() });
}));

app.delete('/api/texts', wrap(async (_req, res) => {
  await store.clear();
  res.json({ texts: [] });
}));

// Cosine similarity of two selected texts, using vectors read back from the vector DB.
app.get('/api/similarity', wrap(async (req, res) => {
  const { a, b } = req.query;
  if (!a || !b) return res.status(400).json({ error: 'Query params a and b (text ids) are required.' });
  const records = await store.get(a === b ? [a] : [a, b]);
  const ra = records.find((r) => r.id === a);
  const rb = records.find((r) => r.id === b);
  if (!ra || !rb) return res.status(404).json({ error: 'Text not found.' });
  res.json({
    a: { id: ra.id, text: ra.text },
    b: { id: rb.id, text: rb.text },
    score: cosineSimilarity(ra.vector, rb.vector),
  });
}));

// Every pairwise similarity, sorted high to low.
app.get('/api/pairs', wrap(async (_req, res) => {
  res.json({ pairs: allPairs(await store.list({ withVectors: true })) });
}));

// Serve the built React app in production.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
app.use(express.static(dist));
app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`API listening on http://localhost:${port} (vector store: ${store.name})`));
