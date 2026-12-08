import { Modal } from "@/components/modal";
import { TitleView } from "@/components/title-view";

export default async function TitleModal({ params }: { params: Promise<{ id: string }> }) {
  return <Modal><TitleView id={(await params).id} modal /></Modal>;
}
