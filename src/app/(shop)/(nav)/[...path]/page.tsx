/**
 * Pagini și articole migrate din WordPress (ex. /despre-noi/, /termeni-si-conditii/).
 * Ruta „catch-all” are cea mai mică prioritate — rutele magazinului au întâietate.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getContentByPath } from "@/lib/queries";
import { contentPath } from "@/lib/urls";

type Props = PageProps<"/[...path]">;

const toPath = (segments: string[]) => segments.map(decodeURIComponent).join("/");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path } = await params;
  const c = await getContentByPath(toPath(path));
  if (!c) return {};
  return {
    title: c.seo?.title ?? c.title,
    description: c.seo?.description ?? undefined,
    alternates: { canonical: contentPath(c.path) },
  };
}

export default function ContentPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-neutral-100" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { path } = await params;
  const c = await getContentByPath(toPath(path));
  if (!c) notFound();

  return (
    <article className="flex flex-col gap-10 pt-6">
      <h1 className="max-w-4xl text-[clamp(2.5rem,6vw,5rem)] leading-[0.95] font-semibold">
        {c.title}
      </h1>
      {/* HTML-ul vine din WordPress (conținut propriu, de încredere). */}
      <div
        className="wp-content prose prose-lg prose-headings:font-semibold prose-headings:tracking-tight prose-a:decoration-glow"
        dangerouslySetInnerHTML={{ __html: c.contentHtml ?? "" }}
      />
    </article>
  );
}
