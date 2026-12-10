import { notFound } from "next/navigation";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { ContratosDetalhe } from "@/components/contratos/ContratosDetalhe";

export default async function ProcessoContratacaoPage({ params }: { params: Promise<{ id: string }> }) {
  if (!contratosHabilitados) notFound();
  const { id } = await params;
  return <ContratosDetalhe id={id} modulo="contratos" />;
}
