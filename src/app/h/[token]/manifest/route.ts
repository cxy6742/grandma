import { NextResponse } from "next/server";

export function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  return context.params.then((params) => {
    if (!/^[a-f0-9]{64}$/.test(params.token)) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({
      name: "晚饭留言",
      short_name: "晚饭",
      description: "今天谁回家吃饭",
      start_url: `/h/${params.token}`,
      scope: "/",
      id: `/h/${params.token}`,
      display: "standalone",
      background_color: "#f3efe6",
      theme_color: "#f3efe6",
      lang: "zh-CN",
      icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    });
  });
}
