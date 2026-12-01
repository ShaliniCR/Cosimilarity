import { useEffect, useState, useCallback } from 'react';
import { api } from './api.js';

const SAMPLE = [
  'The cat sat on the mat.',
  'A kitten is resting on a rug.',
  'Stock markets fell sharply today.',
  'Investors lost money as shares dropped.',
];

function scoreLabel(s) {
  if (s >= 0.85) return 'Very similar';
  if (s >= 0.7) return 'Similar';
  if (s >= 0.5) return 'Somewhat related';
  return 'Not very related';
}

function ScoreBar({ score }) {
  const pct = Math.max(0, Math.min(1, score)) * 100;
  return (
    <div className="bar" aria-hidden="true">
      <div className="bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function App() {
  const [inputs, setInputs] = useState(['', '']);
  const [texts, setTexts] = useState([]);
  const [pairs, setPairs] = useState([]);
  const [selA, setSelA] = useState('');
  const [selB, setSelB] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [info, setInfo] = useState(null);

  const refresh = useCallback(async (list) => {
    const t = list ?? (await api.listTexts()).texts;
    setTexts(t);
    setPairs(t.length >= 2 ? (await api.pairs()).pairs : []);
    setSelA((a) => (t.some((x) => x.id === a) ? a : ''));
    setSelB((b) => (t.some((x) => x.id === b) ? b : ''));
  }, []);

  useEffect(() => {
    api.health().then(setInfo).catch(() => {});
    refresh().catch((e) => setError(e.message));
  }, [refresh]);

  useEffect(() => {
    setResult(null);
    if (!selA || !selB) return;
    let cancelled = false;
    api.similarity(selA, selB)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [selA, selB]);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const filled = inputs.map((s) => s.trim()).filter(Boolean);

  const submit = (e) => {
    e.preventDefault();
    if (!filled.length) return;
    run(async () => {
      const r = await api.addTexts(filled);
      await refresh(r.texts);
      setInputs(['', '']);
      setNotice(
        `Embedded and stored ${r.added} text${r.added === 1 ? '' : 's'}` +
          (r.skippedDuplicates ? ` (${r.skippedDuplicates} duplicate${r.skippedDuplicates === 1 ? '' : 's'} skipped)` : '') + '.'
      );
    });
  };

  const updateInput = (i, v) => setInputs((xs) => xs.map((x, j) => (j === i ? v : x)));
  const removeInput = (i) => setInputs((xs) => (xs.length <= 1 ? [''] : xs.filter((_, j) => j !== i)));

  return (
    <div className="page">
      <header>
        <h1>Cosimilarity</h1>
        <p className="sub">
          Cosine similarity between texts, embedded with <strong>{info?.model ?? 'gemini-embedding-2'}</strong> and stored
          in a vector database{info ? <> (<strong>{info.vectorStore}</strong>)</> : null}.
        </p>
      </header>

      {error && <div className="alert error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss">×</button></div>}
      {notice && <div className="alert ok">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}

      <section className="card">
        <h2>1. Add texts</h2>
        <form onSubmit={submit}>
          {inputs.map((v, i) => (
            <div className="input-row" key={i}>
              <span className="idx">{i + 1}</span>
              <textarea
                rows={2}
                value={v}
                maxLength={2000}
                placeholder={`Text ${i + 1}`}
                onChange={(e) => updateInput(i, e.target.value)}
              />
              <button type="button" className="icon" onClick={() => removeInput(i)} aria-label={`Remove input ${i + 1}`}>×</button>
            </div>
          ))}
          <div className="actions">
            <button type="button" className="ghost" onClick={() => setInputs((xs) => [...xs, ''])}>+ Add another</button>
            <button type="button" className="ghost" onClick={() => setInputs(SAMPLE)}>Fill sample texts</button>
            <span className="spacer" />
            <button type="submit" className="primary" disabled={busy || !filled.length}>
              {busy ? 'Working…' : `Embed & store ${filled.length || ''}`.trim()}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Stored texts <span className="count">{texts.length}</span></h2>
          {texts.length > 0 && (
            <button className="ghost danger" disabled={busy} onClick={() => run(async () => { await api.clearTexts(); await refresh([]); })}>
              Clear all
            </button>
          )}
        </div>
        {texts.length === 0 ? (
          <p className="empty">Nothing stored yet. Add at least two texts above.</p>
        ) : (
          <ul className="stored">
            {texts.map((t, i) => (
              <li key={t.id}>
                <span className="idx">{i + 1}</span>
                <span className="text">{t.text}</span>
                <button className="icon" disabled={busy} aria-label="Delete text"
                  onClick={() => run(async () => refresh((await api.removeText(t.id)).texts))}>×</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>2. Compare two texts</h2>
        {texts.length < 2 ? (
          <p className="empty">Store at least two texts to compare them.</p>
        ) : (
          <>
            <div className="selects">
              <label>Text A
                <select value={selA} onChange={(e) => setSelA(e.target.value)}>
                  <option value="">Select…</option>
                  {texts.map((t, i) => <option key={t.id} value={t.id}>{i + 1}. {t.text}</option>)}
                </select>
              </label>
              <label>Text B
                <select value={selB} onChange={(e) => setSelB(e.target.value)}>
                  <option value="">Select…</option>
                  {texts.map((t, i) => <option key={t.id} value={t.id}>{i + 1}. {t.text}</option>)}
                </select>
              </label>
            </div>
            {result && (
              <div className="result">
                <div className="big">{result.score.toFixed(4)}</div>
                <div className="result-meta">
                  <ScoreBar score={result.score} />
                  <span>{scoreLabel(result.score)}</span>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>3. All pairwise similarities <span className="count">{pairs.length}</span></h2>
        {pairs.length === 0 ? (
          <p className="empty">Pairs appear here once two or more texts are stored.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th>Text A</th><th>Text B</th><th className="num">Cosine similarity</th></tr>
              </thead>
              <tbody>
                {pairs.map((p, i) => (
                  <tr key={`${p.a.id}-${p.b.id}`}
                    className={(selA === p.a.id && selB === p.b.id) || (selA === p.b.id && selB === p.a.id) ? 'hl' : ''}
                    onClick={() => { setSelA(p.a.id); setSelB(p.b.id); }}
                    title="Click to select this pair">
                    <td className="rank">{i + 1}</td>
                    <td>{p.a.text}</td>
                    <td>{p.b.text}</td>
                    <td className="num">
                      <span className="score">{p.score.toFixed(4)}</span>
                      <ScoreBar score={p.score} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer>The Gemini API key stays on the server; the browser only talks to this app's <code>/api</code>.</footer>
    </div>
  );
}
