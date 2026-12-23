import type { Metadata } from "next";
import TemplatePage, {
  generateMetadata as generateTemplateMetadata,
} from "@/app/template/[slug]/page";

interface VideoIdPageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ draftId?: string }>;
}

export async function generateMetadata({
  params,
}: VideoIdPageProps): Promise<Metadata> {
  const { id } = await params;
  return generateTemplateMetadata({ params: Promise.resolve({ slug: id }) });
}

export default async function VideoIdPage({
  params,
  searchParams,
}: VideoIdPageProps) {
  const { id } = await params;
  return (
    <TemplatePage
      params={Promise.resolve({ slug: id })}
      searchParams={searchParams}
    />
  );
}
