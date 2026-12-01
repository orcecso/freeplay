import { useEffect, useId, useState } from "react";
import { api, ProcessDto } from "../api";
import { ModalDialog } from "./ModalDialog";

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (proc: ProcessDto) => void;
}

const MAX_RENDERED_PROCESSES = 120;

export function ProcessPickerModal({ open, onClose, onSelect }: Props) {
  const [processes, setProcesses] = useState<ProcessDto[]>([]);
  const [query, setQuery] = useState("");
  const [includeSystem, setIncludeSystem] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filterId = useId();
  const sysCheckId = useId();

  const load = async (showSys: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listRunningProcesses(showSys);
      setProcesses(list);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setQuery("");
      load(includeSystem);
    }
  }, [open, includeSystem]);

  const q = query.trim().toLowerCase();
  const filtered = processes.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.window_title && p.window_title.toLowerCase().includes(q)) ||
      String(p.pid) === q
  );
  const visible = filtered.slice(0, MAX_RENDERED_PROCESSES);

  return (
    <ModalDialog open={open} onClose={onClose} titleId="process-picker-title" size="lg">
      <div className="dialog-body">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h1 id="process-picker-title" className="dialog-title">
              Attach to Running Process
            </h1>
            <div className="muted">
              User games &amp; Steam Proton titles listed first.
            </div>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>

        <search>
          <div className="field">
            <label htmlFor={filterId} className="field-label">
              Filter by window title, executable, or PID
            </label>
            <div className="row">
              <input
                id={filterId}
                className="input"
                type="search"
                autoFocus
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="e.g. WarhammerSurvivors.exe or 23044"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => load(includeSystem)}
              >
                Refresh
              </button>
            </div>
          </div>
        </search>

        <div className="row" style={{ justifyContent: "space-between" }}>
          <label htmlFor={sysCheckId} className="checkbox-row">
            <input
              id={sysCheckId}
              type="checkbox"
              checked={includeSystem}
              onChange={(e) => setIncludeSystem(e.target.checked)}
            />
            <span>Include OS background processes</span>
          </label>
          {!loading && (
            <span className="muted tabular" style={{ fontSize: 12 }}>
              {filtered.length > MAX_RENDERED_PROCESSES
                ? `Showing top ${MAX_RENDERED_PROCESSES} of ${filtered.length} — type to narrow`
                : `${filtered.length} process${filtered.length === 1 ? "" : "es"}`}
            </span>
          )}
        </div>

        {error && <div className="banner error">{error}</div>}

        <div className="process-list">
          {loading ? (
            <div className="muted" style={{ padding: 14 }}>
              Enumerating running processes…
            </div>
          ) : visible.length === 0 ? (
            <div className="muted" style={{ padding: 14 }}>
              No matching processes found. Launch your single-player game first, then click Refresh.
            </div>
          ) : (
            visible.map((p) => (
              <button
                type="button"
                key={`${p.pid}-${p.name}`}
                className="process-item"
                onClick={() => {
                  onSelect(p);
                  onClose();
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="row-wrap">
                    <strong>{p.window_title || p.name}</strong>
                    {p.window_title && (
                      <span className="tag tag-live">
                        {p.window_title.endsWith("(Proton)")
                          ? "Proton"
                          : p.window_title.endsWith("(Steam)")
                            ? "Steam"
                            : "Window"}
                      </span>
                    )}
                  </div>
                  <div className="meta-line">
                    <code>{p.name}</code>
                    <span className="meta-sep">·</span>
                    <span className="mono">PID {p.pid}</span>
                  </div>
                </div>
                <span className="tag tag-accent">Attach</span>
              </button>
            ))
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
