"use client";

import { useEffect, useState } from "react";

export function QuickTap({ token }: { token: string }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    fetch(`/api/tap?a=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { name?: string; error?: string };
        if (!response.ok) throw new Error(data.error || "这个提醒已经过了");
        if (!gone) setName(data.name || "");
      })
      .catch((reason: unknown) => {
        if (!gone) setError(reason instanceof Error ? reason.message : "这个提醒已经过了");
      });
    return () => {
      gone = true;
    };
  }, [token]);

  async function choose(coming: "home" | "out") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/tap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actionToken: token, coming }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "没记下");
      setDone(coming === "home" ? "记下了：回家吃饭" : "记下了：今天不回");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没记下");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <header className="mast">
        <div className="stamp" aria-hidden="true">家</div>
        <div>
          <h1>晚饭</h1>
          <p className="date-line">{name ? `${name}，今天回不回家？` : "今天回不回家吃饭"}</p>
        </div>
      </header>
      {error ? <p className="alert" role="alert">{error}</p> : null}
      {done ? <p className="summary">{done}</p> : null}
      {!done ? (
        <div className="quick-actions">
          <button className="choice on home" type="button" disabled={busy || !name} onClick={() => void choose("home")}>
            回家吃饭
          </button>
          <button className="choice on out" type="button" disabled={busy || !name} onClick={() => void choose("out")}>
            今天不回
          </button>
        </div>
      ) : (
        <p className="lede">奶奶那边已经能看见。</p>
      )}
    </main>
  );
}
