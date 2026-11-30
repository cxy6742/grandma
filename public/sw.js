self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = typeof data.title === "string" ? data.title : "今天回不回家吃饭";
  const body = typeof data.body === "string" ? data.body : "点一下就行";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: "dinner-today",
      renotify: true,
      data,
      actions: [
        { action: "home", title: "回家吃饭" },
        { action: "out", title: "今天不回" },
      ],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  event.notification.close();
  const action = event.action;
  if ((action === "home" || action === "out") && typeof data.actionToken === "string") {
    event.waitUntil(
      fetch("/api/tap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actionToken: data.actionToken, coming: action }),
      }),
    );
    return;
  }
  const token = typeof data.actionToken === "string" ? data.actionToken : "";
  const url = token ? `/quick?a=${token}` : "/";
  event.waitUntil(self.clients.openWindow(url));
});
