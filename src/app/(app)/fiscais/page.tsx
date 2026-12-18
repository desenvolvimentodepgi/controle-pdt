import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FiscaisClient } from "@/components/fiscais/FiscaisClient";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { listarFiscais, listarUnidadesCatalogo } from "@/lib/contratos/consultas";
import FiscaisLoading from "./loading";

async function FiscaisLoader() {
  const [fiscais, unidades] = await Promise.all([
    listarFiscais(true),
    listarUnidadesCatalogo(),
  ]);
  return <FiscaisClient initialFiscais={fiscais} unidades={unidades} />;
}

export default function FiscaisPage() {
  if (!contratosHabilitados) notFound();
  return (
    <Suspense fallback={<FiscaisLoading />}>
      <FiscaisLoader />
    </Suspense>
  );
}
