---
origem: "ADR-012 (proposto) · artemishub_backend#6"
---

# Implantação e pipelines de dados

!!! warning "Proposta em revisão"
    Esta página descreve o desenho do [ADR-012](../adr/012-implantacao-e-pipelines-de-dados.md), que ainda está **proposto**. Nada aqui está implantado ainda.

O sistema tem dois planos:

- **Plano de serviço:** responde à usuária e roda o tempo todo no Azure for Students.
- **Plano de dados:** atualiza as bases do RAG e da RAIS de vez em quando, com Airflow efêmero. Os resultados são publicados como artefatos versionados.

Os dois planos se encontram na imagem dos `agents`, que já sai do CI com o índice e as tabelas dentro.

```mermaid
flowchart LR
    subgraph Dados["Plano de dados · batch"]
        GA[GitHub Actions agendado<br/>ou compose local] --> AF{{Airflow efêmero}}
        AF --> D1[dag_rag<br/>10 etapas + avaliação]
        AF --> D2[dag_rais<br/>anual]
        D2 -- Asset --> D3[dag_salarial<br/>Oaxaca-Blinder?]
        AF --> D4[dag_oportunidades<br/>diária ou manual]
        D1 & D2 & D3 --> DVC[(DVC · DagsHub)]
        D4 --> CATALOGO[(Catálogo no PostgreSQL)]
        D1 & D3 -. métricas .-> MLF[[MLflow · DagsHub]]
    end
    DVC -- dvc pull no CI --> IMG[imagem dos agents<br/>índice e tabelas embutidos]
    subgraph Servico["Plano de serviço · Azure for Students"]
        U([Usuária]) --> FE[frontend · PWA<br/>React 19 · Vite]
        FE --> GW[gateway<br/>Caddy]
        GW -- /api --> BE[backend<br/>FastAPI]
        BE --> PG[(Postgres Flexible)]
        BE -- bytes do currículo --> LE[leitor<br/>sem rede · sem banco]
        BE --> AG[agents<br/>LangGraph + RAG]
        AG --> LLM[(LLM)]
        AG -. traces .-> LF[[Langfuse]]
    end
    IMG --> AG
```

## Plano de serviço

| Componente | Serviço no Azure | Papel |
|---|---|---|
| `frontend` | build estático no `gateway` | PWA: cadastro com consentimento, login, conversas e Minha conta. O cliente da API é gerado do `contratos/openapi.json`. |
| `gateway` | Container Apps | entrega o build do frontend e faz proxy de `/api` (tirando o prefixo; o backend atende em `/v1`), mantendo a mesma origem que o cookie `SameSite=Strict` exige |
| `backend` | Container Apps (ingress interno) | camadas hexagonais; cadastro, sessão em cookie, conta e conversas em `/v1` ([Arquitetura do backend](backend.md)) |
| `agents` | Container Apps (ingress interno) | multiagentes com o RAG embutido, somente leitura |
| `leitor` | Container Apps (ingress interno, scale-to-zero) | lê o currículo em PDF ou foto na CPU, com modelo aberto; **sem saída para a internet e sem banco** |
| Postgres | Flexible Server B1ms | dados pessoais ficam só aqui, inclusive o **texto** do currículo, conferido e mascarado |

O PWA usa `vite-plugin-pwa`. O service worker guarda só o shell e os assets, nunca respostas da API.

O currículo enviado (PDF ou foto) **nunca é gravado**: passa só pela memória do backend e do leitor, e só o texto que a usuária confere fica no Postgres. Por isso a arquitetura não tem Blob Storage. Detalhes no [desenho do currículo](https://github.com/ArtemisHubApp/artemishub_backend/blob/claude/pensive-franklin-ggl64a/docs/superpowers/specs/2026-11-26-curriculo-design.md).

### Oráculo após inatividade

Durante a validação ou demonstração, mantenha uma réplica mínima de `artemis-agents` conforme o [ADR-012](../adr/012-implantacao-e-pipelines-de-dados.md). Na [issue backend #64](https://github.com/ArtemisHubApp/artemishub_backend/issues/64), quatro partidas após escala a zero levaram de 184 a 202 s. Só a transferência da imagem já excedeu o limite de 60 s da chamada do backend.

**Custo recorrente.** Com mínimo 1, a réplica pode gerar cobrança mesmo sem perguntas. A estimativa do projeto para Container Apps nessa configuração é de US$ 10 a 25 por mês. O valor efetivo depende do tempo ativo, dos recursos e da franquia. Confira o consumo no Azure e as [regras de cobrança](https://learn.microsoft.com/azure/container-apps/billing).

O [perfil de validação](https://github.com/ArtemisHubApp/artemishub_orchestration/blob/staging/deploy/agents-validacao.json) orienta a configuração manual. O deploy troca a imagem e não aplica esse perfil. Em **Aplicativos de Contêiner**, selecione apenas `Artemis` → `artemis-agents`. Registre a revisão ativa, o tráfego, a escala e as sondas antes da edição. Preserve imagem, `INTENCAO_LLM`, referências a segredos, máximo, regras de escala e timeouts das chamadas. Configure o mínimo de 1 apenas na janela autorizada. Após aprovação, edite o contêiner dos agents em uma revisão separada. Mantenha Startup e adicione Readiness e Liveness por tipo, sem substituir o restante da definição.

| Sonda HTTP em `/health`, porta 8011 | Atraso inicial | Período | Timeout | Falhas consecutivas | Objetivo |
|---|---:|---:|---:|---:|---|
| Startup existente | 5 s | 3 s | 3 s | 30 | Aguardar a inicialização do processo após baixar a imagem |
| Readiness proposta | 1 s | 5 s | 3 s | 3 | Liberar tráfego quando a API responder e suspendê-lo após falhas |
| Liveness proposta | 10 s | 15 s | 5 s | 4 | Reiniciar apenas após indisponibilidade persistente da API |

A Startup começa a verificar o processo depois que a imagem foi baixada e o contêiner iniciou. As 30 tentativas a cada 3 s dão cerca de 90 s de tolerância, além do atraso inicial. Nos quatro episódios, o intervalo entre `ContainerStarted` e `Application startup complete` foi de 19 a 27 s. O provisionamento total de 184 a 202 s inclui a transferência da imagem e exige uma janela maior para acompanhar a revisão.

Na versão 0.2.2, `/health` devolve HTTP 200 com indicadores calculados na inicialização. As [sondas HTTP do Azure](https://learn.microsoft.com/azure/container-apps/health-probes) avaliam o código de resposta. Mantenha a rota independente de consultas externas para que uma falha transitória do LLM, do Langfuse ou do RAG não reinicie a réplica. Uma falha no processamento de perguntas pode passar despercebida por essa rota.

1. Confirme a nova revisão pronta, 100% do tráfego e uma réplica pronta. Se a alteração comprometer o serviço, restaure a configuração anterior dos campos alterados e verifique novamente.
2. Registre a réplica e os reinícios. Aguarde 30 minutos sem uso do Oráculo. Reinicie a contagem se houver perguntas nesse intervalo. Confira nos eventos do Azure se houve desativação, substituição da réplica ou uso de terceiros.
3. Em uma conversa nova e autenticada, envie “Qual é a faixa salarial de uma analista de sistemas em Pernambuco com ensino superior completo e 5 anos de experiência?”. Cronometre do envio até a resposta salarial visível, com fonte. Registre horário, fuso e duração. Exija menos de 15 s, sem nova tentativa. HTTP 201 também pode acompanhar uma mensagem de indisponibilidade.
4. Se a meta falhar, correlacione os horários em `ContainerAppSystemLogs_CL` e `ContainerAppConsoleLogs_CL` para gateway, backend e agents. Confira ativações, download, início do processo e timeouts sem registrar conteúdo da conversa. Mantenha os prazos atuais.
**Reversão.** Se as novas sondas causarem regressão, restaure somente as sondas registradas antes da mudança (na revisão 0000003, apenas Startup). Mantenha o mínimo de 1 durante a validação. Confira a prontidão, os reinícios e o tráfego da revisão resultante.

Ao fim da janela, com autorização, abra **Aplicativo → Escala**, volte o mínimo de 1 para o valor registrado antes da mitigação (0 na #64) e salve como nova revisão. Confira o máximo, a regra HTTP e o tráfego. Com mínimo 0, a aplicação pode voltar a baixar a imagem na primeira pergunta após inatividade.

### Preparo do Postgres

Antes do primeiro deploy do `backend` (e de qualquer um que traga uma migração nova de extensão), o servidor precisa deixar a extensão `unaccent` ser criada. A busca da Rede ignora acento e maiúscula por ela (migração `0009_unaccent`, em `CREATE EXTENSION IF NOT EXISTS unaccent`).

1. No Azure, inclua `UNACCENT` no parâmetro de servidor `azure.extensions`, pelo portal (Parâmetros do servidor) ou por `az postgres flexible-server parameter set --resource-group <grupo> --server-name <servidor> --name azure.extensions --value <valores atuais>,UNACCENT`. Mantenha os valores que já estavam na lista.
2. Confira com `SHOW azure.extensions;`.
3. Rode as migrações (`alembic upgrade head`) como parte do deploy.

Sem o passo 1, a migração 0009 falha e o backend não sobe. Se a hospedagem mudar (plano de saída do [ADR-012](../adr/012-implantacao-e-pipelines-de-dados.md): Neon ou Supabase), nada muda: os dois já trazem a extensão.

## Stack

| Parte | Tecnologias | Situação |
|---|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind 4, `vite-plugin-pwa` (Workbox); Vitest, Testing Library, axe, Playwright | em construção ([frontend#2](https://github.com/ArtemisHubApp/artemishub_frontend/issues/2)) |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 async, asyncpg, Alembic, Postgres 16; pytest e testcontainers | em uso |
| Agentes | Python 3.12, LangGraph, `langchain-openai` (Gemini Flash), Langfuse, pandas, pyarrow | em uso |
| RAG | Python 3.11 a 3.13, ChromaDB, sentence-transformers (MiniLM multilíngue), BM25 + RRF, PyMuPDF, BeautifulSoup, httpx | em uso |
| Leitor de currículo | PyMuPDF e Tesseract 5 em português na CPU ([ADR-014](../adr/014-modelo-de-leitura-de-curriculo.md)) | pronto, ainda não implantado |
| Dados e MLOps | DVC e DagsHub (em uso); Airflow 3, MLflow e o modelo salarial (planejados) | parcial |
| Infra e entrega | uv, Docker, docker compose, GitHub Actions (em uso); Caddy, Azure Container Apps, Postgres Flexible, GHCR ou ACR, Azure Budgets (planejados) | parcial |
| Docs e processo | MkDocs Material, GitHub Pages, ADRs, `AGENTS.md`, Superpowers (SDD), GitHub Projects | em uso |

## Plano de dados

| DAG | Quando roda | O que faz | Publica |
|---|---|---|---|
| `dag_rag` | mensal ou sob demanda | coleta, valida, faz o chunking, gera os embeddings e avalia o recall@k | índice do ChromaDB |
| `dag_rais` | anual (RAIS nova) | baixa, filtra STEM, agrega com pelo menos 30 vínculos por recorte | parquet e agregados |
| `dag_salarial` | quando a `dag_rais` publica | modelo salarial (por exemplo, decomposição de Oaxaca-Blinder por recorte) | tabelas agregadas |
| `dag_oportunidades` | diariamente às 06:00 em `America/Sao_Paulo` ou sob demanda, após ativação | catálogo de Vagas e Academia | PostgreSQL do backend |

Cada DAG só chama funções dos pacotes dos repositórios, que continuam testáveis sem Airflow. O RAG segue sua regra de [publicação atômica](../rag/pipeline.md). O catálogo de oportunidades publica por fonte para manter as demais atualizadas mesmo em caso de falha parcial, une observações apenas por identidade verificável (URL canônica ou ID do quadro ATS, preferindo o link oficial) e aplica expiração configurada em feeds limitados sem contar ausências parciais. A harness do backend usa fixtures, Postgres de teste e a mesma execução efêmera do Airflow.

## Rastreamento

| Ferramenta | Para quê |
|---|---|
| **Langfuse** | LLM em execução: traces, prompts e avaliação das respostas |
| **MLflow** (no DagsHub) | experimentos offline: modelo salarial e ajuste do RAG |
| **DVC + DagsHub** | versões dos dados e dos índices |

## Custo estimado

| Item | US$/mês |
|---|---|
| Container Apps (dentro da cota gratuita, inclusive o `leitor` com scale-to-zero; com 1 réplica mínima nos `agents`, de 10 a 25) | 0 a 25 |
| Postgres B1ms (gratuito por 12 meses na assinatura de estudante) | 0 |
| Registro de imagens (ACR Basic; GHCR é gratuito) | 0 a 5 |
| Airflow no GitHub Actions, DagsHub, MLflow | 0 |
| LLM (Gemini Flash, cerca de 1.000 perguntas) | 3 a 6 |
| **Total** | **cerca de 5 a 30** |

Valores estimados com preços de tabela, ainda sem conferência na calculadora do Azure. As alternativas avaliadas e os riscos estão no [ADR-012](../adr/012-implantacao-e-pipelines-de-dados.md).
