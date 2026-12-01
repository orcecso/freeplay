import { useEffect, useId, useState } from "react";
import { api, CatalogHit } from "../api";

interface Props {
  onInstalled: () => void;
  onGoRepos: () => void;
}

export function BrowseView({ onInstalled, onGoRepos }: Props) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const searchInputId = useId();

  const search = async (q: string) => {
    setLoading(true);
    try {
      const res = await api.searchCatalog(q);
      setHits(res);
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    search("");
  }, []);

  const handleRefresh = async () => {
    setMessage(null);
    setLoading(true);
    try {
      const res = await api.refreshRepos();
      await search(query);
      if (res.errors.length > 0) {
        setMessage({
          kind: "error",
          text: `Refreshed ${res.refreshed} repo(s); failed: ${res.errors.join("; ")}`,
        });
      } else {
        setMessage({ kind: "success", text: `Refreshed ${res.refreshed} repository catalog(s).` });
      }
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
      setLoading(false);
    }
  };

  const handleInstall = async (hit: CatalogHit) => {
    const key = `${hit.repo_id}:${hit.item.id}`;
    setBusyKey(key);
    setMessage(null);
    try {
      const rec = await api.installTrainer(hit.repo_id, hit.item.id);
      setMessage({
        kind: "success",
        text: `Installed ${rec.title} v${rec.version} (SHA-256 verified).`,
      });
      await search(query);
      onInstalled();
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <h1>Community Catalog</h1>
          <div className="meta-line">
            <span className="tabular">
              {loading ? "Searching catalogs…" : `${hits.length} trainer${hits.length === 1 ? "" : "s"}`}
            </span>
            <span className="meta-sep">·</span>
            <span>SHA-256 verified manifests</span>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={loading}
          onClick={handleRefresh}
        >
          Refresh Catalogs
        </button>
      </div>

      <search>
        <div className="field">
          <label htmlFor={searchInputId} className="field-label">
            Search by game title, process executable, or Steam AppID
          </label>
          <input
            id={searchInputId}
            className="input"
            type="search"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="e.g. WarhammerSurvivors.exe, 2345670, RPG"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              search(e.target.value);
            }}
          />
        </div>
      </search>

      {message && <div className={`banner ${message.kind}`}>{message.text}</div>}

      {loading && hits.length === 0 ? (
        <div className="panel">
          <div className="muted">Loading repository catalogs…</div>
        </div>
      ) : hits.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">
            {query.trim() ? `No trainers matching "${query}"` : "No community catalogs loaded"}
          </div>
          <div className="muted">
            {query.trim()
              ? "Try searching by executable filename (e.g. game.exe) or clear the filter."
              : "Subscribe to a GitHub index.json feed in Repositories to browse community trainers."}
          </div>
          {!query.trim() && (
            <button type="button" className="btn" style={{ marginTop: 4 }} onClick={onGoRepos}>
              Configure Repositories
            </button>
          )}
        </div>
      ) : (
        <div className="list-surface" role="list">
          {hits.map((hit) => {
            const key = `${hit.repo_id}:${hit.item.id}`;
            const upToDate = hit.installed_version === hit.item.trainer_version;
            const hasUpdate = Boolean(hit.installed_version && !upToDate);
            return (
              <div className="list-row" role="listitem" key={key}>
                <div className="list-row-main">
                  <div className="list-row-title">
                    <span>{hit.item.title}</span>
                    <span className="mono muted" style={{ fontSize: 12, fontWeight: 500 }}>
                      v{hit.item.trainer_version}
                    </span>
                    {hit.item.sha256 && <span className="tag tag-live">SHA-256</span>}
                    {upToDate && <span className="tag">Installed</span>}
                  </div>
                  {hit.item.description && (
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {hit.item.description}
                    </div>
                  )}
                  <div className="meta-line">
                    <code>{hit.item.processes.join(", ")}</code>
                    <span className="meta-sep">·</span>
                    <span>{hit.repo_name}</span>
                    <span className="meta-sep">·</span>
                    <span>by {hit.item.author}</span>
                  </div>
                </div>

                <div className="list-row-actions">
                  <button
                    type="button"
                    className={upToDate ? "btn btn-secondary" : "btn"}
                    disabled={busyKey === key || upToDate}
                    onClick={() => handleInstall(hit)}
                  >
                    {busyKey === key
                      ? "Installing…"
                      : upToDate
                        ? "Up to Date"
                        : hasUpdate
                          ? `Update → v${hit.item.trainer_version}`
                          : "Install"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
