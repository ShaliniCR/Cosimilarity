/**
 * Vector store abstraction.
 *  - QdrantStore: Qdrant vector database over its REST API (used when QDRANT_URL is set).
 *  - MemoryStore: in-process fallback for local development.
 * Each record: { id, text, vector, createdAt }
 */

class MemoryStore {
  name = 'In-memory (dev fallback)';
  #items = new Map();
  async init() {}
  async upsert(records) { for (const r of records) this.#items.set(r.id, r); }
  async list({ withVectors = false } = {}) {
    return [...this.#items.values()]
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((r) => (withVectors ? r : { id: r.id, text: r.text, createdAt: r.createdAt }));
  }
  async get(ids) { return ids.map((id) => this.#items.get(id)).filter(Boolean); }
  async remove(id) { this.#items.delete(id); }
  async clear() { this.#items.clear(); }
}

class QdrantStore {
  name = 'Qdrant';
  constructor({ url, apiKey, collection }) {
    this.url = url.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.collection = collection;
  }

  async #req(method, path, body) {
    const res = await fetch(`${this.url}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.apiKey ? { 'api-key': this.apiKey } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(`Qdrant error (${res.status}): ${data.status?.error || res.statusText}`);
      err.status = res.status;
      throw err;
    }
    return data.result;
  }

  async init(dimension) {
    try {
      await this.#req('GET', `/collections/${this.collection}`);
    } catch (e) {
      if (e.status !== 404) throw e;
      await this.#req('PUT', `/collections/${this.collection}`, {
        vectors: { size: dimension, distance: 'Cosine' },
      });
    }
  }

  #toRecord(p) {
    return {
      id: p.id,
      text: p.payload.text,
      createdAt: p.payload.createdAt,
      ...(p.vector ? { vector: p.vector } : {}),
    };
  }

  async upsert(records) {
    await this.#req('PUT', `/collections/${this.collection}/points?wait=true`, {
      points: records.map((r) => ({ id: r.id, vector: r.vector, payload: { text: r.text, createdAt: r.createdAt } })),
    });
  }

  async list({ withVectors = false } = {}) {
    const out = [];
    let offset = null;
    do {
      const res = await this.#req('POST', `/collections/${this.collection}/points/scroll`, {
        limit: 256,
        with_payload: true,
        with_vector: withVectors,
        ...(offset ? { offset } : {}),
      });
      out.push(...res.points.map((p) => this.#toRecord(p)));
      offset = res.next_page_offset;
    } while (offset);
    return out.sort((a, b) => a.createdAt - b.createdAt);
  }

  async get(ids) {
    const pts = await this.#req('POST', `/collections/${this.collection}/points`, {
      ids,
      with_payload: true,
      with_vector: true,
    });
    return pts.map((p) => this.#toRecord(p));
  }

  async remove(id) {
    await this.#req('POST', `/collections/${this.collection}/points/delete?wait=true`, { points: [id] });
  }

  async clear() {
    await this.#req('POST', `/collections/${this.collection}/points/delete?wait=true`, { filter: {} });
  }
}

export function createVectorStore() {
  const { QDRANT_URL, QDRANT_API_KEY, QDRANT_COLLECTION } = process.env;
  if (QDRANT_URL) {
    return new QdrantStore({ url: QDRANT_URL, apiKey: QDRANT_API_KEY, collection: QDRANT_COLLECTION || 'texts' });
  }
  return new MemoryStore();
}
