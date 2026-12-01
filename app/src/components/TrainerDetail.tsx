import { useEffect, useState } from "react";
import { api, ProcessDto, SessionStatus, TrainerEntry, TrainerManifest } from "../api";
import { ProcessPickerModal } from "./ProcessPickerModal";

interface Props {
  trainerId: string;
  session: SessionStatus;
  onSessionChange: (s: SessionStatus) => void;
  onBack: () => void;
}

export function TrainerDetail({ trainerId, session, onSessionChange, onBack }: Props) {
  const [manifest, setManifest] = useState<TrainerManifest | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [frozen, setFrozen] = useState<Record<string, boolean>>({});
  const [patches, setPatches] = useState<Record<string, boolean>>({});
  const [exportedXml, setExportedXml] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const isAttachedToThis = session.attached && session.trainer_id === trainerId && session.alive;

  useEffect(() => {
    api
      .loadTrainer(trainerId)
      .then((m) => {
        setManifest(m);
        const initVals: Record<string, string> = {};
        for (const e of m.entries) {
          if (e.default_value !== undefined) initVals[e.id] = String(e.default_value);
        }
        setValues(initVals);
      })
      .catch((e) => setMessage({ kind: "error", text: String(e) }));
  }, [trainerId]);

  const handleAttach = async () => {
    setMessage(null);
    try {
      const s = await api.attachTrainer(trainerId);
      onSessionChange(s);
      setMessage({
        kind: "success",
        text: `Attached to ${s.process_name} (PID ${s.pid}). Controls armed.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const handleAttachPicked = async (proc: ProcessDto) => {
    setMessage(null);
    try {
      const s = await api.attachTrainerToPid(trainerId, proc.pid, proc.name);
      onSessionChange(s);
      setMessage({
        kind: "success",
        text: `Attached to ${s.process_name} (PID ${s.pid}). Controls armed.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const handleDetach = async () => {
    const s = await api.detachTrainer();
    onSessionChange(s);
    setFrozen({});
    setPatches({});
  };

  const handleRead = async (entry: TrainerEntry) => {
    try {
      const val = await api.readEntry(entry.id);
      setValues((prev) => ({ ...prev, [entry.id]: val }));
    } catch (e) {
      setMessage({ kind: "error", text: `${entry.label}: ${e}` });
    }
  };

  const handleWrite = async (entry: TrainerEntry) => {
    const num = Number(values[entry.id]);
    if (Number.isNaN(num)) {
      setMessage({ kind: "error", text: `${entry.label}: enter a valid numeric value.` });
      return;
    }
    try {
      await api.writeEntry(entry.id, num);
      setMessage({ kind: "success", text: `Wrote ${num} to ${entry.label}.` });
    } catch (e) {
      setMessage({ kind: "error", text: `${entry.label}: ${e}` });
    }
  };

  const handleFreezeToggle = async (entry: TrainerEntry) => {
    const next = !frozen[entry.id];
    const parsed = values[entry.id] !== undefined ? Number(values[entry.id]) : undefined;
    try {
      const active = await api.setFreeze(
        entry.id,
        next,
        parsed !== undefined && !Number.isNaN(parsed) ? parsed : undefined
      );
      setFrozen((prev) => ({ ...prev, [entry.id]: active }));
    } catch (e) {
      setMessage({ kind: "error", text: `${entry.label}: ${e}` });
    }
  };

  const handlePatchToggle = async (entry: TrainerEntry) => {
    const next = !patches[entry.id];
    try {
      const active = await api.togglePatch(entry.id, next);
      setPatches((prev) => ({ ...prev, [entry.id]: active }));
    } catch (e) {
      setMessage({ kind: "error", text: `${entry.label}: ${e}` });
    }
  };

  const startEditing = (entry: TrainerEntry) => {
    setEditingEntryId(entry.id);
    setEditingLabel(entry.label);
  };

  const cancelEditing = () => {
    setEditingEntryId(null);
    setEditingLabel("");
  };

  const commitRename = async (entry: TrainerEntry) => {
    const trimmed = editingLabel.trim();
    if (!trimmed || trimmed === entry.label) {
      cancelEditing();
      return;
    }
    try {
      const updated = await api.renameTrainerEntry(trainerId, entry.id, trimmed);
      setManifest(updated);
      setMessage({ kind: "success", text: `Renamed "${entry.label}" to "${trimmed}".` });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      cancelEditing();
    }
  };

  const handleExportCt = async () => {
    try {
      const res = await api.exportCt(trainerId);
      setExportedXml(res.xml);
      if (res.skipped.length > 0) {
        setMessage({
          kind: "success",
          text: `Exported .CT XML (${res.skipped.length} non-static entries omitted).`,
        });
      }
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCombine = async (idsToCombine: string[]) => {
    if (idsToCombine.length < 2) return;
    setMessage(null);
    try {
      const updated = await api.combineTrainerEntries(trainerId, idsToCombine);
      setManifest(updated);
      setSelectedIds([]);
      setFrozen({});
      setMessage({
        kind: "success",
        text: `Combined ${idsToCombine.length} entries into 1 linked entry.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  if (!manifest) {
    return (
      <div className="panel">
        <div className="muted">Loading trainer manifest…</div>
      </div>
    );
  }

  const valueEntries = manifest.entries.filter((e) => e.kind === "value");
  const combinableGroup = (() => {
    const byType = new Map<string, string[]>();
    for (const e of valueEntries) {
      if (!e.value_type) continue;
      const list = byType.get(e.value_type) ?? [];
      list.push(e.id);
      byType.set(e.value_type, list);
    }
    for (const ids of byType.values()) {
      if (ids.length >= 2) return ids;
    }
    return null;
  })();

  // Group entries cleanly by category while preserving manifest order
  const groups: { category: string; items: TrainerEntry[] }[] = [];
  for (const entry of manifest.entries) {
    const cat = entry.category?.trim() || "Controls";
    const existing = groups.find((g) => g.category === cat);
    if (existing) {
      existing.items.push(entry);
    } else {
      groups.push({ category: cat, items: [entry] });
    }
  }

  const activeCount =
    Object.values(patches).filter(Boolean).length + Object.values(frozen).filter(Boolean).length;

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <div className="row-wrap">
            <button type="button" className="btn btn-secondary" onClick={onBack}>
              ← Library
            </button>
            <h1>{manifest.game.title}</h1>
            {isAttachedToThis ? (
              <span className="tag tag-live">
                LIVE · PID {session.pid}
              </span>
            ) : (
              <span className="tag">Detached</span>
            )}
            {activeCount > 0 && (
              <span className="tag tag-accent">{activeCount} active</span>
            )}
          </div>
          <div className="meta-line">
            <code>{manifest.game.processes.join(", ")}</code>
            <span className="meta-sep">·</span>
            <span>{manifest.game.pointer_width}-bit</span>
            <span className="meta-sep">·</span>
            <span className="mono">v{manifest.version}</span>
            <span className="meta-sep">·</span>
            <span>by {manifest.author}</span>
          </div>
        </div>

        <div className="row-wrap">
          {selectedIds.length >= 2 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleCombine(selectedIds)}
            >
              Combine Selected ({selectedIds.length})
            </button>
          ) : (
            combinableGroup && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleCombine(combinableGroup)}
              >
                Combine Same Type ({combinableGroup.length})
              </button>
            )
          )}
          <button type="button" className="btn btn-secondary" onClick={handleExportCt}>
            Export .CT
          </button>
          {isAttachedToThis ? (
            <button type="button" className="btn btn-danger" onClick={handleDetach}>
              Detach Process
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPickerOpen(true)}
              >
                Pick Process…
              </button>
              <button type="button" className="btn" onClick={handleAttach}>
                Attach to Game
              </button>
            </>
          )}
        </div>
      </div>

      {!isAttachedToThis && (
        <div className="banner">
          Attach to <code>{manifest.game.processes[0] ?? "your game"}</code> (or click{" "}
          <strong>Pick Process…</strong>) to arm patches and edit live memory values.
        </div>
      )}

      {message && <div className={`banner ${message.kind}`}>{message.text}</div>}

      {exportedXml && (
        <div className="panel">
          <div className="panel-header">
            <h2>Exported Cheat Engine (.CT) XML</h2>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setExportedXml(null)}
            >
              Close
            </button>
          </div>
          <label htmlFor="exported-ct-xml" className="visually-hidden">
            Exported Cheat Engine XML
          </label>
          <textarea id="exported-ct-xml" className="textarea" readOnly value={exportedXml} />
        </div>
      )}

      {manifest.entries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-title">No declarative entries in this trainer</div>
          <div className="muted">
            This <code>.CT</code> table likely relies on Lua or unsupported symbol scripts that
            were skipped for safety during import.
          </div>
        </div>
      ) : (
        groups.map((group) => (
          <section className="list-surface" key={group.category} aria-label={group.category}>
            <div className="list-group-header">
              <span>{group.category}</span>
              <span className="mono">{group.items.length}</span>
            </div>

            {group.items.map((entry) => {
              const isPatchArmed = Boolean(patches[entry.id]);
              const isValueFrozen = Boolean(frozen[entry.id]);
              return (
                <div
                  className={`list-row ${isPatchArmed ? "is-armed" : isValueFrozen ? "is-frozen" : ""}`}
                  key={entry.id}
                >
                  <div className="list-row-main">
                    <div className="list-row-title">
                      {entry.kind === "value" && valueEntries.length >= 2 && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${entry.label} to combine`}
                          checked={selectedIds.includes(entry.id)}
                          onChange={() => toggleSelect(entry.id)}
                        />
                      )}

                      {entry.hotkey && <kbd title="Trainer hotkey">{entry.hotkey}</kbd>}

                      {editingEntryId === entry.id ? (
                        <>
                          <label htmlFor={`rename-${entry.id}`} className="visually-hidden">
                            Rename {entry.label}
                          </label>
                          <input
                            id={`rename-${entry.id}`}
                            className="input editable-label-input"
                            autoFocus
                            value={editingLabel}
                            onChange={(e) => setEditingLabel(e.target.value)}
                            onBlur={() => commitRename(entry)}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              if (e.key === "Enter") {
                                e.currentTarget.blur();
                              } else if (e.key === "Escape") {
                                cancelEditing();
                              }
                            }}
                          />
                        </>
                      ) : (
                        <button
                          type="button"
                          className="editable-label-btn"
                          aria-label={`Rename ${entry.label}`}
                          onClick={() => startEditing(entry)}
                        >
                          <span>{entry.label}</span>
                          <svg
                            className="rename-icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </button>
                      )}

                      <span className="tag">
                        {entry.kind === "value"
                          ? entry.value_type
                          : entry.kind === "auto_assembler"
                            ? "x64 AA"
                            : "AoB"}
                      </span>

                      {entry.kind === "value" &&
                        entry.extra_addresses &&
                        entry.extra_addresses.length > 0 && (
                          <span className="tag tag-live">
                            {1 + entry.extra_addresses.length} linked
                          </span>
                        )}
                    </div>

                    {entry.description &&
                      !/^(x64 Auto Assembler script|Extracted declarative AoB)/i.test(
                        entry.description
                      ) && (
                        <div className="muted" style={{ fontSize: 12 }}>
                          {entry.description}
                        </div>
                      )}
                  </div>

                  {entry.kind === "value" ? (
                    <div className="list-row-actions">
                      <label htmlFor={`val-${entry.id}`} className="visually-hidden">
                        Value for {entry.label}
                      </label>
                      <input
                        id={`val-${entry.id}`}
                        className="input mono-input"
                        style={{ width: 116 }}
                        inputMode="decimal"
                        placeholder="0"
                        value={values[entry.id] ?? ""}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        disabled={!isAttachedToThis}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={!isAttachedToThis}
                        onClick={() => handleRead(entry)}
                      >
                        Read
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={!isAttachedToThis}
                        onClick={() => handleWrite(entry)}
                      >
                        Write
                      </button>
                      <button
                        type="button"
                        className="arm-switch freeze-mode"
                        aria-pressed={isValueFrozen}
                        disabled={!isAttachedToThis}
                        onClick={() => handleFreezeToggle(entry)}
                      >
                        <span className="arm-track" aria-hidden="true">
                          <span className="arm-thumb" />
                        </span>
                        <span>{isValueFrozen ? "Frozen" : "Freeze"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="list-row-actions">
                      <button
                        type="button"
                        className="arm-switch"
                        aria-pressed={isPatchArmed}
                        disabled={!isAttachedToThis}
                        onClick={() => handlePatchToggle(entry)}
                      >
                        <span className="arm-track" aria-hidden="true">
                          <span className="arm-thumb" />
                        </span>
                        <span>{isPatchArmed ? "Armed" : "Off"}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))
      )}

      <ProcessPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAttachPicked}
      />
    </>
  );
}
