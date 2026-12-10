import { notFound } from "next/navigation";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { LicitacoesHome } from "@/components/contratos/LicitacoesHome";

export default function LicitacoesPage() {
  if (!contratosHabilitados) notFound();
  return <LicitacoesHome />;
}
