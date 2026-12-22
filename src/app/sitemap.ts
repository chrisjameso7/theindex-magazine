import type { MetadataRoute } from "next";
import { siteURL } from "@/lib/brand";
import { KINDS } from "@/people/core";
import { hub } from "@/people/data";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteURL();
  const charts = await hub(100).catch(() => []);
  return [
    ...["/", "/grid", "/grid/archive", "/about", "/contact", "/privacy", "/terms"].map((path) => ({ url: new URL(path, origin).href })),
    ...KINDS.map((k) => ({ url: new URL(`/charts/${k.key}`, origin).href, changeFrequency: "daily" as const })),
    ...charts.flatMap((c) => c.rows.map((r) => ({ url: new URL(`/charts/${c.kind}/${r.slug}`, origin).href }))),
  ];
}
