import { useState } from "react";
import { Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { api } from "../api";
import { ModalDialog } from "./ModalDialog";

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
  open: boolean;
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

export function AppUpdaterModal({ open, status, onCheckAgain, onStatusChange, onClose }: Props) {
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
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="updater-dialog-title"
      canDismiss={!isBusy}
      size="md"
    >
      <div className="dialog-body">
        <h1 id="updater-dialog-title" className="dialog-title">
          FreePlay Updates
        </h1>

        {status.state === "checking" && (
          <p className="muted" style={{ margin: 0 }}>
            Checking GitHub Releases for a newer build…
          </p>
        )}

        {status.state === "up-to-date" && (
          <p className="muted" style={{ margin: 0 }}>
            FreePlay <code className="mono">v{status.currentVersion}</code> is the latest release.
          </p>
        )}

        {status.state === "available" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={{ margin: 0 }}>
              Release <code className="mono">v{status.update.version}</code> is ready{" "}
              <span className="muted">(installed: v{status.currentVersion})</span>.
            </p>
            {status.update.body && <div className="update-notes">{status.update.body}</div>}
          </div>
        )}

        {status.state === "downloading" && (
          <div className="progress-wrap">
            <p className="muted tabular" style={{ margin: 0 }}>
              Downloading update…{" "}
              {status.total > 0
                ? `${status.progress}% (${formatBytes(status.downloaded)} / ${formatBytes(status.total)})`
                : formatBytes(status.downloaded)}
            </p>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${status.progress}%` }} />
            </div>
          </div>
        )}

        {status.state === "installed" && (
          <p style={{ margin: 0 }}>
            FreePlay <code className="mono">v{status.version}</code> is installed. Restart now to
            launch the updated binary.
          </p>
        )}

        {status.state === "error" && (
          <div className="banner error">
            <strong>Update check failed:</strong> {status.message}
          </div>
        )}

        <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
          {status.state === "error" && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => api.openExternalUrl(RELEASES_URL)}
            >
              Open GitHub Releases
            </button>
          )}

          {(status.state === "up-to-date" ||
            status.state === "error" ||
            status.state === "idle") && (
            <button type="button" className="btn btn-secondary" onClick={onCheckAgain}>
              Check Again
            </button>
          )}

          {status.state === "available" && (
            <button
              type="button"
              className="btn"
              autoFocus
              onClick={() => handleInstall(status.update)}
            >
              Download &amp; Install
            </button>
          )}

          {status.state === "installed" && (
            <button
              type="button"
              className="btn"
              autoFocus
              disabled={relaunching}
              onClick={handleRelaunch}
            >
              {relaunching ? "Restarting…" : "Restart Now"}
            </button>
          )}

          {!isBusy && (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
