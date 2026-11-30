import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DinnerApp } from "@/components/dinner-app";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) return {};
  return { manifest: `/h/${token}/manifest` };
}

export default async function HouseholdPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  return <DinnerApp entryToken={token} />;
}
