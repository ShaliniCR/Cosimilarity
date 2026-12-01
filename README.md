# Cosimilarity

A React app that computes cosine similarity between text strings using **Gemini Embedding 2** (`gemini-embedding-2`) and a **vector database** (Qdrant).

## Features

- Enter two or more texts (add or remove input boxes as needed).
- Each text is embedded with Gemini Embedding 2 (3072 dimensions). The text and its vector are stored in Qdrant.
- Pick any two stored texts to see their cosine similarity.
- Every pairwise similarity is listed, sorted from highest to lowest. Click a row to select that pair.
- Duplicate texts are skipped, so nothing gets embedded twice. Texts can be deleted one by one or all at once.

## Architecture

```
React (Vite)  ──/api──▶  Express server  ──▶  Gemini API (gemini-embedding-2)
                              │
                              └──────────▶  Qdrant vector DB (text + embedding)
```

- **The API key never reaches the browser.** The browser only calls this app's own `/api` routes. The Express server reads `GEMINI_API_KEY` from its environment and calls Gemini. `.env` is in `.gitignore`.
- Similarity scores are computed on the server from vectors read back out of the vector DB.
- Gemini Embedding 2 ignores the old `taskType` field, so the server adds the prefix `task: sentence similarity | query: ` to each text before embedding it. Without the prefix, short sentences group by wording instead of meaning.
- If `QDRANT_URL` is not set, the server falls back to an in-memory vector store for local development. That data is lost when the server restarts.

### API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/texts` | List stored texts |
| POST | `/api/texts` `{ texts: string[] }` | Embed and store new texts |
| DELETE | `/api/texts/:id` / `/api/texts` | Delete one text / all texts |
| GET | `/api/similarity?a=<id>&b=<id>` | Cosine similarity of two texts |
| GET | `/api/pairs` | All pairwise scores, sorted from highest to lowest |

## Run locally

```bash
npm install
cp .env.example .env      # then fill in GEMINI_API_KEY (and optionally the Qdrant values)
npm run dev               # API on :3001, UI on http://localhost:5173
# or, production-style:
npm run build && npm start   # http://localhost:3001
```

## Deploy (Render + Qdrant Cloud)

1. Create a free cluster at [cloud.qdrant.io](https://cloud.qdrant.io) and copy its URL and API key. The app creates the `texts` collection (3072 dimensions, cosine distance) the first time it starts.
2. On [render.com](https://render.com), choose **New → Blueprint** and select this repo. Render reads `render.yaml`.
3. Set the environment variables `GEMINI_API_KEY`, `QDRANT_URL` and `QDRANT_API_KEY` in the Render dashboard.
