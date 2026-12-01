import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { check } from "@tauri-apps/plugin-updater";
import { api, SessionStatus } from "./api";
import { AppUpdaterModal, AppUpdateStatus } from "./components/AppUpdaterModal";
import { ModalDialog } from "./components/ModalDialog";
import { LibraryView } from "./components/LibraryView";
import { BrowseView } from "./components/BrowseView";
import { ReposView } from "./components/ReposView";
import { ImportExportView } from "./components/ImportExportView";
import { TrainerDetail } from "./components/TrainerDetail";
import { ScannerView } from "./components/ScannerView";
import { HelpView, BUY_ME_A_COFFEE_URL } from "./components/HelpView";
import { useGamepadNav } from "./useGamepadNav";

const TABS: Tab[] = ["library", "scanner", "browse", "repos", "import", "help"];
type Tab = "library" | "scanner" | "browse" | "repos" | "import" | "help";

function getDemoInitialState(): { tab: Tab; trainerId: string | null } {
  if (typeof window === "undefined") return { tab: "library", trainerId: null };
  const params = new URLSearchParams(window.location.search);
  if (params.get("demo") !== "1") return { tab: "library", trainerId: null };
  const t = params.get("tab");
  if (t === "trainer") return { tab: "library", trainerId: "warhammer-survivors" };
  if (t === "scanner" || t === "browse" || t === "repos" || t === "import" || t === "help") {
    return { tab: t, trainerId: null };
  }
  return { tab: "library", trainerId: null };
}

export default function App() {
  const init = getDemoInitialState();
  const [tab, setTab] = useState<Tab>(init.tab);
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(init.trainerId);
  const [session, setSession] = useState<SessionStatus>({ attached: false, alive: false });
  const [updateCount, setUpdateCount] = useState(0);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string>("");
  const [appUpdateStatus, setAppUpdateStatus] = useState<AppUpdateStatus>({ state: "idle" });
  const [updaterModalOpen, setUpdaterModalOpen] = useState(false);

  const gamepadConnected = useGamepadNav({
    onPrevTab: () => {
      if (document.querySelector("dialog[open]")) return;
      setSelectedTrainerId(null);
      setTab((cur) => TABS[(TABS.indexOf(cur) - 1 + TABS.length) % TABS.length]);
    },
    onNextTab: () => {
      if (document.querySelector("dialog[open]")) return;
      setSelectedTrainerId(null);
      setTab((cur) => TABS[(TABS.indexOf(cur) + 1) % TABS.length]);
    },
    onBack: () => {
      const openDialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (openDialog) {
        const cancelEv = new Event("cancel", { cancelable: true });
        if (openDialog.dispatchEvent(cancelEv)) {
          openDialog.close();
        }
        return;
      }
      if (selectedTrainerId) {
        setSelectedTrainerId(null);
      }
    },
  });

  const refreshStatus = async () => {
    try {
      const s = await api.sessionStatus();
      setSession(s);
    } catch {
      // Running outside Tauri shell (e.g. vite dev preview)
    }
  };

  const refreshUpdates = async () => {
    try {
      const updates = await api.checkUpdates();
      setUpdateCount(updates.length);
    } catch {
      // ignore outside Tauri
    }
  };

  const checkAppUpdate = async (openModal: boolean) => {
    if (openModal) {
      setUpdaterModalOpen(true);
    }
    setAppUpdateStatus({ state: "checking" });
    try {
      const currentVersion = appVersion || (await getVersion().catch(() => "0.3.2"));
      if (!appVersion) setAppVersion(currentVersion);
      const update = await check();
      if (update) {
        setAppUpdateStatus({ state: "available", currentVersion, update });
      } else {
        setAppUpdateStatus({ state: "up-to-date", currentVersion });
      }
    } catch (err) {
      if (openModal) {
        setAppUpdateStatus({
          state: "error",
          message: err instanceof Error ? err.message : String(err),
        });
      } else {
        setAppUpdateStatus({ state: "idle" });
      }
    }
  };

  useEffect(() => {
    refreshStatus();
    refreshUpdates();
    getVersion()
      .then((v) => setAppVersion(v))
      .catch(() => {});
    checkAppUpdate(false);
    const timer = setInterval(refreshStatus, 2500);
    let unlistenClose: (() => void) | undefined;
    listen("app-close-requested", () => {
      setConfirmCloseOpen(true);
    })
      .then((fn) => {
        unlistenClose = fn;
      })
      .catch(() => {
        // Ignore outside Tauri shell
      });
    return () => {
      clearInterval(timer);
      if (unlistenClose) unlistenClose();
    };
  }, []);

  const isLive = session.attached && session.alive;
  const isExited = session.attached && !session.alive;

  return (
    <div className="layout">
      <aside className="sidebar" aria-label="Application">
        <div className="brand-row">
          <div className="brand">
            <img src="/logo.svg" alt="FreePlay" className="brand-logo" />
            <span>FreePlay</span>
          </div>
          {appVersion && <span className="brand-version">v{appVersion}</span>}
        </div>

        <div
          className={`telemetry-deck ${isLive ? "is-live" : isExited ? "is-exited" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div className="telemetry-status-line">
            <span className="telemetry-label">
              <span
                className={`status-pip ${isLive ? "live" : isExited ? "exited" : ""}`}
                aria-hidden="true"
              />
              {isLive ? "Attached · Live" : isExited ? "Target Exited" : "Idle · No Target"}
            </span>
            {session.pid !== undefined && (
              <span className="tag">PID {session.pid}</span>
            )}
          </div>
          <div className="telemetry-proc" title={session.process_name ?? "No active process"}>
            {session.attached && session.process_name
              ? session.process_name
              : "Select a trainer or scan a game"}
          </div>
        </div>

        <div
          className={`compact-telemetry ${isLive ? "is-live" : ""}`}
          title={
            session.attached
              ? `${session.process_name} (PID ${session.pid})`
              : "Not attached to a process"
          }
        >
          <span
            className={`status-pip ${isLive ? "live" : isExited ? "exited" : ""}`}
            aria-hidden="true"
          />
          <span>
            {isLive && session.pid !== undefined ? `LIVE · ${session.pid}` : "IDLE"}
          </span>
        </div>

        <nav className="nav-list" aria-label="Primary">
          <button
            type="button"
            className={`nav-btn ${tab === "library" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "library" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("library");
            }}
          >
            <span>Library</span>
            {updateCount > 0 && (
              <span className="nav-count" title={`${updateCount} trainer update(s) available`}>
                {updateCount} upd
              </span>
            )}
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === "scanner" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "scanner" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("scanner");
            }}
          >
            <span>Value Scanner</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === "browse" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "browse" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("browse");
            }}
          >
            <span>Browse Catalog</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === "repos" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "repos" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("repos");
            }}
          >
            <span>Repositories</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === "import" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "import" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("import");
            }}
          >
            <span>Import .CT</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${tab === "help" && !selectedTrainerId ? "active" : ""}`}
            aria-current={tab === "help" && !selectedTrainerId ? "page" : undefined}
            onClick={() => {
              setSelectedTrainerId(null);
              setTab("help");
            }}
          >
            <span>Guide &amp; FAQ</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          {gamepadConnected && (
            <div className="gamepad-hint" aria-live="polite">
              <strong>Controller Ready</strong>
              <div>LB/RB Tabs · D-Pad Move · A Select · B Back</div>
            </div>
          )}

          <button
            type="button"
            className={`rail-util-btn ${appUpdateStatus.state === "available" ? "has-update" : ""}`}
            onClick={() => {
              if (appUpdateStatus.state === "available" || appUpdateStatus.state === "installed") {
                setUpdaterModalOpen(true);
              } else {
                checkAppUpdate(true);
              }
            }}
          >
            <span>
              {appUpdateStatus.state === "checking"
                ? "Checking updates…"
                : appUpdateStatus.state === "available"
                  ? `Update ready (v${appUpdateStatus.update.version})`
                  : appUpdateStatus.state === "installed"
                    ? "Restart to finish update"
                    : "Check for Updates"}
            </span>
            {appUpdateStatus.state === "available" && <span className="tag tag-accent">New</span>}
          </button>

          <button
            type="button"
            className="rail-util-btn"
            onClick={() => api.openExternalUrl(BUY_ME_A_COFFEE_URL)}
          >
            <span>Support FreePlay</span>
            <svg
              className="rail-support-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
              <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
              <line x1="6" y1="2" x2="6" y2="4" />
              <line x1="10" y1="2" x2="10" y2="4" />
              <line x1="14" y1="2" x2="14" y2="4" />
            </svg>
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="view-shell">
          {selectedTrainerId ? (
            <TrainerDetail
              trainerId={selectedTrainerId}
              session={session}
              onSessionChange={setSession}
              onBack={() => setSelectedTrainerId(null)}
            />
          ) : tab === "library" ? (
            <LibraryView
              session={session}
              onOpenTrainer={(id) => setSelectedTrainerId(id)}
              onUpdatesChanged={setUpdateCount}
              onGoBrowse={() => setTab("browse")}
              onGoImport={() => setTab("import")}
            />
          ) : tab === "scanner" ? (
            <ScannerView onOpenTrainer={(id) => setSelectedTrainerId(id)} />
          ) : tab === "browse" ? (
            <BrowseView
              onInstalled={() => refreshUpdates()}
              onGoRepos={() => setTab("repos")}
            />
          ) : tab === "repos" ? (
            <ReposView onChanged={() => refreshUpdates()} />
          ) : tab === "help" ? (
            <HelpView />
          ) : (
            <ImportExportView
              onImported={(id) => {
                setSelectedTrainerId(id);
              }}
            />
          )}
        </div>
      </main>

      <AppUpdaterModal
        open={updaterModalOpen}
        status={appUpdateStatus}
        onCheckAgain={() => checkAppUpdate(true)}
        onStatusChange={setAppUpdateStatus}
        onClose={() => setUpdaterModalOpen(false)}
      />

      <ModalDialog
        open={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        titleId="close-confirm-title"
        size="sm"
      >
        <div className="dialog-body">
          <h1 id="close-confirm-title" className="dialog-title">
            Exit FreePlay?
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {isLive
              ? `Detaching from ${session.process_name} (PID ${session.pid}) will unfreeze values and restore any active patches before closing.`
              : "Close FreePlay now?"}
          </p>
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-secondary"
              autoFocus
              onClick={() => setConfirmCloseOpen(false)}
            >
              Keep Open
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setConfirmCloseOpen(false);
                api.exitApp();
              }}
            >
              Detach &amp; Exit
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
