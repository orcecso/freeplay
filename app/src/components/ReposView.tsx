import { useEffect, useId, useState } from "react";
import { api, RepoSource } from "../api";

interface Props {
  onChanged: () => void;
}

export function ReposView({ onChanged }: Props) {
  const [repos, setRepos] = useState<RepoSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const repoUrlId = useId();

  const load = async () => {
    setLoading(true);
    try {
      setRepos(await api.listRepos());
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const idx = await api.addRepo(url.trim());
      setUrl("");
      setMessage({
        kind: "success",
        text: `Added "${idx.repo_name}" (${idx.trainers.length} trainer${idx.trainers.length === 1 ? "" : "s"} indexed).`,
      });
      await load();
      onChanged();
    } catch (err) {
      setMessage({ kind: "error", text: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (repoId: string) => {
    setMessage(null);
    try {
      await api.removeRepo(repoId);
      await load();
      onChanged();
    } catch (err) {
      setMessage({ kind: "error", text: String(err) });
    }
  };

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <h1>Trainer Repositories</h1>
          <div className="muted">
            Subscribe to GitHub raw <code>index.json</code> URLs or local <code>file:///</code>{" "}
            catalogs.
          </div>
        </div>
      </div>

      <form className="panel" onSubmit={handleAdd}>
        <div className="field">
          <label htmlFor={repoUrlId} className="field-label">
            Repository <code>index.json</code> URL
          </label>
          <div className="row-wrap">
            <input
              id={repoUrlId}
              className="input mono-input"
              style={{ flex: 1, minWidth: 240 }}
              type="url"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://raw.githubusercontent.com/<owner>/<repo>/main/index.json"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button className="btn" type="submit" disabled={busy || !url.trim()}>
              {busy ? "Adding…" : "Add Repository"}
            </button>
          </div>
        </div>
      </form>

      {message && <div className={`banner ${message.kind}`}>{message.text}</div>}

      {loading && repos.length === 0 ? (
        <div className="panel">
          <div className="muted">Loading configured repositories…</div>
        </div>
      ) : repos.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">Zero repositories configured</div>
          <div className="muted">
            FreePlay ships with no bundled trainers (Tachiyomi model). Paste a community{" "}
            <code>index.json</code> URL above, or test locally with{" "}
            <code>examples/sample-repo/index.json</code>.
          </div>
        </div>
      ) : (
        <div className="list-surface" role="list">
          {repos.map((r) => (
            <div className="list-row" role="listitem" key={r.repo_id}>
              <div className="list-row-main">
                <div className="list-row-title">
                  <span>{r.repo_name}</span>
                  <span className="tag">{r.repo_id}</span>
                </div>
                <div className="meta-line">
                  <code style={{ wordBreak: "break-all" }}>{r.index_url}</code>
                </div>
              </div>
              <div className="list-row-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label={`Remove ${r.repo_name}`}
                  onClick={() => handleRemove(r.repo_id)}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
