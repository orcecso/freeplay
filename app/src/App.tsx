import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { check } from "@tauri-apps/plugin-updater";
import { api, SessionStatus } from "./api";
import { AppUpdaterModal, AppUpdateStatus } from "./components/AppUpdaterModal";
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
      if (document.querySelector(".modal-backdrop")) return;
      setSelectedTrainerId(null);
      setTab((cur) => TABS[(TABS.indexOf(cur) - 1 + TABS.length) % TABS.length]);
    },
    onNextTab: () => {
      if (document.querySelector(".modal-backdrop")) return;
      setSelectedTrainerId(null);
      setTab((cur) => TABS[(TABS.indexOf(cur) + 1) % TABS.length]);
    },
    onBack: () => {
      if (confirmCloseOpen) {
        setConfirmCloseOpen(false);
        return;
      }
      if (document.querySelector(".modal-backdrop")) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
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
      const currentVersion = appVersion || (await getVersion().catch(() => "0.3.0"));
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

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <img src="/logo.svg" alt="FreePlay logo" className="brand-logo" />
          <span>FreePlay</span>
        </div>

        <button
          className={`nav-btn ${tab === "library" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("library");
          }}
        >
          <span>Library</span>
          {updateCount > 0 && <span className="badge badge-warning">{updateCount}</span>}
        </button>

        <button
          className={`nav-btn ${tab === "scanner" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("scanner");
          }}
        >
          <span>Value Scanner</span>
        </button>

        <button
          className={`nav-btn ${tab === "browse" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("browse");
          }}
        >
          <span>Browse Repos</span>
        </button>

        <button
          className={`nav-btn ${tab === "repos" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("repos");
          }}
        >
          <span>Repositories</span>
        </button>

        <button
          className={`nav-btn ${tab === "import" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("import");
          }}
        >
          <span>Import / Export .CT</span>
        </button>

        <button
          className={`nav-btn ${tab === "help" && !selectedTrainerId ? "active" : ""}`}
          onClick={() => {
            setSelectedTrainerId(null);
            setTab("help");
          }}
        >
          <span>Guide &amp; FAQ</span>
        </button>

        <div className="sidebar-footer">
          <button
            className={`sidebar-update-btn ${appUpdateStatus.state === "available" ? "has-update" : ""}`}
            onClick={() => {
              if (appUpdateStatus.state === "available" || appUpdateStatus.state === "installed") {
                setUpdaterModalOpen(true);
              } else {
                checkAppUpdate(true);
              }
            }}
            title="Check for FreePlay app updates"
          >
            <span>
              {appUpdateStatus.state === "checking"
                ? "Checking for Updates…"
                : appUpdateStatus.state === "available"
                  ? `Update Available (v${appUpdateStatus.update.version})`
                  : appUpdateStatus.state === "installed"
                    ? "Restart to Apply Update"
                    : appVersion
                      ? `Check for Updates (v${appVersion})`
                      : "Check for Updates"}
            </span>
          </button>

          <button
            className="sidebar-coffee-btn"
            onClick={() => api.openExternalUrl(BUY_ME_A_COFFEE_URL)}
            title="Support FreePlay on Buy Me a Coffee"
          >
            <span className="coffee-icon" aria-hidden="true">☕</span>
            <span>Buy Me a Coffee</span>
          </button>

          <div className="session-pill">
            <strong>{session.attached ? "Attached" : "Not Attached"}</strong>
            {session.attached ? (
              <div>
                {session.process_name} (PID {session.pid}){" "}
                <span className={`badge ${session.alive ? "badge-success" : "badge-warning"}`}>
                  {session.alive ? "Live" : "Exited"}
                </span>
              </div>
            ) : (
              <div>Open a trainer from Library to attach.</div>
            )}
          </div>

          {gamepadConnected && (
            <div className="gamepad-hint" aria-live="polite">
              <strong>Controller Active</strong>
              <div>LB/RB Tabs · D-Pad Move · A Select · B Back</div>
            </div>
          )}
        </div>
      </aside>

      <main className="main">
        {selectedTrainerId ? (
          <TrainerDetail
            trainerId={selectedTrainerId}
            session={session}
            onSessionChange={setSession}
            onBack={() => setSelectedTrainerId(null)}
          />
        ) : tab === "library" ? (
          <LibraryView
            onOpenTrainer={(id) => setSelectedTrainerId(id)}
            onUpdatesChanged={setUpdateCount}
          />
        ) : tab === "scanner" ? (
          <ScannerView onOpenTrainer={(id) => setSelectedTrainerId(id)} />
        ) : tab === "browse" ? (
          <BrowseView onInstalled={() => refreshUpdates()} />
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
      </main>

      {updaterModalOpen && (
        <AppUpdaterModal
          status={appUpdateStatus}
          onCheckAgain={() => checkAppUpdate(true)}
          onStatusChange={setAppUpdateStatus}
          onClose={() => setUpdaterModalOpen(false)}
        />
      )}

      {confirmCloseOpen && (
        <div className="modal-backdrop" onClick={() => setConfirmCloseOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginTop: 0 }}>Close FreePlay?</h2>
            <p className="muted" style={{ marginBottom: 16 }}>
              {session.attached && session.alive
                ? `Closing FreePlay will detach from ${session.process_name} (PID ${session.pid}) and stop any active freezes or patches.`
                : "Are you sure you want to close FreePlay?"}
            </p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-secondary" onClick={() => setConfirmCloseOpen(false)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  setConfirmCloseOpen(false);
                  api.exitApp();
                }}
              >
                Close App
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
