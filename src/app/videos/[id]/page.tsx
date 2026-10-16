import TemplatePage from "@/app/template/[slug]/page";

interface VideoIdPageProps {
  params: Promise<{ id: string }>;
}

export default async function VideoIdPage({ params }: VideoIdPageProps) {
  const { id } = await params;
  return <TemplatePage params={Promise.resolve({ slug: id })} />;
}
