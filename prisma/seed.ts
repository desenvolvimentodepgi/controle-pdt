import { hashPassword } from "../src/lib/auth";
import { formatCurrencyBRL, roundCurrency } from "../src/lib/format";
import { prisma } from "../src/lib/prisma";
import { importGeralNovaToDb, loadLocalEnv } from "../scripts/import-sheets";
import type { Role } from "../src/types/domain";

loadLocalEnv();

interface InitialUserSeed {
  email: string;
  password: string;
  name: string;
  role: Role;
}

const INITIAL_USERS: InitialUserSeed[] = [
  {
    email: "analista@pdt.gov.br",
    password: "Analista@123",
    name: "Lucas (Analista Administrativo)",
    role: "ANALISTA",
  },
  {
    email: "revisao@pdt.gov.br",
    password: "Revisao@123",
    name: "Mariana (Setor de Revisão e Contratos)",
    role: "REVISAO_CONTRATOS",
  },
  {
    email: "diretor@pdt.gov.br",
    password: "Diretor@123",
    name: "Carlos (Diretor)",
    role: "DIRETOR",
  },
];

async function seedUsers(): Promise<void> {
  for (const user of INITIAL_USERS) {
    const passwordHash = await hashPassword(user.password);
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        role: user.role,
        passwordHash,
        active: true,
      },
      create: {
        email: user.email,
        name: user.name,
        role: user.role,
        passwordHash,
        active: true,
      },
    });
  }
}

async function main(): Promise<void> {
  await seedUsers();
  await importGeralNovaToDb(prisma);

  const [usersCount, unidadesCount, linhasAtivasCount, linhasAgg, revisoesCount] =
    await Promise.all([
      prisma.user.count(),
      prisma.unidade.count({ where: { archivedAt: null } }),
      prisma.linhaPdt.count({ where: { ativa: true, archivedAt: null } }),
      prisma.linhaPdt.aggregate({
        where: { ativa: true, archivedAt: null },
        _sum: { valorAtual: true },
      }),
      prisma.revisaoPdt.count(),
    ]);

  const somaTotal = roundCurrency(linhasAgg._sum.valorAtual ?? 0);

  console.log("=== Seed Controle de PDT concluído ===");
  console.log(`Usuários: ${usersCount}`);
  console.log(`Unidades: ${unidadesCount}`);
  console.log(`Linhas PDT ativas: ${linhasAtivasCount}`);
  console.log(`Soma total valorAtual: ${somaTotal} (${formatCurrencyBRL(somaTotal)})`);
  console.log(`Revisões: ${revisoesCount}`);
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
