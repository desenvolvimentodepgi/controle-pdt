import { notFound } from "next/navigation";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { ContratosHome } from "@/components/contratos/ContratosHome";

export default function ContratosPage() {
  if (!contratosHabilitados) notFound();
  return <ContratosHome />;
}
