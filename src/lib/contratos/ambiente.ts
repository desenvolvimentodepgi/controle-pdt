export const ambienteHomologacao =
  process.env.NEXT_PUBLIC_AMBIENTE?.trim().toUpperCase() === "HOMOLOGACAO";

export const contratosHabilitados =
  process.env.NEXT_PUBLIC_GESTAO_CONTRATOS?.trim().toLowerCase() !== "false";
