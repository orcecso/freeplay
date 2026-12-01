import { useEffect, useId, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  api,
  CapturedEntryInput,
  ProcessDto,
  ScanHitDto,
  ScannerExportResult,
  ScanValueTypeName,
} from "../api";
import { ProcessPickerModal } from "./ProcessPickerModal";

interface ScanProgress {
  phase: "first" | "next";
  current: number;
  total: number;
  regions_done: number;
  regions_total: number;
  hits_found: number;
  percent: number;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

interface Props {
  onOpenTrainer: (trainerId: string) => void;
}

function formatProcessTitle(processName: string): string {
  return processName
    .replace(/\.exe$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ScannerView({ onOpenTrainer }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attachedProc, setAttachedProc] = useState<ProcessDto | null>(null);

  const [valueType, setValueType] = useState<ScanValueTypeName>("i32");
  const [scanMode, setScanMode] = useState<
    "exact" | "increased" | "decreased" | "changed" | "unchanged"
  >("exact");
  const [scanValue, setScanValue] = useState("");
  const [hasFirstScan, setHasFirstScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [totalHits, setTotalHits] = useState(0);

  const baseId = useId();

  useEffect(() => {
    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    if (params?.get("demo") === "1") {
      setAttachedProc({
        pid: 23044,
        name: "WarhammerSurvivors.exe",
        window_title: "Warhammer Survivors",
        is_system: false,
      });
      setGameTitle("Warhammer Survivors");
      setTrainerId("warhammer-survivors");
      setScanValue("100");
      setHasFirstScan(true);
      setTotalHits(3);
      setProgress({
        phase: "first",
        current: 486 * 1024 * 1024,
        total: 486 * 1024 * 1024,
        regions_done: 612,
        regions_total: 612,
        hits_found: 3,
        percent: 100,
      });
      setPreview([
        {
          address: "0x7FF6A14028C4",
          value_type: "f32",
          value: "100.000",
          static_ref: "GameAssembly.dll+0x4B28C4",
        },
        {
          address: "0x1E4B90C11084",
          value_type: "i32",
          value: "100",
        },
        {
          address: "0x1E4B90C12400",
          value_type: "f64",
          value: "100.0000",
        },
      ]);
      setCaptured([
        {
          label: "Current Coins",
          category: "Player",
          address: "0x7FF6A14028C4",
          value_type: "f32",
          default_value: 99999,
          freeze: false,
        },
      ]);
    }
    let unlisten: (() => void) | undefined;
    listen<ScanProgress>("scanner-progress", (ev) => {
      setProgress(ev.payload);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {
        // Ignore outside Tauri shell
      });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const [preview, setPreview] = useState<ScanHitDto[]>([]);
  const [editValues, setEditValues] = useState<Record<string, string>>({});

  const [captured, setCaptured] = useState<CapturedEntryInput[]>([]);
  const [autoCombine, setAutoCombine] = useState(true);
  const [trainerId, setTrainerId] = useState("my-game-trainer");
  const [gameTitle, setGameTitle] = useState("My Single-Player Game");
  const [author, setAuthor] = useState("community");
  const [version, setVersion] = useState("1.0.0");
  const [steamAppId, setSteamAppId] = useState("");
  const [description, setDescription] = useState("");
  const [exportResult, setExportResult] = useState<ScannerExportResult | null>(null);

  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const handlePickProcess = async (proc: ProcessDto) => {
    setMessage(null);
    try {
      await api.scannerAttach(proc.pid, proc.name);
      setAttachedProc(proc);
      setHasFirstScan(false);
      setTotalHits(0);
      setPreview([]);
      setCaptured([]);
      setExportResult(null);
      const detectedTitle = proc.window_title?.trim() || formatProcessTitle(proc.name);
      if (detectedTitle) {
        setGameTitle(detectedTitle);
        const slug = detectedTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        if (slug) setTrainerId(`${slug}-id`);
      }
      setMessage({
        kind: "success",
        text: `Scanner attached to ${proc.name} (PID ${proc.pid}). Enter a value to First Scan.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const handleFirstScan = async () => {
    const num = Number(scanValue);
    if (!scanValue.trim() || Number.isNaN(num)) {
      setMessage({ kind: "error", text: "Enter a valid number to scan for." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.scannerFirstScan(valueType, num);
      setTotalHits(res.total_hits);
      setPreview(res.preview);
      setHasFirstScan(true);
      setMessage({
        kind: "success",
        text: `First Scan matched ${res.total_hits.toLocaleString()} address(es). Change the value in-game, then click Next Scan.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleNextScan = async () => {
    let num: number | undefined = undefined;
    if (scanMode === "exact") {
      num = Number(scanValue);
      if (!scanValue.trim() || Number.isNaN(num)) {
        setMessage({ kind: "error", text: "Enter the new exact value." });
        return;
      }
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.scannerNextScan(scanMode, valueType, num);
      setTotalHits(res.total_hits);
      setPreview(res.preview);
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    try {
      const res = await api.scannerRefreshPreview();
      setTotalHits(res.total_hits);
      setPreview(res.preview);
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const handleReset = () => {
    setHasFirstScan(false);
    setScanMode("exact");
    setScanValue("");
    setTotalHits(0);
    setPreview([]);
    setEditValues({});
    setProgress(null);
    setMessage(null);
  };

  const handleTestWrite = async (hit: ScanHitDto) => {
    const key = `${hit.address}:${hit.value_type}`;
    const raw = editValues[key] ?? hit.value;
    const num = Number(raw);
    if (Number.isNaN(num)) {
      setMessage({ kind: "error", text: "Enter a valid number to write." });
      return;
    }
    try {
      await api.scannerWriteAddress(hit.address, hit.value_type, num);
      setMessage({
        kind: "success",
        text: `Wrote ${num} (${hit.value_type}) to ${hit.address}.`,
      });
      await handleRefresh();
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const isHitCaptured = (hit: ScanHitDto) =>
    captured.some(
      (c) =>
        c.value_type === hit.value_type &&
        (c.address === hit.address || (c.extra_addresses ?? []).includes(hit.address))
    );

  const handleCapture = (hit: ScanHitDto) => {
    if (isHitCaptured(hit)) return;
    const key = `${hit.address}:${hit.value_type}`;
    const defaultNum = Number(editValues[key] ?? hit.value);
    const parsedDefault = Number.isNaN(defaultNum) ? undefined : defaultNum;

    setCaptured((prev) => {
      if (autoCombine && parsedDefault !== undefined) {
        const matchIdx = prev.findIndex(
          (c) => c.value_type === hit.value_type && c.default_value === parsedDefault
        );
        if (matchIdx !== -1) {
          return prev.map((c, i) =>
            i === matchIdx
              ? { ...c, extra_addresses: [...(c.extra_addresses ?? []), hit.address] }
              : c
          );
        }
      }
      return [
        ...prev,
        {
          label: `Value ${prev.length + 1}`,
          category: "Player",
          address: hit.address,
          extra_addresses: [],
          value_type: hit.value_type,
          default_value: parsedDefault,
          freeze: false,
        },
      ];
    });
  };

  const handleCaptureAllCombined = () => {
    const toAdd = visiblePreview;
    if (toAdd.length === 0) return;

    setCaptured((prev) => {
      const next = [...prev];
      const byType = new Map<string, ScanHitDto[]>();
      for (const hit of toAdd) {
        const list = byType.get(hit.value_type) ?? [];
        list.push(hit);
        byType.set(hit.value_type, list);
      }

      for (const [, group] of byType) {
        const first = group[0];
        const key = `${first.address}:${first.value_type}`;
        const defaultNum = Number(editValues[key] ?? first.value);
        const parsedDefault = Number.isNaN(defaultNum) ? undefined : defaultNum;
        const addrs = group.map((h) => h.address);

        if (autoCombine && parsedDefault !== undefined) {
          const matchIdx = next.findIndex(
            (c) => c.value_type === first.value_type && c.default_value === parsedDefault
          );
          if (matchIdx !== -1) {
            const existing = next[matchIdx];
            const existingSet = new Set([existing.address, ...(existing.extra_addresses ?? [])]);
            const fresh = addrs.filter((a) => !existingSet.has(a));
            next[matchIdx] = {
              ...existing,
              extra_addresses: [...(existing.extra_addresses ?? []), ...fresh],
            };
            continue;
          }
        }

        next.push({
          label: `Value ${next.length + 1}`,
          category: "Player",
          address: addrs[0],
          extra_addresses: addrs.slice(1),
          value_type: first.value_type,
          default_value: parsedDefault,
          freeze: false,
        });
      }
      return next;
    });
  };

  const handleCombineCapturedByType = () => {
    setCaptured((prev) => {
      const merged: CapturedEntryInput[] = [];
      for (const item of prev) {
        const idx = merged.findIndex((m) => m.value_type === item.value_type);
        if (idx === -1) {
          merged.push({ ...item, extra_addresses: [...(item.extra_addresses ?? [])] });
        } else {
          const target = merged[idx];
          const seen = new Set([target.address, ...(target.extra_addresses ?? [])]);
          const extras = [item.address, ...(item.extra_addresses ?? [])].filter(
            (a) => !seen.has(a)
          );
          merged[idx] = {
            ...target,
            extra_addresses: [...(target.extra_addresses ?? []), ...extras],
          };
        }
      }
      return merged;
    });
  };

  const handleExport = async (saveToLibrary: boolean) => {
    if (!attachedProc) return;
    if (captured.length === 0) {
      setMessage({ kind: "error", text: "Capture at least one address before exporting." });
      return;
    }
    setMessage(null);
    try {
      const res = await api.scannerExportTrainer({
        trainerId,
        gameTitle,
        processName: attachedProc.name,
        author,
        version,
        steamAppId: steamAppId.trim() ? Number(steamAppId) : undefined,
        description: description.trim() || undefined,
        entries: captured,
        saveToLibrary,
      });
      setExportResult(res);
      setMessage({
        kind: "success",
        text: saveToLibrary
          ? `Saved "${gameTitle}" to Library and generated .CT + .trainer.json.`
          : `Generated .CT + .trainer.json + repository index.json entry.`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: String(e) });
    }
  };

  const visiblePreview = preview.filter((hit) => !isHitCaptured(hit));
  const hasCombinableCaptured =
    new Set(captured.map((c) => c.value_type)).size < captured.length;

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <div className="row-wrap">
            <h1>Value Scanner</h1>
            {attachedProc ? (
              <span className="tag tag-live">
                {attachedProc.name} · PID {attachedProc.pid}
              </span>
            ) : (
              <span className="tag">No target</span>
            )}
          </div>
          <div className="muted">
            Scan live memory, test writes in-game, and export captured addresses as{" "}
            <code>.CT</code> or <code>.trainer.json</code>.
          </div>
        </div>
        <button
          type="button"
          className={attachedProc ? "btn btn-secondary" : "btn"}
          onClick={() => setPickerOpen(true)}
        >
          {attachedProc ? "Switch Process…" : "Pick Game Process…"}
        </button>
      </div>

      {message && <div className={`banner ${message.kind}`}>{message.text}</div>}

      <section className="panel" aria-label="Memory Scan Parameters">
        <div
          className="form-grid"
          style={{ gridTemplateColumns: "minmax(0, 1fr) 190px 165px" }}
        >
          <div className="field">
            <label htmlFor="scanner-target-val" className="field-label">
              Target Value
            </label>
            <input
              id="scanner-target-val"
              className="input mono-input"
              inputMode="decimal"
              placeholder="e.g. 100"
              value={scanValue}
              disabled={!attachedProc || (hasFirstScan && scanMode !== "exact")}
              onChange={(e) => setScanValue(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={`${baseId}-type`} className="field-label">
              Data Type
            </label>
            <select
              id={`${baseId}-type`}
              className="select"
              value={valueType}
              disabled={hasFirstScan}
              onChange={(e) => setValueType(e.target.value as ScanValueTypeName)}
            >
              <option value="i32">4 Bytes (i32)</option>
              <option value="f32">Float (f32)</option>
              <option value="f64">Double (f64)</option>
              <option value="i64">8 Bytes (i64)</option>
              <option value="i16">2 Bytes (i16)</option>
              <option value="u8">Byte (u8)</option>
              <option value="all">All (i32 + f32 + f64)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${baseId}-mode`} className="field-label">
              Next Filter
            </label>
            <select
              id={`${baseId}-mode`}
              className="select"
              value={scanMode}
              disabled={!hasFirstScan}
              onChange={(e) => setScanMode(e.target.value as typeof scanMode)}
            >
              <option value="exact">Exact Value</option>
              <option value="increased">Increased</option>
              <option value="decreased">Decreased</option>
              <option value="changed">Changed</option>
              <option value="unchanged">Unchanged</option>
            </select>
          </div>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className={hasFirstScan ? "btn btn-secondary" : "btn"}
            disabled={!attachedProc || busy}
            onClick={handleFirstScan}
          >
            {busy ? "Scanning…" : hasFirstScan ? "New Scan" : "First Scan"}
          </button>
          <button
            type="button"
            className={hasFirstScan ? "btn" : "btn btn-secondary"}
            disabled={!attachedProc || !hasFirstScan || busy}
            onClick={handleNextScan}
          >
            Next Scan
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!attachedProc || !hasFirstScan || busy}
            onClick={handleRefresh}
          >
            Refresh Values
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy || (!hasFirstScan && !scanValue && !progress)}
            onClick={handleReset}
          >
            Reset
          </button>
          {hasFirstScan && (
            <span className="muted tabular" style={{ marginLeft: "auto" }}>
              Matched: <strong className="mono">{totalHits.toLocaleString()}</strong>
              {preview.length > visiblePreview.length
                ? ` (${visiblePreview.length} uncaptured · ${preview.length - visiblePreview.length} captured)`
                : ` (showing ${visiblePreview.length})`}
            </span>
          )}
        </div>

        <div className="muted" style={{ fontSize: 12 }}>
          If Next Scan drops to 0 hits, click <strong>Reset</strong> and switch Data Type to{" "}
          <code>All (i32 + f32 + f64)</code> — Unity/Godot games often store HP and coins as floats.
        </div>

        {(busy || progress) && progress && (
          <div className="progress-wrap">
            <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
              <span className="muted tabular">
                {progress.phase === "first"
                  ? `${progress.regions_done.toLocaleString()} / ${progress.regions_total.toLocaleString()} regions (${formatMb(progress.current)} / ${formatMb(progress.total)} MB)`
                  : `Filtered ${progress.current.toLocaleString()} / ${progress.total.toLocaleString()} addresses`}
              </span>
              <span className="mono muted">
                <strong>{progress.percent.toFixed(0)}%</strong> ·{" "}
                {progress.hits_found.toLocaleString()} hits
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {visiblePreview.length > 0 && (
        <section className="list-surface" aria-label="Matched Memory Addresses">
          <div className="list-group-header">
            <span>Matched Addresses ({visiblePreview.length})</span>
            <div className="row-wrap" style={{ gap: 12 }}>
              <label htmlFor={`${baseId}-autocombine`} className="checkbox-row" style={{ fontSize: 12 }}>
                <input
                  id={`${baseId}-autocombine`}
                  type="checkbox"
                  checked={autoCombine}
                  onChange={(e) => setAutoCombine(e.target.checked)}
                />
                <span>Auto-link matching values</span>
              </label>
              {visiblePreview.length >= 2 && visiblePreview.length <= 25 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 28, padding: "4px 10px", fontSize: 12 }}
                  onClick={handleCaptureAllCombined}
                >
                  Capture All ({visiblePreview.length}) Linked
                </button>
              )}
            </div>
          </div>

          <div style={{ maxHeight: 250, overflowY: "auto" }}>
            {visiblePreview.map((hit) => {
              const key = `${hit.address}:${hit.value_type}`;
              const inputId = `${baseId}-hit-${key}`;
              return (
                <div className="list-row" key={key}>
                  <div className="list-row-main">
                    <div className="list-row-title">
                      <code>{hit.address}</code>
                      <span className="tag">{hit.value_type}</span>
                      {hit.static_ref && (
                        <span className="tag tag-live">Static · {hit.static_ref}</span>
                      )}
                    </div>
                    <div className="meta-line tabular">
                      <span>
                        Current: <strong className="mono">{hit.value}</strong>
                      </span>
                      {hit.previous !== undefined && (
                        <>
                          <span className="meta-sep">·</span>
                          <span className="mono">Prev: {hit.previous}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="list-row-actions">
                    <label htmlFor={inputId} className="visually-hidden">
                      Test value for {hit.address}
                    </label>
                    <input
                      id={inputId}
                      className="input mono-input"
                      style={{ width: 104 }}
                      inputMode="decimal"
                      placeholder={hit.value}
                      value={editValues[key] ?? ""}
                      onChange={(e) =>
                        setEditValues((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleTestWrite(hit)}
                    >
                      Test Write
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleCapture(hit)}
                    >
                      + Capture
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {captured.length > 0 && (
        <section className="panel" aria-label="Captured Entries and Trainer Export">
          <div className="panel-header">
            <h2>Captured Table ({captured.length}) &amp; Export Manifest</h2>
            {hasCombinableCaptured && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCombineCapturedByType}
              >
                Combine Same Type
              </button>
            )}
          </div>

          <div className="list-surface">
            {captured.map((item, idx) => {
              const rowId = `${baseId}-cap-${idx}`;
              return (
                <div className="list-row" key={`${item.address}:${item.value_type}`}>
                  <div className="row-wrap" style={{ flex: 1 }}>
                    <label htmlFor={`${rowId}-label`} className="visually-hidden">
                      Entry label
                    </label>
                    <input
                      id={`${rowId}-label`}
                      className="input"
                      style={{ width: 200 }}
                      value={item.label}
                      placeholder="Entry name (e.g. Coins)"
                      onChange={(e) =>
                        setCaptured((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                        )
                      }
                    />
                    <label htmlFor={`${rowId}-cat`} className="visually-hidden">
                      Entry category
                    </label>
                    <input
                      id={`${rowId}-cat`}
                      className="input"
                      style={{ width: 120 }}
                      value={item.category ?? ""}
                      placeholder="Category"
                      onChange={(e) =>
                        setCaptured((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, category: e.target.value } : c))
                        )
                      }
                    />
                    <code>{item.address}</code>
                    <span className="tag">{item.value_type}</span>
                    {item.extra_addresses && item.extra_addresses.length > 0 && (
                      <span
                        className="tag tag-live"
                        title={[item.address, ...item.extra_addresses].join(", ")}
                      >
                        {1 + item.extra_addresses.length} linked
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => setCaptured((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>

          <details className="manifest-disclosure">
            <summary className="manifest-summary">
              <span>
                Trainer Metadata (<code className="mono">{trainerId}</code> · v{version})
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                Edit ID, Steam AppID, or author
              </span>
            </summary>
            <div className="form-grid" style={{ marginTop: 12 }}>
              <div className="field">
                <label htmlFor={`${baseId}-tid`} className="field-label">
                  Trainer ID (slug)
                </label>
                <input
                  id={`${baseId}-tid`}
                  className="input mono-input"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={trainerId}
                  onChange={(e) => setTrainerId(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={`${baseId}-title`} className="field-label">
                  Game Title
                </label>
                <input
                  id={`${baseId}-title`}
                  className="input"
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={`${baseId}-author`} className="field-label">
                  Author
                </label>
                <input
                  id={`${baseId}-author`}
                  className="input"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={`${baseId}-ver`} className="field-label">
                  Version
                </label>
                <input
                  id={`${baseId}-ver`}
                  className="input mono-input"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="scanner-steam-appid" className="field-label">
                  Steam AppID (optional)
                </label>
                <input
                  id="scanner-steam-appid"
                  className="input mono-input"
                  inputMode="numeric"
                  placeholder="e.g. 2345670"
                  value={steamAppId}
                  onChange={(e) => setSteamAppId(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="scanner-summary" className="field-label">
                  Summary (optional)
                </label>
                <input
                  id="scanner-summary"
                  className="input"
                  placeholder="Coins, HP, XP values"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          </details>

          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => handleExport(true)}>
              Save to Library &amp; Export
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => handleExport(false)}>
              Generate .CT + Repo JSON Only
            </button>
          </div>
        </section>
      )}

      {exportResult && (
        <section className="panel" aria-label="Exported Files">
          <div className="panel-header">
            <h2>Export Ready</h2>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadText(`${exportResult.trainer_id}.CT`, exportResult.ct_xml)}
              >
                Download .CT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  downloadText(
                    `${exportResult.trainer_id}.trainer.json`,
                    exportResult.trainer_json
                  )
                }
              >
                Download .trainer.json
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onOpenTrainer(exportResult.trainer_id)}
              >
                Open Trainer →
              </button>
            </div>
          </div>

          <div className="muted">
            SHA-256: <code>{exportResult.sha256}</code>
          </div>

          <div className="field">
            <label htmlFor={`${baseId}-repo-snippet`} className="field-label">
              Repository <code>index.json</code> entry
            </label>
            <textarea
              id={`${baseId}-repo-snippet`}
              className="textarea"
              readOnly
              value={exportResult.repo_index_entry}
            />
          </div>

          <div className="field">
            <label htmlFor={`${baseId}-ct-out`} className="field-label">
              Cheat Engine <code>.CT</code> XML
            </label>
            <textarea
              id={`${baseId}-ct-out`}
              className="textarea"
              readOnly
              value={exportResult.ct_xml}
            />
          </div>
        </section>
      )}

      <ProcessPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handlePickProcess}
      />
    </>
  );
}
