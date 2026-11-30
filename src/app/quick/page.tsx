import { QuickTap } from "@/components/quick-tap";

export default async function QuickPage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string }>;
}) {
  const { a } = await searchParams;
  return <QuickTap token={a ?? ""} />;
}
