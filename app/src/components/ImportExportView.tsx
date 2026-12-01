import { useId, useState } from "react";
import { api, ProcessDto } from "../api";
import { ProcessPickerModal } from "./ProcessPickerModal";

interface Props {
  onImported: (trainerId: string) => void;
}

function formatProcessTitle(processName: string): string {
  return processName
    .replace(/\.exe$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function ImportExportView({ onImported }: Props) {
  const [id, setId] = useState("my-imported-game");
  const [gameTitle, setGameTitle] = useState("My Single-Player Game");
  const [processName, setProcessName] = useState("");
  const [author, setAuthor] = useState("community");
  const [pointerWidth, setPointerWidth] = useState<"32" | "64">("64");
  const [allowAutoAssembler, setAllowAutoAssembler] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [xml, setXml] = useState("");
  const [result, setResult] = useState<{
    kind: "success" | "error";
    text: string;
    details?: string[];
    trainerId?: string;
    importedCount?: number;
  } | null>(null);

  const baseId = useId();

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setXml(text);
    const stem = file.name.replace(/\.ct$/i, "").replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase();
    if (stem) setId(stem);
  };

  const handlePickProcess = (proc: ProcessDto) => {
    setProcessName(proc.name);
    const detectedTitle = proc.window_title?.trim() || formatProcessTitle(proc.name);
    if (detectedTitle) {
      setGameTitle(detectedTitle);
      const slug = toSlug(detectedTitle);
      if (slug) setId(`${slug}-id`);
    }
  };

  const handleImportCt = async () => {
    setResult(null);
    if (!processName.trim()) {
      setResult({ kind: "error", text: "Pick or enter a Target Process (.exe) before importing." });
      return;
    }
    try {
      const summary = await api.importCt({
        xml,
        id,
        gameTitle,
        processName: processName.trim(),
        author,
        pointerWidth,
        allowAutoAssembler,
      });
      const details = [...summary.warnings, ...summary.skipped.map((s) => `Skipped — ${s}`)];
      setResult({
        kind: summary.imported_entries > 0 ? "success" : "error",
        text:
          summary.imported_entries > 0
            ? `Imported ${summary.imported_entries} entry(s) into "${summary.record.title}" (${summary.skipped.length} skipped).`
            : `Imported 0 usable entries into "${summary.record.title}" — all ${summary.skipped.length} entries were skipped (see reasons below).`,
        details,
        trainerId: summary.record.trainer_id,
        importedCount: summary.imported_entries,
      });
      if (summary.imported_entries > 0 && details.length === 0) {
        onImported(summary.record.trainer_id);
      }
    } catch (e) {
      setResult({ kind: "error", text: String(e) });
    }
  };

  return (
    <>
      <div className="header-row">
        <div className="header-title-group">
          <h1>Import Cheat Engine (.CT)</h1>
          <div className="muted">
            Converts static addresses, pointer chains, AoB patches, and opt-in x64 Auto Assembler
            scripts into safe manifests. Lua blocks are stripped automatically.
          </div>
        </div>
      </div>

      {result && (
        <div className={`banner ${result.kind}`}>
          <div className="row-wrap" style={{ justifyContent: "space-between" }}>
            <div>{result.text}</div>
            {result.trainerId && (result.importedCount ?? 0) > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => onImported(result.trainerId!)}
              >
                Open Trainer →
              </button>
            )}
          </div>
          {result.details && result.details.length > 0 && (
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {result.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <section className="panel" aria-label="Import Cheat Engine Table">
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`${baseId}-id`} className="field-label">
              Trainer ID (slug)
            </label>
            <input
              id={`${baseId}-id`}
              className="input mono-input"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={id}
              onChange={(e) => setId(e.target.value)}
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
            <label htmlFor="ct-target-proc" className="field-label">
              Target Process (.exe)
            </label>
            <div className="row">
              <input
                id="ct-target-proc"
                className="input mono-input"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="e.g. EldenRing.exe or click Pick…"
                value={processName}
                onChange={(e) => setProcessName(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPickerOpen(true)}
              >
                Pick Process…
              </button>
            </div>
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
            <label htmlFor={`${baseId}-arch`} className="field-label">
              Target Architecture
            </label>
            <select
              id={`${baseId}-arch`}
              className="select"
              value={pointerWidth}
              onChange={(e) => setPointerWidth(e.target.value as "32" | "64")}
            >
              <option value="64">64-bit</option>
              <option value="32">32-bit</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${baseId}-file`} className="field-label">
              Load .CT File from Disk
            </label>
            <input
              id={`${baseId}-file`}
              className="input"
              type="file"
              accept=".ct,.CT,.xml"
              onChange={handleFileUpload}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="ct-xml-source" className="field-label">
            Cheat Engine <code>.CT</code> XML Source
          </label>
          <textarea
            id="ct-xml-source"
            className="textarea"
            placeholder="Paste Cheat Engine .CT XML content or choose a .CT file above…"
            value={xml}
            onChange={(e) => setXml(e.target.value)}
          />
        </div>

        <label htmlFor={`${baseId}-aa`} className="checkbox-row">
          <input
            id={`${baseId}-aa`}
            type="checkbox"
            checked={allowAutoAssembler}
            onChange={(e) => setAllowAutoAssembler(e.target.checked)}
          />
          <span>
            Allow x64 Auto Assembler code-cave scripts &amp; symbols (Lua scripts remain blocked)
          </span>
        </label>

        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={!xml.trim() || !processName.trim()}
            onClick={handleImportCt}
          >
            Import to Library
          </button>
        </div>
      </section>

      <ProcessPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handlePickProcess}
      />
    </>
  );
}
