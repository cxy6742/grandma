"use client";

import { useCallback, useEffect, useState } from "react";

type Coming = "home" | "out" | null;

type Member = {
  slot: number;
  name: string;
  coming: Coming;
  wish: string;
  saidAt: string;
};

type Board = {
  day: string;
  label: string;
  summary: string;
  members: Member[];
};

type Mode = "loading" | "setup" | "login" | "board" | "report";

const statusText: Record<string, string> = {
  home: "回家吃饭",
  out: "今天不回",
  unset: "还没说",
};

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "没连上，过一会儿再试试");
  return data;
}

function Keypad({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "清空", "0", "删除"];
  return (
    <div className="pad">
      <div className="dots" aria-label={`已输入 ${value.length} 位`}>
        {[0, 1, 2, 3].map((index) => (
          <span key={index} className={index < value.length ? "dot on" : "dot"} />
        ))}
      </div>
      <div className="keys">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            className={key.length > 1 ? "key word" : "key"}
            onClick={() => {
              if (key === "清空") onChange("");
              else if (key === "删除") onChange(value.slice(0, -1));
              else if (value.length < 4) onChange(value + key);
            }}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DinnerApp() {
  const [mode, setMode] = useState<Mode>("loading");
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState(["", "", "", ""]);
  const [code, setCode] = useState("");
  const [slot, setSlot] = useState(1);
  const [coming, setComing] = useState<Coming>(null);
  const [wish, setWish] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [rename, setRename] = useState("");

  const loadBoard = useCallback(async () => {
    const next = await api<Board>("/api/board");
    setBoard(next);
    return next;
  }, []);

  useEffect(() => {
    let gone = false;
    api<{ needsSetup: boolean; authed: boolean }>("/api/session")
      .then(async (session) => {
        if (gone) return;
        if (session.needsSetup) {
          setMode("setup");
          return;
        }
        if (!session.authed) {
          setMode("login");
          return;
        }
        await loadBoard();
        if (!gone) setMode("board");
      })
      .catch((reason: unknown) => {
        if (gone) return;
        setError(reason instanceof Error ? reason.message : "没连上，过一会儿再试试");
        setMode("login");
      });
    return () => {
      gone = true;
    };
  }, [loadBoard]);

  useEffect(() => {
    if (mode !== "board") return;
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      loadBoard().catch(() => undefined);
    };
    const timer = window.setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [mode, loadBoard]);

  function openReport(member: Member) {
    setSlot(member.slot);
    setComing(member.coming);
    setWish(member.wish);
    setRename(member.name);
    setRenaming(false);
    setError("");
    setMode("report");
  }

  async function onSetup(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/setup", { code, names });
      await loadBoard();
      setMode("board");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没设好");
    } finally {
      setBusy(false);
    }
  }

  async function onLogin(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/login", { code });
      setCode("");
      await loadBoard();
      setMode("board");
    } catch (reason) {
      setCode("");
      setError(reason instanceof Error ? reason.message : "没进去");
    } finally {
      setBusy(false);
    }
  }

  async function onReport(event: React.FormEvent) {
    event.preventDefault();
    if (coming !== "home" && coming !== "out") {
      setError("先说今天回不回家");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/api/report", { slot, coming, wish });
      await loadBoard();
      setMode("board");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没记下");
    } finally {
      setBusy(false);
    }
  }

  async function onRename() {
    setBusy(true);
    setError("");
    try {
      await api("/api/report", { slot, name: rename });
      const next = await loadBoard();
      const member = next.members.find((item) => item.slot === slot);
      if (member) setRename(member.name);
      setRenaming(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "名字没改成");
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    setBusy(true);
    try {
      await api("/api/logout", {});
      setBoard(null);
      setCode("");
      setMode("login");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没退出");
    } finally {
      setBusy(false);
    }
  }

  const selected = board?.members.find((member) => member.slot === slot);

  return (
    <main className="shell">
      <header className="mast">
        <div className="stamp" aria-hidden="true">家</div>
        <div>
          <h1>晚饭留言</h1>
          <p className="date-line">{board?.label ? `${board.label} · 按北京时间` : "今天谁回家吃饭"}</p>
        </div>
      </header>

      {error ? <p className="alert" role="alert">{error}</p> : null}

      {mode === "loading" ? <p className="lede">正在看家里的留言…</p> : null}

      {mode === "setup" ? (
        <form className="setup-grid" onSubmit={onSetup}>
          <div className="stack">
            <p className="lede">先写下家里四个人的名字，再设一个四位口令。口令请记下来，忘记就不能进了。</p>
            <div className="names">
              {names.map((name, index) => (
                <label key={index}>
                  第 {index + 1} 位
                  <input
                    type="text"
                    maxLength={8}
                    value={name}
                    placeholder="怎么称呼"
                    autoComplete="off"
                    onChange={(event) => {
                      const next = names.slice();
                      next[index] = event.target.value;
                      setNames(next);
                    }}
                  />
                </label>
              ))}
            </div>
          </div>
          <div className="stack">
            <p className="hint">四位数字。这台手机会记住，下次打开不用再输。</p>
            <Keypad value={code} onChange={(next) => { setCode(next); setError(""); }} />
            <button className="primary" type="submit" disabled={busy || code.length !== 4 || names.some((name) => name.trim() === "")}>
              {busy ? "正在记下…" : "设好了"}
            </button>
          </div>
        </form>
      ) : null}

      {mode === "login" ? (
        <form className="stack" onSubmit={onLogin}>
          <p className="lede">输入家里的四位口令。</p>
          <Keypad value={code} onChange={(next) => { setCode(next); setError(""); }} />
          <button className="primary" type="submit" disabled={busy || code.length !== 4}>
            {busy ? "正在进…" : "进入"}
          </button>
        </form>
      ) : null}

      {mode === "board" && board ? (
        <>
          <p className="summary" aria-live="polite">{board.summary}</p>
          <section className="cards" aria-label="今天四个人">
            {board.members.map((member) => (
              <article key={member.slot} className={`card ${member.coming ?? "unset"}`}>
                <h2 className="who">{member.name}</h2>
                <span className="status">{statusText[member.coming ?? "unset"]}</span>
                {member.coming === "home" && member.wish ? <p className="wish">想吃{member.wish}</p> : null}
                {member.saidAt ? <p className="when">{member.saidAt}</p> : null}
              </article>
            ))}
          </section>
          <div className="actions tablet-narrow">
            {board.summary === "今天还没人说" ? <p className="hint">家里人点下面，告诉奶奶今天回不回家。</p> : null}
            <button className="primary" type="button" onClick={() => openReport(board.members[0])}>
              我来报一下
            </button>
            <button
              className="ghost"
              type="button"
              onClick={() => {
                setError("");
                loadBoard().catch((reason: unknown) => {
                  setError(reason instanceof Error ? reason.message : "没刷新上");
                });
              }}
            >
              刷新
            </button>
            <button className="text-button" type="button" onClick={onLogout} disabled={busy}>
              退出这台设备
            </button>
          </div>
        </>
      ) : null}

      {mode === "report" && board ? (
        <form onSubmit={onReport}>
          <button className="ghost back" type="button" onClick={() => { setError(""); setMode("board"); }}>
            返回
          </button>
          <p className="lede">你是哪一位？</p>
          <div className="people">
            {board.members.map((member) => (
              <button
                key={member.slot}
                type="button"
                className={member.slot === slot ? "choice person on" : "choice person"}
                aria-pressed={member.slot === slot}
                onClick={() => {
                  setSlot(member.slot);
                  setComing(member.coming);
                  setWish(member.wish);
                  setRename(member.name);
                  setRenaming(false);
                }}
              >
                {member.name}
                <small>{statusText[member.coming ?? "unset"]}</small>
              </button>
            ))}
          </div>
          <div className="stack" style={{ marginTop: 18 }}>
            <p className="lede">{selected?.name ?? ""}，今天回不回家吃饭？</p>
            <div className="choices">
              <button
                type="button"
                className={coming === "home" ? "choice on home" : "choice"}
                aria-pressed={coming === "home"}
                onClick={() => setComing("home")}
              >
                回家吃饭
              </button>
              <button
                type="button"
                className={coming === "out" ? "choice on out" : "choice"}
                aria-pressed={coming === "out"}
                onClick={() => setComing("out")}
              >
                今天不回
              </button>
            </div>
            {coming === "home" ? (
              <label>
                想吃什么，可以不写
                <input
                  type="text"
                  maxLength={40}
                  value={wish}
                  placeholder="比如红烧肉"
                  autoComplete="off"
                  onChange={(event) => setWish(event.target.value)}
                />
              </label>
            ) : null}
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "正在记下…" : "说好了"}
            </button>
            {renaming ? (
              <label>
                改个名字
                <input
                  type="text"
                  maxLength={8}
                  value={rename}
                  onChange={(event) => setRename(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void onRename();
                    }
                  }}
                />
                <button className="ghost" type="button" disabled={busy} onClick={() => void onRename()}>
                  用这个名字
                </button>
              </label>
            ) : (
              <button className="text-button" type="button" onClick={() => setRenaming(true)}>
                改个名字
              </button>
            )}
          </div>
        </form>
      ) : null}
    </main>
  );
}
