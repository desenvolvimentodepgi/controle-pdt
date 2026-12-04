# Gestão de Contratos em homologação

A Gestão de Contratos usa oito tabelas novas e referencia as linhas existentes do PDT. O módulo fica disponível quando as duas variáveis abaixo estão presentes no build de homologação.

```dotenv
NEXT_PUBLIC_AMBIENTE="HOMOLOGACAO"
NEXT_PUBLIC_GESTAO_CONTRATOS="true"
```

## Ativar na hospedagem de homologação

1. Confira no provedor que o deploy da branch `staging` e suas duas conexões, `DATABASE_URL` e `DIRECT_URL`, apontam para o banco dedicado à homologação.
2. No checkout de `staging`, com as conexões de homologação carregadas, aplique o script aditivo uma vez. O script usa uma transação e requer apenas as tabelas que já existem no Controle de PDT.

   ```bash
   npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/gestao-contratos.sql
   ```

3. Configure as duas variáveis públicas nesse ambiente e gere um novo deploy. Entre como Analista, confirme que o menu **Gestão de Contratos** aparece e abra uma unidade existente para conferir as linhas do PDT.
4. Para desabilitar o módulo, remova `NEXT_PUBLIC_GESTAO_CONTRATOS` do ambiente de homologação e gere um novo deploy. Os registros ficam disponíveis no banco e no backup JSON da homologação.

## Usar a planilha

O botão **Baixar planilha-modelo** exporta o catálogo de linhas ativas, com os identificadores que permitem vincular contratos e ordens sem depender do nome da unidade. O arquivo também contém instruções de preenchimento. Analista e Diretor podem importar o arquivo e confirmar a prévia. Se houver erro, confira a aba e a linha indicadas, corrija o arquivo e gere outra prévia.

## Verificar com um banco local descartável

Com o schema aplicado a um PostgreSQL local e a variável `DATABASE_URL` apontando para ele, rode os testes de integração.

```bash
npx tsx --test tests/contratos.integration.test.ts
```
