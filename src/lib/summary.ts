export type Coming = "home" | "out" | null;

const counts = ["", "一", "两", "三", "四"];

export function summary(comings: Coming[]): string {
  const home = comings.filter((coming) => coming === "home").length;
  const said = comings.filter((coming) => coming !== null).length;
  if (said === 0) return "今天还没人说";
  if (home === 0) return "今天都不回家吃饭";
  if (home === 4) return "四个人都回家吃饭";
  return `今天有${counts[home] ?? String(home)}人回家吃饭`;
}
