import { useState } from "react";
import { Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { api } from "../api";

export const RELEASES_URL = "https://github.com/orcecso/freeplay/releases/latest";

export type AppUpdateStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "up-to-date"; currentVersion: string }
  | { state: "available"; currentVersion: string; update: Update }
  | { state: "downloading"; progress: number; downloaded: number; total: number }
  | { state: "installed"; version: string }
  | { state: "error"; message: string };

interface Props {
  status: AppUpdateStatus;
  onCheckAgain: () => void;
  onStatusChange: (next: AppUpdateStatus) => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function AppUpdaterModal({ status, onCheckAgain, onStatusChange, onClose }: Props) {
  const [relaunching, setRelaunching] = useState(false);

  const handleInstall = async (update: Update) => {
    let total = 0;
    let downloaded = 0;
    onStatusChange({ state: "downloading", progress: 0, downloaded: 0, total: 0 });
    try {
      await update.downloadAndInstall((event) => {
        switch (event.event) {
          case "Started":
            total = event.data.contentLength ?? 0;
            onStatusChange({ state: "downloading", progress: 0, downloaded: 0, total });
            break;
          case "Progress":
            downloaded += event.data.chunkLength;
            onStatusChange({
              state: "downloading",
              progress: total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0,
              downloaded,
              total,
            });
            break;
          case "Finished":
            onStatusChange({ state: "downloading", progress: 100, downloaded: total, total });
            break;
        }
      });
      onStatusChange({ state: "installed", version: update.version });
    } catch (err) {
      onStatusChange({
        state: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleRelaunch = async () => {
    setRelaunching(true);
    try {
      await relaunch();
    } catch (err) {
      setRelaunching(false);
      onStatusChange({
        state: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const isBusy = status.state === "checking" || status.state === "downloading" || relaunching;

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>FreePlay Updates</h2>

        {status.state === "checking" && (
          <p className="muted">Checking GitHub Releases for a newer version…</p>
        )}

        {status.state === "up-to-date" && (
          <p className="muted">
            You&apos;re up to date! Running FreePlay <strong>v{status.currentVersion}</strong>.
          </p>
        )}

        {status.state === "available" && (
          <div>
            <p style={{ marginTop: 0 }}>
              A new version of FreePlay is available:{" "}
              <strong>v{status.update.version}</strong>{" "}
              <span className="muted">(current: v{status.currentVersion})</span>
            </p>
            {status.update.body && (
              <div className="update-notes">{status.update.body}</div>
            )}
          </div>
        )}

        {status.state === "downloading" && (
          <div>
            <p className="muted" style={{ marginBottom: 8 }}>
              Downloading and installing update…{" "}
              {status.total > 0
                ? `${status.progress}% (${formatBytes(status.downloaded)} / ${formatBytes(status.total)})`
                : formatBytes(status.downloaded)}
            </p>
            <div className="progress-wrap">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${status.progress}%` }} />
              </div>
            </div>
          </div>
        )}

        {status.state === "installed" && (
          <p>
            FreePlay <strong>v{status.version}</strong> has been installed. Restart the app to
            finish updating.
          </p>
        )}

        {status.state === "error" && (
          <div>
            <p style={{ color: "var(--danger, #ff6b6b)", marginTop: 0 }}>
              Could not complete update check:
            </p>
            <p className="muted" style={{ wordBreak: "break-word" }}>
              {status.message}
            </p>
          </div>
        )}

        <div className="row" style={{ justifyContent: "flex-end", marginTop: 18, gap: 8 }}>
          {status.state === "error" && (
            <button
              className="btn btn-secondary"
              onClick={() => api.openExternalUrl(RELEASES_URL)}
            >
              Open GitHub Releases
            </button>
          )}

          {(status.state === "up-to-date" || status.state === "error" || status.state === "idle") && (
            <button className="btn btn-secondary" onClick={onCheckAgain}>
              Check Again
            </button>
          )}

          {status.state === "available" && (
            <button
              className="btn btn-primary"
              onClick={() => handleInstall(status.update)}
            >
              Download &amp; Install
            </button>
          )}

          {status.state === "installed" && (
            <button
              className="btn btn-primary"
              disabled={relaunching}
              onClick={handleRelaunch}
            >
              {relaunching ? "Restarting…" : "Restart Now"}
            </button>
          )}

          {!isBusy && (
            <button className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
