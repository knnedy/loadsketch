import { notFound } from "next/navigation";
import { designIds, isDesignId } from "@/features/design/designs";
import { DesignScreen } from "@/features/design/screens/design-screen";

export const generateStaticParams = () => designIds.map((id) => ({ id }));

export default async function Page({ params }: PageProps<"/design/[id]">) {
  const { id } = await params;
  if (!isDesignId(id)) notFound();
  return <DesignScreen id={id} />;
}
