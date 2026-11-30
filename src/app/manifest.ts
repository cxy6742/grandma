import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "晚饭留言",
    short_name: "晚饭",
    description: "今天谁回家吃饭",
    start_url: "/",
    display: "standalone",
    background_color: "#f3efe6",
    theme_color: "#f3efe6",
    lang: "zh-CN",
  };
}
