async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request('GET', '/api/health'),
  listTexts: () => request('GET', '/api/texts'),
  addTexts: (texts) => request('POST', '/api/texts', { texts }),
  removeText: (id) => request('DELETE', `/api/texts/${encodeURIComponent(id)}`),
  clearTexts: () => request('DELETE', '/api/texts'),
  similarity: (a, b) => request('GET', `/api/similarity?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
  pairs: () => request('GET', '/api/pairs'),
};
