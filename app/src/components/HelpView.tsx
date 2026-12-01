import { useState } from "react";
import { api } from "../api";

export const BUY_ME_A_COFFEE_URL = "https://buymeacoffee.com/orcecso";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Is FreePlay safe to use? Does it work on multiplayer games?",
    answer:
      "FreePlay is strictly built for offline, single-player games. It uses standard user-mode OS memory APIs only (Win32 on Windows, /proc & process_vm on Linux/SteamOS) and actively refuses to attach if known anti-cheat services or modules (such as Easy Anti-Cheat, BattlEye, or Vanguard) are detected. Never use trainers in online or multiplayer games.",
  },
  {
    question: "Does FreePlay work on Linux, Steam Deck, ROG Ally, and Legion Go?",
    answer:
      "Yes! Windows handhelds (ROG Ally, Legion Go, MSI Claw) run the Windows build directly. Linux desktops and Steam Deck (SteamOS / Bazzite) run the native Linux build and automatically detect both native Linux games and Windows games running through Proton—meaning existing Windows .CT tables and community repos work on Steam Deck too. Gamepad controls are built in (LB/RB switches tabs, D-Pad/Left Stick navigates, A selects, B goes back, Right Stick scrolls).",
  },
  {
    question: "Why did FreePlay say permission denied when attaching on Linux / Steam Deck?",
    answer:
      "Linux restricts cross-process memory access by default (kernel.yama.ptrace_scope = 1). On Steam Deck or Linux desktops, run the bundled install-steamdeck.sh script (which installs FreePlay to ~/.local/bin and grants CAP_SYS_PTRACE once) or run `sudo setcap cap_sys_ptrace=eip /path/to/freeplay-app`. You can also temporarily run `sudo sysctl -w kernel.yama.ptrace_scope=0` for the current session.",
  },
  {
    question: "Why did FreePlay refuse to attach to my game?",
    answer:
      "There are two common reasons: (1) an anti-cheat service or protected module was detected, which triggers FreePlay's safety guard, or (2) insufficient OS permissions (on Windows, the game is running as Administrator while FreePlay is not; on Linux/SteamOS, CAP_SYS_PTRACE or ptrace_scope=0 is required).",
  },
  {
    question: "How do I install trainers from a community repository?",
    answer:
      "Open Repositories and add a repository's index.json URL (both https:// and local file:/// URLs are supported). Then switch to Browse Catalog, search for your game, and click Install. Installed trainers appear in Library.",
  },
  {
    question: "Can I use my existing Cheat Engine (.CT) tables?",
    answer:
      "Yes! Open Import .CT to convert Cheat Engine XML (.CT) tables into FreePlay trainer manifests, or export your FreePlay trainers back to .CT format.",
  },
  {
    question: "How does the Value Scanner work?",
    answer:
      "Open Value Scanner, pick a running single-player game process, and run a First Scan for a value you see in-game (like health, gold, or ammo). Change the value in-game, then run Next Scan (Exact, Increased, Decreased, Changed, or Unchanged) until you narrow down the address. You can edit values directly or capture and export your findings as a reusable trainer.",
  },
  {
    question: "Why did Next Scan return 0 hits? Which Data Type should I use?",
    answer:
      "4 Bytes (i32) is the default because it is fast and matches most classic games. However, many modern indie games (Unity, Godot, GameMaker, etc.) store currency, health, or timers as Float (f32) or Double (f64) — sometimes with hidden decimals. If your current Data Type drops to 0 hits on Next Scan, click Reset, switch Data Type to All (i32 + f32 + f64), and scan again.",
  },
];

export function HelpView() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [copied, setCopied] = useState(false);

  const handleOpenCoffee = () => {
    api.openExternalUrl(BUY_ME_A_COFFEE_URL);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(BUY_ME_A_COFFEE_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  };

  return (
    <div className="help-view">
      <div className="header-row">
        <div className="header-title-group">
          <h1>Guide &amp; Safety FAQ</h1>
          <div className="muted">
            Workflow reference, Linux / Steam Deck permissions, and single-player safety rules.
          </div>
        </div>
      </div>

      {/* Core workflow first — user documentation leads before support ask */}
      <section className="panel" aria-label="Quick-Start Workflow">
        <h2>Workflow</h2>
        <div className="guide-grid">
          <div className="guide-step">
            <span className="step-num">1</span>
            <div>
              <strong>Library &amp; Attach</strong>
              <p className="muted">
                Open an installed trainer, attach to your running game, and arm patches or freeze
                values live.
              </p>
            </div>
          </div>

          <div className="guide-step">
            <span className="step-num">2</span>
            <div>
              <strong>Value Scanner</strong>
              <p className="muted">
                Scan process memory for health, currency, or stats, test writes in-game, and save a
                reusable trainer.
              </p>
            </div>
          </div>

          <div className="guide-step">
            <span className="step-num">3</span>
            <div>
              <strong>Community Catalog</strong>
              <p className="muted">
                Add GitHub <code>index.json</code> feeds in Repositories, then install SHA-256
                verified trainers.
              </p>
            </div>
          </div>

          <div className="guide-step">
            <span className="step-num">4</span>
            <div>
              <strong>Import / Export .CT</strong>
              <p className="muted">
                Import existing Cheat Engine <code>.CT</code> XML tables or export your discoveries
                to share.
              </p>
            </div>
          </div>
        </div>

        <div className="policy-box">
          <strong>Single-Player Safety Guard</strong>
          <ul>
            <li>
              Built strictly for <strong>offline, single-player games</strong>.
            </li>
            <li>
              <strong>User-mode APIs only:</strong> uses standard Win32 and Linux{" "}
              <code>/proc</code> memory APIs and refuses to attach when anti-cheat modules are
              present.
            </li>
            <li>
              <strong>Zero Lua execution:</strong> imported <code>.CT</code> tables strip{" "}
              <code>&lt;LuaScript&gt;</code> blocks automatically.
            </li>
          </ul>
        </div>
      </section>

      <section className="panel" aria-label="Frequently Asked Questions">
        <h2>Frequently Asked Questions</h2>
        <div className="faq-list">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question} className="faq-item">
                <button
                  type="button"
                  className="faq-question"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                >
                  <span>{item.question}</span>
                  <span className="faq-chevron" aria-hidden="true">
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && <div className="faq-answer">{item.answer}</div>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="support-strip" aria-label="Support FreePlay">
        <div>
          <strong>Support Open-Source Development</strong>
          <div className="muted">
            FreePlay has zero paywalls, ads, or subscriptions. Contributions help fund Linux &amp;
            handheld hardware testing.
          </div>
          <code style={{ fontSize: 12, color: "var(--text-dim)" }}>{BUY_ME_A_COFFEE_URL}</code>
        </div>
        <div className="row-wrap">
          <button type="button" className="btn btn-secondary" onClick={handleOpenCoffee}>
            Buy Me a Coffee
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleCopyLink}>
            {copied ? "Copied URL" : "Copy Link"}
          </button>
        </div>
      </section>
    </div>
  );
}
