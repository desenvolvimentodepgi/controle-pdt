export const ambienteHomologacao = process.env.NEXT_PUBLIC_AMBIENTE?.trim().toUpperCase() === "HOMOLOGACAO";

export const contratosHabilitados = ambienteHomologacao && process.env.NEXT_PUBLIC_GESTAO_CONTRATOS === "true";
