import { notFound } from "next/navigation";
import { FiscaisClient } from "@/components/fiscais/FiscaisClient";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { listarCatalogoContratacao, listarFiscais } from "@/lib/contratos/consultas";

export default async function FiscaisPage() {
  if (!contratosHabilitados) notFound();
  const [fiscais, catalogo] = await Promise.all([
    listarFiscais(true),
    listarCatalogoContratacao(),
  ]);
  return <FiscaisClient initialFiscais={fiscais} unidades={catalogo.unidades} />;
}
