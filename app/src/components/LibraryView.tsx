import { useEffect, useState } from "react";
import { api, AvailableUpdate, InstalledRecord, SessionStatus } from "../api";

interface Props {
  session: SessionStatus;
  onOpenTrainer: (trainerId: string) => void;
  onUpdatesChanged: (count: number) => void;
  onGoBrowse: () => void;
  onGoImport: () => void;
}

export function LibraryView({
  session,
  onOpenTrainer,
  onUpdatesChanged,
  onGoBrowse,
  onGoImport,
}: Props) {
  const [installed, setInstalled] = useState<InstalledRecord[]>([]);
  const [updates, setUpdates] = useState<Record<string, AvailableUpdate>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setError(null);
      const [items, updList] = await Promise.all([api.listInstalled(), api.checkUpdates()]);
      setInstalled(items);
      const map: Record<string, AvailableUpdate> = {};
      for (const u of updList) map[u.trainer_id] = u;
      setUpdates(map);
      onUpdatesChanged(updList.length);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpgrade = async (u: AvailableUpdate) => {
    setBusyId(u.trainer_id);
    try {
      await api.installTrainer(u.repo_id, u.trainer_id);
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleUninstall = async (trainerId: string) => {
    setBusyId(trainerId);
    try {
      await api.uninstallTrainer(trainerId);
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <h1>Installed Trainers</h1>
          <div className="meta-line">
            <span className="tabular">
              {loading
                ? "Loading local trainers…"
                : `${installed.length} trainer${installed.length === 1 ? "" : "s"} installed`}
            </span>
            {Object.keys(updates).length > 0 && (
              <>
                <span className="meta-sep">·</span>
                <span className="tag tag-warning">
                  {Object.keys(updates).length} update{Object.keys(updates).length === 1 ? "" : "s"} ready
                </span>
              </>
            )}
          </div>
        </div>
        <button type="button" className="btn btn-secondary" disabled={loading} onClick={load}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && <div className="banner error">{error}</div>}

      {loading && installed.length === 0 ? (
        <div className="panel">
          <div className="muted">Reading installed trainer manifests…</div>
        </div>
      ) : installed.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">No trainers installed yet</div>
          <div className="muted">
            Install SHA-256 verified trainers from a community repository, or import an existing
            Cheat Engine <code>.CT</code> table from disk.
          </div>
          <div className="row-wrap" style={{ marginTop: 4 }}>
            <button type="button" className="btn" onClick={onGoBrowse}>
              Browse Catalog
            </button>
            <button type="button" className="btn btn-secondary" onClick={onGoImport}>
              Import .CT Table
            </button>
          </div>
        </div>
      ) : (
        <div className="list-surface" role="list">
          {installed.map((rec) => {
            const upd = updates[rec.trainer_id];
            const isActiveTrainer =
              session.attached && session.alive && session.trainer_id === rec.trainer_id;
            return (
              <div
                className={`list-row ${isActiveTrainer ? "is-armed" : ""}`}
                role="listitem"
                key={rec.trainer_id}
              >
                <div className="list-row-main">
                  <div className="list-row-title">
                    <span>{rec.title}</span>
                    <span className="mono muted" style={{ fontSize: 12, fontWeight: 500 }}>
                      v{rec.version}
                    </span>
                    {isActiveTrainer && <span className="tag tag-live">Attached</span>}
                    {upd && <span className="tag tag-warning">v{upd.available_version} available</span>}
                  </div>
                  <div className="meta-line">
                    <code>{rec.processes.join(", ")}</code>
                    <span className="meta-sep">·</span>
                    <span>by {rec.author}</span>
                    <span className="meta-sep">·</span>
                    <span>{rec.source_repo_id ? rec.source_repo_id : "Local .CT import"}</span>
                  </div>
                </div>

                <div className="list-row-actions">
                  {upd && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busyId === rec.trainer_id}
                      onClick={() => handleUpgrade(upd)}
                    >
                      Update to v{upd.available_version}
                    </button>
                  )}
                  <button
                    type="button"
                    className={isActiveTrainer ? "btn" : "btn btn-secondary"}
                    onClick={() => onOpenTrainer(rec.trainer_id)}
                  >
                    {isActiveTrainer ? "Controls →" : "Open"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busyId === rec.trainer_id}
                    aria-label={`Remove ${rec.title}`}
                    onClick={() => handleUninstall(rec.trainer_id)}
                  >
                    Remove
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
