const timeZone = "Asia/Shanghai";

export function dinnerDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function dinnerLabel(day: string): string {
  const date = new Date(`${day}T12:00:00+08:00`);
  const formatted = new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
  return formatted.replace("星期", " 星期");
}

export function saidLabel(value: string, now = new Date()): string {
  const then = new Date(value);
  const diff = now.getTime() - then.getTime();
  if (!Number.isFinite(diff) || diff < 0) return "";
  if (diff < 60_000) return "刚刚说的";
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} 分钟前说的`;
  const time = new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(then);
  return `${time} 说的`;
}
