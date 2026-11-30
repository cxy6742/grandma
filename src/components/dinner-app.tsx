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

type Mode = "loading" | "setup" | "locked" | "board" | "report";

const statusText: Record<string, string> = {
  home: "回家吃饭",
  out: "今天不回",
  unset: "还没说",
};

const hours = [15, 16, 17, 18, 19];

function hourLabel(hour: number) {
  return `下午${hour - 12}点`;
}

function keyBytes(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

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

export function DinnerApp({ entryToken }: { entryToken?: string }) {
  const [mode, setMode] = useState<Mode>("loading");
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState(["", "", "", ""]);
  const [slot, setSlot] = useState(1);
  const [coming, setComing] = useState<Coming>(null);
  const [wish, setWish] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [rename, setRename] = useState("");
  const [me, setMe] = useState(1);
  const [hour, setHour] = useState(16);
  const [publicKey, setPublicKey] = useState("");
  const [reminded, setReminded] = useState("");

  const loadBoard = useCallback(async () => {
    const next = await api<Board>("/api/board");
    setBoard(next);
    return next;
  }, []);

  useEffect(() => {
    const savedSlot = Number(localStorage.getItem("dinner-slot"));
    const savedHour = Number(localStorage.getItem("dinner-hour"));
    if (savedSlot >= 1 && savedSlot <= 4) setMe(savedSlot);
    if (savedHour >= 15 && savedHour <= 19) setHour(savedHour);
  }, []);

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        if (entryToken) await api("/api/enter", { token: entryToken });
        const session = await api<{ needsSetup: boolean; authed: boolean }>("/api/session");
        if (gone) return;
        if (session.needsSetup) {
          setMode("setup");
          return;
        }
        if (!session.authed) {
          setMode("locked");
          return;
        }
        await loadBoard();
        if (!gone) setMode("board");
      } catch (reason) {
        if (gone) return;
        setError(reason instanceof Error ? reason.message : "没连上，过一会儿再试试");
        setMode(entryToken ? "locked" : "locked");
      }
    })();
    return () => {
      gone = true;
    };
  }, [entryToken, loadBoard]);

  useEffect(() => {
    if (mode !== "board") return;
    api<{ publicKey: string }>("/api/reminders")
      .then((data) => setPublicKey(data.publicKey))
      .catch(() => undefined);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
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
      const created = await api<{ token: string }>("/api/setup", { names });
      window.location.assign(`/h/${created.token}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没设好");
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

  async function onRemind() {
    setError("");
    setReminded("");
    localStorage.setItem("dinner-slot", String(me));
    localStorage.setItem("dinner-hour", String(hour));
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) {
      setError("先把晚饭加到主屏幕，再用那个图标打开，才能收到提醒。");
      return;
    }
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      });
      const json = subscription.toJSON();
      await api("/api/reminders", { slot: me, hour, subscription: json });
      setReminded(`记下了。每天下午${hour - 12}点（北京时间）提醒这台手机。`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "";
      if (message.includes("denied") || Notification.permission === "denied") {
        setError("没有允许通知。可以在手机设置里打开。");
        return;
      }
      setError(message || "提醒没设上");
    }
  }

  async function onPreview() {
    setError("");
    try {
      const preview = await api<{ token: string }>("/api/preview-tap", { slot: me });
      window.location.assign(`/quick?a=${preview.token}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没打开");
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
        <form className="stack" onSubmit={onSetup}>
          <p className="lede">写下家里四个人的名字。设好以后把这个页面加到手机主屏幕，打开不用输密码。</p>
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
          <button className="primary" type="submit" disabled={busy || names.some((name) => name.trim() === "")}>
            {busy ? "正在记下…" : "设好了"}
          </button>
        </form>
      ) : null}

      {mode === "locked" ? (
        <p className="lede">请打开家里的晚饭页面。把它加到主屏幕之后，点图标就能进来，不用输密码。</p>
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
          </div>
          <section className="install">
            <p className="lede">把这个页面加到主屏幕。以后点图标就进来，不用输密码。同一页发给家里另外的人。</p>
            <p className="hint">安卓通知上可以直接点「回家吃饭」或「今天不回」。苹果手机点开通知，页面上有两个大按钮。</p>
            <label>
              这台手机是
              <select
                className="hour"
                value={me}
                onChange={(event) => setMe(Number(event.target.value))}
              >
                {board.members.map((member) => (
                  <option key={member.slot} value={member.slot}>{member.name}</option>
                ))}
              </select>
            </label>
            <label>
              每天提醒（北京时间）
              <select
                className="hour"
                value={hour}
                onChange={(event) => setHour(Number(event.target.value))}
              >
                {hours.map((value) => (
                  <option key={value} value={value}>{hourLabel(value)}</option>
                ))}
              </select>
            </label>
            <button className="primary" type="button" onClick={() => void onRemind()}>
              {hourLabel(hour)}提醒我
            </button>
            {reminded ? <p className="hint">{reminded}</p> : null}
            <button className="ghost" type="button" onClick={() => void onPreview()}>
              看看点开通知后的样子
            </button>
          </section>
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
