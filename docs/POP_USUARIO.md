# POP — Procedimento Operacional Padrão: Uso do Sistema Controle de PDT

| Campo | Informação |
| :--- | :--- |
| **Sistema** | Controle de PDT — Gestão Corporativa de Planos de Trabalho e Revisões |
| **Objetivo** | Padronizar a operação diária do sistema para consulta de Planos de Trabalho, monitoramento gerencial, atualização contratual e condução completa de Revisões de PDT. |
| **Público-Alvo** | Analista Administrativo, Setor de Revisão e Contratos e Diretor. |

---

## 1. Perfis de Acesso e Responsabilidades

Cada usuário acessa o sistema com um dos três perfis abaixo. Os menus e botões exibidos adaptam-se automaticamente ao perfil logado:

| Perfil | Principais Responsabilidades no Sistema |
| :--- | :--- |
| **Analista Administrativo** | Acesso integral: gerencia usuários, gera backups/exportações CSV, cadastra/edita/inativa unidades e linhas do PDT, inicia revisões, registra envio à GCG, realiza **correções pós-travamento**, **devolve revisões ao setor** (antes da GCG) e conclui revisões. |
| **Setor de Revisão e Contratos** | Consulta painéis, dashboards e unidades; atualiza os **5 dados de contratação** das linhas do PDT (status, tipo, processo SEI da contratação, fornecedor e observação); registra fatos relevantes; preenche itens em revisões abertas (`Em Elaboração` ou `Devolvida ao Setor`), finaliza envio, registra retorno após GCG e conclui revisões. *Não visualiza revisões já travadas/concluídas na listagem geral e não cria novas revisões ou unidades.* |
| **Diretor** | Visão gerencial completa; cadastra/edita unidades e linhas do PDT; inicia revisões e edita cabeçalhos abertos; registra envio à GCG, retornos e conclusão. *Não acessa a área administrativa de Usuários/Backup, nem correção pós-travamento ou devolução ao setor.* |

---

## 2. Acesso ao Sistema (Login e Sessão)

1. Acesse a URL do sistema no navegador (o usuário não autenticado é direcionado automaticamente para `/login`).
2. Informe seu **E-mail corporativo** e sua **Senha** (use o ícone de olho para conferir a digitação, se necessário).
3. Clique em **Entrar no Sistema**.

![Tela de Login do Controle de PDT](images/01-login.png)

> **Sessão e Saída:** A sessão permanece ativa por 24 horas. Ao concluir o trabalho em computador compartilhado, clique em **Sair** no canto superior direito da barra azul escura.

---

## 3. Navegação Geral

- **Desktop:** Use o menu lateral esquerdo (**Módulos**) para alternar entre `Painel Inicial`, `Dashboard Gerencial`, `Plano de Trabalho`, `Cadastro de Unidades` *(Analista/Diretor)*, `Revisões` e `Usuários e Backup` *(exclusivo Analista)*.
- **Celular/Tablet:** Utilize o botão de menu no canto superior esquerdo ou a barra fixa inferior.
- **Atalho de rolagem:** Em páginas longas, o botão flutuante **Voltar ao topo** aparece no canto inferior direito.

---

## 4. Procedimento 1 — Painel Inicial (`/`)

Ao entrar, o sistema abre o **Painel Inicial**, que reúne a visão rápida da rede e das pendências:

1. **Cartões de Resumo (KPIs):** exibem *Unidades Ativas* (e linhas vigentes), *Valor Vigente Total* (detalhado em Regular Mensal, Regular Anual ×12 e Investimento), *Revisões em Aberto* e *Retornos e Conclusões*.
2. **Revisões Recentes:** mostra as últimas revisões registradas. Clique em qualquer revisão para abri-la, ou em **Ver todas** para ir ao módulo completo.
3. **Radar de Ação:** alterne entre as abas **Vigências** (contratos vencidos, até 90 dias, até 12 meses e acima de 12 meses — clique nos cards para filtrar a lista *Próximos Vencimentos*) e **Revisões** (contagem por etapa e comparativo Vigente × Proposto × Aprovado).
4. **Monitoramento SEI / GTIC / GCG:** exibe prazos de resposta no SEI, envios pendentes para GCG e tempo médio de elaboração.

![Painel Inicial do Controle de PDT](images/02-painel-inicial.png)

---

## 5. Procedimento 2 — Dashboard Gerencial (`/dashboard`)

Utilize o **Dashboard Gerencial** para análises orçamentárias anualizadas e auditoria contratual:

1. **Filtros Analíticos:** combine livremente *Tipo da Unidade*, *Contrato de Gestão*, *Custeio* (Regular ou Investimento), *Grupo / Subcategoria*, *Status Contratual* e *Serviço / Objeto*. Para remover filtros, clique no `×` do chip ou em **Limpar filtros**.
2. **KPIs Clicáveis:** os cartões *Não Contratado*, *Indenizatório* e *Não Informado* funcionam como atalhos de filtro direto.
3. **Gráficos Interativos:**
   - **Orçamento por Tipo de Unidade:** clique em uma barra para filtrar aquela tipologia.
   - **Governança Contratual:** alterne entre as abas **Status** e **Tipo de Contrato** e clique nas fatias/legendas para filtrar.
   - **Concentração de Gastos (Pareto):** alterne entre **Por Grupo**, **Por Objeto** e **Por Serviço** (nesta aba, há link direto para abrir as unidades daquele serviço no Plano de Trabalho).
4. **Matriz Executiva Financeira:** alterne entre **Por Contrato de Gestão** e **Por Unidade**, pesquise na caixa local, ordene clicando nos cabeçalhos das colunas e use **Mostrar todos / Mostrar Top 10**.

![Dashboard Gerencial](images/03-dashboard-gerencial.png)

---

## 6. Procedimento 3 — Consultar e Atualizar o Plano de Trabalho (`/unidades` e `/unidades/[id]`)

### 6.1 Listagem do Plano de Trabalho (`/unidades`)

1. Use a busca textual (nome da unidade, contrato ou fornecedor), o filtro de **Serviço / Objeto**, **Categoria**, **Status da Revisão** ou a chave **Todos / Regular / Investimento**.
2. Clique sobre uma linha (ou em **Expandir tudo**) para visualizar as linhas do PDT diretamente no painel expansível.
3. Quando um serviço específico estiver filtrado, marque **Mostrar somente itens do serviço filtrado** para isolar apenas as linhas correspondentes.
4. Clique em **Ver Detalhes** para abrir a ficha completa da unidade.

![Listagem do Plano de Trabalho](images/04-plano-trabalho.png)

### 6.2 Ficha Detalhada da Unidade (`/unidades/[id]`)

Na ficha da unidade, utilize os atalhos de âncora (`Serviços Atuais`, `Revisões`, `Fatos Relevantes`, `Histórico`, `Auditoria`) para navegar rapidamente:

- **Serviços / Linhas Atuais do PDT:**
  - **Qualquer perfil:** clique no ícone de observação da linha para registrar/editar uma **Observação** (`Salvar Observação`).
  - **Setor de Revisão e Contratos:** clique em **Atualizar Contratação** para editar os 5 campos operacionais da linha (`Status do Contrato`, `Tipo de Contrato`, `Processo SEI da Contratação`, `Fornecedor` e `Observação`).
  - **Analista Administrativo / Diretor:** pode clicar em **+ Nova Linha de Despesa** (informando o *Motivo de inclusão* obrigatório), **Editar** (todos os campos) ou **Arquivar** uma linha.
- **Fatos Relevantes:** clique em **+ Fatos Relevantes** / **Novo Fato Relevante** para registrar ocorrências qualitativas da unidade (qualquer usuário autenticado pode criar; edição e exclusão são permitidas ao autor do registro ou ao Analista).
- **Histórico e Auditoria:** consulte versões anteriores das linhas modificadas em revisões concluídas (`Histórico`) e o log completo de alterações (`Auditoria`).

![Detalhe da Unidade de Saúde](images/05-unidade-detalhe.png)

---

## 7. Procedimento 4 — Cadastro de Unidades (`/cadastro-unidades`)

*(Disponível apenas para **Analista Administrativo** e **Diretor**.)*

1. Acesse **Cadastro de Unidades** no menu lateral.
2. Para cadastrar uma nova unidade, clique em **Nova Unidade**, preencha *Nome*, *Tipo da Unidade* (7 categorias oficiais), *Contrato de Gestão*, *Aditivo Atual*, *Vigência do Contrato de Gestão* e status (`Sim — Ativa` ou `Não — Inativa`), e clique em **Cadastrar Unidade**.
3. Para alterar dados ou vigência de uma unidade existente, clique em **Editar** na linha desejada.
4. Para ativar ou inativar rapidamente, clique na badge **Sim** / **Não** na coluna de status e confirme no modal (**Inativar Unidade** / **Reativar Unidade**).

![Cadastro de Unidades](images/06-cadastro-unidades.png)

---

## 8. Procedimento 5 — Fluxo Completo de Revisão de PDT

Toda alteração formal de valores, inclusão de novos itens, redução de escopo, alteração de nomenclatura ou exclusão de linha decorrente de aditivo deve percorrer o fluxo de **Revisão de PDT**.

![Listagem de Revisões de PDT](images/07-revisoes.png)

### Etapa 1 — Abertura da Revisão (`/revisoes/nova`) *(Analista ou Diretor)*

1. Em **Revisões** (ou no Painel Inicial), clique em **+ Nova Revisão**.
2. Na seção **1. Identificação do Processo de Revisão**:
   - Selecione o **Contrato de Gestão**.
   - Preencha **Título de Referência** (ex.: `REVISÃO 11-2026`), **Processo SEI** e **Aditivo Alvo** (ex.: `13º Aditivo`).
   - Opcionalmente, informe **Data de Recebimento (SEI)**, **Prazo de Resposta (SEI)** e **Observação Geral**.
3. Na seção **2. Unidades Envolvidas e Base Inicial**:
   - Marque as unidades participantes (ou clique em **Selecionar todas**).
   - Mantenha marcada a opção **Já importar as linhas vigentes atuais das unidades selecionadas como base da revisão** (podendo filtrar `Todos`, `Regular` ou `Investimento`) para evitar digitação manual das linhas já existentes.
   - Consulte o painel de *Fatos Relevantes e Observações das Unidades Selecionadas* exibido abaixo para não perder restrições ou alertas pendentes.
4. Clique em **Criar Revisão**. A revisão é aberta na etapa **1 — Em Elaboração**.

![Formulário de Nova Revisão de PDT](images/08-nova-revisao.png)

### Etapa 2 — Montagem e Ajustes dos Itens (`Em Elaboração` ou `Devolvida ao Setor`)

1. Na tela da revisão (`/revisoes/[id]`), clique em **+ Adicionar Item** para incluir uma **Linha Atual** (ainda não importada) ou uma **Sugestão de Inclusão** (novo serviço), ou clique em **Editar** na linha já listada.
2. Selecione uma ou mais **Alterações Solicitadas** e observe os campos obrigatórios:
   - **Alterar nomenclatura:** exige preencher **Nova Nomenclatura** (mínimo 2 caracteres).
   - **Reajustar valor, Incluir, Reduzir escopo ou Excluir:** exige **Justificativa Técnica**.
   - **Reajustar valor, Incluir ou Reduzir escopo:** exige **Memória de Cálculo**.
   - **Sugestão de Inclusão:** exige **Quantidade** (> 0) e **Valor Unitário** (≥ 0).
3. Marque **Sinalizações**, quando aplicável (*Já possui contrato*, *Necessário avaliação de outra área*, *Linha executada fora do plano*).
4. Caso necessite ajustar Título, Processo SEI, Aditivo Alvo ou Prazo SEI, o **Analista** ou **Diretor** pode clicar em **Editar Cabeçalho**.

> **Atenção:** O **Valor Vigente** de linhas existentes é protegido pelo sistema e nunca pode ser adulterado manualmente na revisão.

### Etapa 3 — Finalizar Envio (Travamento da Solicitação)

1. Após conferir todos os itens (é obrigatório existir ao menos 1 item ativo), clique em **Finalizar Envio (Travar Solicitação)** (ou **Reenviar Correção (Travar Solicitação)**, se estava devolvida).
2. A revisão passa para a etapa **2 — Aguardando Resposta** e fica travada contra edições diretas.

### Etapa 4 — Envio à GCG, Correção Pós-Travamento e Devolução

- **Enviar para GCG *(Analista ou Diretor)*:** quando o processo for protocolado/encaminhado para a GCG, clique em **Enviar para GCG** e registre a data de envio.
- **Devolver para o setor *(exclusivo Analista, somente ANTES do envio à GCG)*:** se o Analista identificar pendência antes do envio à GCG, clica em **Devolver para o setor**, seleciona os itens com problema e informa o motivo de cada item. A revisão retorna para **Devolvida ao Setor** para correção e reenvio.
- **Corrigir *(exclusivo Analista, antes da Conclusão)*:** permite ao Analista realizar ajustes pontuais pós-travamento (cabeçalho ou item, incluindo custeio/descrição) mediante **motivo obrigatório**, registrado integralmente na Linha do Tempo de Auditoria.

### Etapa 5 — Retorno do Contrato Assinado e Comparação (`Em Comparação`)

1. Após o envio à GCG ser registrado, o botão **Retorno Contrato Assinado (Iniciar Comparação)** fica habilitado. Clique nele e informe a data de retorno para avançar para a etapa **3 — Em Comparação**.
2. Para cada item na tabela comparativa (*Solicitado × Aprovado*), defina o **Resultado do Retorno**:
   - **Aprovado Integralmente:** adota o valor proposto (ou `R$ 0,00` se a alteração for *Excluir*).
   - **Aprovado Parcialmente:** informe manualmente o **Valor Aprovado** e, se aplicável, a **Nota / Questionamento**.
   - **Negado:** mantém o valor vigente (se Linha Atual) ou `R$ 0,00` (se Sugestão de Inclusão); registre o motivo em **Nota / Questionamento**.

### Etapa 6 — Emissão de Relatórios em PDF

- **Gerar PDF:** gera o relatório completo da revisão em PDF. Se você filtrar a tabela por uma unidade específica, o botão passa a gerar **Gerar PDF (Unidade)** apenas com os itens daquela unidade.
- **PDF Parcial / Negado:** disponível nas etapas *Em Comparação* e *Concluída* sempre que houver ao menos 1 item aprovado parcialmente ou negado, gerando um extrato focado para justificativa ou tratativa.

### Etapa 7 — Conclusão e Aplicação Automática ao PDT (`Concluída`)

1. Garanta que **nenhum item** esteja com resultado *Aguardando*.
2. Clique em **Concluir e Aplicar ao PDT**.
3. No modal de confirmação:
   - Caso o aditivo tenha sido formalizado, marque **Atualizar o Aditivo Atual das unidades impactadas** e, se aplicável, preencha a **Nova Vigência do Contrato de Gestão** (há o atalho **+ 1 ano na vigência**).
4. Clique em **Confirmar Conclusão**. O sistema executará automaticamente:
   - Geração de **backup de segurança pré-conclusão** no banco.
   - Gravação do valor e descrição anteriores no **Histórico** (`HistoricoLinhaPdt`) de cada linha alterada/excluída.
   - Atualização dos valores/nomenclaturas, arquivamento de linhas excluídas e criação de novas linhas aprovadas no PDT vigente.
   - Atualização de aditivo/vigência das unidades (quando marcada) e registro final na **Auditoria**.

---

## 9. Procedimento 6 — Usuários, Backup e Exportação (`/usuarios`)

*(Área exclusiva do perfil **Analista Administrativo**.)*

### 9.1 Gestão de Usuários (Aba `Usuários`)

1. Clique em **Novo Usuário** para criar uma conta informando *Nome completo*, *E-mail corporativo*, *Perfil de acesso* e *Senha* (mínimo 6 caracteres).
2. Use **Editar** para atualizar nome, e-mail, perfil ou redefinir senha.
3. Use **Desativar / Ativar** para suspender ou restaurar o acesso de um colaborador sem perder o histórico de auditoria. *(O sistema impede que o Analista desative a própria conta ativa.)*

![Gestão de Usuários](images/09-usuarios.png)

### 9.2 Backup JSON e Exportação CSV (Aba `Backup e Exportação`)

1. **Exportar Plano Vigente (CSV):** clique para baixar o arquivo `plano-trabalho-pdt-vigente.csv` com todas as unidades e linhas ativas (formatado com separador `;` e UTF-8 BOM para abrir diretamente no Microsoft Excel).
2. **Gerar Backup Agora:** cria um snapshot completo em JSON no sistema (que também gera backups automáticos antes de concluir revisões, mantendo os **30 snapshots mais recentes**).
3. **Baixar `.json`:** clique ao lado de qualquer snapshot listado para fazer download local de segurança.

![Aba Backup e Exportação](images/10-backup-exportacao.png)

---

## 10. Boas Práticas e Dúvidas Frequentes

- **Não consigo editar uma revisão:** verifique a etapa atual no stepper. Se estiver em *Aguardando Resposta* ou *Em Comparação*, ela está travada — solicite ao **Analista Administrativo** uma correção pós-travamento (**Corrigir**) ou a devolução ao setor (**Devolver para o setor**, caso ainda não tenha sido enviada à GCG).
- **Botão "Concluir e Aplicar ao PDT" não finaliza:** confira se existe algum item ainda marcado como **Aguardando** na coluna de retorno. Todos os itens devem estar definidos como *Aprovado Integralmente*, *Aprovado Parcialmente* ou *Negado*.
- **Diferença entre Valor Mensal e Valor Anualizado:** itens de **Custeio Regular** têm valor mensal exibido na linha e são multiplicados por `12` nos totais anualizados; itens de **Investimento** têm valor único (`×1`).
- **Erro 403 — Acesso Restrito:** indica que a página ou botão pertence a outro perfil (ex.: *Usuários e Backup* é exclusivo do Analista Administrativo; *Cadastro de Unidades* e *Nova Revisão* são restritos a Analista e Diretor).
