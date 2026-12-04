---
origem: "Arquitetura multiagente do Artemis (Challenge 2, semana 4) · ADR-002"
codigo: "github.com/ArtemisHubApp/artemishub_agents"
---

# Arquitetura multiagente

Os agentes ficam no `artemishub_agents`, orquestrados com **LangGraph** (ver [ADR-002](../adr/002-framework-multiagente.md)). Eles usam o `artemishub_rag` e a base da RAIS como ferramentas e enviam traces ao **Langfuse**.

A usuária fala com o Oráculo ou usa as telas. A API abre um trace no Langfuse e chama o grafo. O grafo filtra a entrada, lê a intenção (um classificador LLM, com regras de reserva), roteia em código para um ou mais agentes especialistas, passa tudo pela validação e só então responde.

!!! info "O que entra na demonstração de 20/11"
    **Orquestrador** (guardrail, leitura da intenção, rota e resposta final), **Pesquisa** (Research), **Análise** (Analysis) e **Validação** (Validation). O agente de Comunicação saiu do desenho em 19/11: o Orquestrador formata a resposta, sem mais uma chamada ao LLM ([ADR-011](../adr/011-orquestrador-formata-resposta.md)). Perfil, Oportunidades, Plano e Negociação entram nas próximas semanas.

## Diagrama da arquitetura

```mermaid
flowchart TB
    U([Usuária]) --> FE[artemishub_frontend<br/>React · Oráculo e telas]
    FE -- HTTPS · JWT --> BE[artemishub_backend<br/>FastAPI · abre o trace]

    subgraph GRAFO["artemishub_agents · LangGraph"]
        GR[guardrail<br/>entrada bloqueada?] --> CLA[classificar<br/>lê a pergunta<br/>LLM ou regras]
        CLA --> ORQ[Orquestrador<br/>destino por tabela<br/>rota em código]
        ORQ --> DIR[Pesquisa<br/>Research]
        ORQ --> DAD[Análise · dados<br/>Analysis]
        ORQ -- "perguntar · currículo · anexar_curriculo · negociação · fora de escopo" --> FMT
        DIR --> SIN[Análise · síntese<br/>única chamada ao LLM]
        DAD --> SIN
        SIN --> VAL[Validação<br/>Validation · regras]
        VAL -. reprovou: refaz 1x .-> SIN
        VAL -- aprovou --> FMT[Orquestrador<br/>formata a resposta<br/>sem LLM]
    end

    BE --> GR
    GR -- bloqueada --> FMT
    FMT -- resposta --> BE
    DAD --> RAIS[(RAIS STEM 2025<br/>medianas)]
    DIR --> RAG[(artemishub_rag<br/>Chroma + BM25)]
    SIN --> LLM[(LLM<br/>provedor configurável)]
    CLA -. "só com INTENCAO_LLM · classifica, não decide" .-> LLM
    SIN -. se o principal falhar .-> RES[(LLM reserva<br/>opcional)]
    GRAFO -. traces .-> LF[[Langfuse]]
```

O provedor de LLM é escolhido no `.env` (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`), entre as APIs compatíveis com a da OpenAI; até agora só o Gemini foi testado. O LLM reserva é opcional e vem desligado ([artemishub_agents#60](https://github.com/ArtemisHubApp/artemishub_agents/issues/60)). Com `LLM_RESERVA_API_KEY`, `LLM_RESERVA_BASE_URL` e `LLM_RESERVA_MODEL` (as três; sem alguma, não há reserva) e, se quiser, `LLM_RESERVA_TIMEOUT_S` (padrão 10, máximo 30), o redator e o analista de currículo seguem a cadeia principal → reserva → rascunho padrão (no currículo, a última etapa é a mensagem de "indisponível"). Qualquer erro do provedor principal (limite de uso, timeout, 5xx, conexão, chave inválida) aciona a reserva, e a resposta dela passa pela mesma Validação. O provedor da reserva precisa ter API de chat compatível com a da OpenAI e, para o analista, modo JSON. O classificador de intenção não tem reserva de LLM: a reserva dele são as regras.

!!! warning "Privacidade"
    Com a reserva ligada, o texto da pergunta e, no analista, o texto do currículo (já mascarado) também chegam ao provedor da reserva. Antes de ligar em produção, ele precisa constar no texto de consentimento e no ADR de LGPD.

!!! info "Orçamento de tempo"
    Por tentativa do redator, até 20 s no principal + 10 s na reserva = 30 s. Com os 8 s do classificador, o caminho "principal e reserva falham, rascunho padrão" leva cerca de 38 s. Mas se a Validação reprova um rascunho e o redator tenta de novo, o pior caso é 8 + 30 + 30 = 68 s, acima dos 60 s do backend (que desiste e mostra "indisponível"; antes da reserva o pior caso era 48 s). No analista, o pior caso é 20 + 10 = 30 s por pedido. O timeout vale por fase da conexão, não pelo pedido inteiro, então os números são nominais.

O nó `classificar` é novo ([ADR-015](../adr/015-leitura-de-intencao-por-llm.md), proposto) e a chave `INTENCAO_LLM` vem desligada por padrão: sem ela, a leitura é por regras, como na demonstração de 20/11, que roda pela linha de comando, sem frontend nem backend. Nas próximas semanas, o Orquestrador passa a despachar também para **Perfil**, **Oportunidades**, **Plano** e **Negociação** (subgrafo multi-turno), que usam o parser de CV, o catálogo de oportunidades e o Postgres (perfil e plano; onde guardar o estado da negociação entre turnos está em decisão, ver a seção abaixo). Pesquisa e Análise (dados) rodam em paralelo no mesmo passo do grafo.

## Responsabilidades dos agentes

| Agente | Requisitos | Tela | Ferramentas | Usa LLM para |
|---|---|---|---|---|
| **Orquestrador / Oráculo** · 20/11 | RNF-07, RNF-15, RNF-16, métrica de segurança | todas | regras de guardrail, `buscar_ocupacao` e a tabela de destinos | só **ler** a pergunta (nó `classificar`, com a chave `INTENCAO_LLM` ligada; falhando, entram as regras). Guardrail, conferência do cargo na CBO, rota e formatação da resposta final são código |
| Perfil | RF-02 a RF-05 | Dashboard | parser de CV, perfil | extrair competências com trecho de evidência |
| **Análise** (Analysis Agent) · 20/11 | RF-06 a RF-08 | Salário | `src.salarios.consultar` (medianas da RAIS 2025); modelo salarial depois | escrever o rascunho em linguagem simples com os números prontos; nunca calcular |
| **Pesquisa** (Research Agent) · 20/11 | RNF-12, RNF-13 | Oráculo | RAG atual (`Retriever`) | nada: devolve trechos com citação |
| Oportunidades | RF-10 a RF-13 | Network, Guild | catálogo e filtros | justificar a compatibilidade |
| Plano de carreira | RF-14 a RF-17 | Dashboard | perfil, catálogo, plano | propor ações a partir das lacunas |
| Negociação | RF-09 | Salário | faixa do agente de Análise | fazer o papel do recrutador e dar feedback |
| **Validação** (Validation Agent) · 20/11 | RNF-12 a RNF-15 | todas | regras: citação existe, todo parágrafo citado, todo valor veio da RAIS ou da evidência, aviso de diferença bruta | nada; reprova com o motivo exato e devolve 1x (o juiz por LLM entra depois) |

## Fluxo da demonstração: "Quanto ganha e quais são meus direitos?"

Pesquisa, Análise e Validação colaboram numa pergunta, e o Orquestrador entrega a resposta. Nesta versão o cargo, a UF e o salário vêm da própria pergunta; o agente Perfil entra depois.

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuária (Oráculo)
    participant O as Orquestrador
    participant D as Pesquisa (Research)
    participant A as Análise (Analysis)
    participant V as Validação
    U->>O: "Quanto ganha uma analista de sistemas no DF, qual a diferença para homens e quais são meus direitos?"
    O->>O: guardrail, leitura: salário + direitos, cargo conferido na CBO 2124, UF DF (classificar: LLM ou regras)
    par em paralelo
        O->>A: consultar(família CBO 2124, DF)
        A-->>O: mediana, P25–P75 e diferença bruta M/H (RAIS 2025)
    and
        O->>D: buscar("igualdade salarial mesma função")
        D-->>O: trechos com citação (Lei 14.611, cartilha)
    end
    O->>A: sintetizar(números + evidências) — 1 chamada ao LLM
    A-->>O: rascunho com [RAIS] e [FONTE N]
    O->>V: validar(rascunho, números, evidências)
    alt reprovado
        V-->>O: motivo exato (ex.: valor sem fonte), a Análise refaz 1x
    end
    O-->>U: texto aprovado + limites dos dados + fontes (template, sem LLM)
```

### Como os agentes colaboram

1. **Orquestrador** recusa pergunta vazia, longa demais, fora de escopo ou com tentativa de injeção. A leitura da intenção, da ocupação, da UF e do salário vem do nó `classificar` (um LLM que só devolve um JSON fechado, validado em código; sem ele ou se falhar, as regras). O Orquestrador confere o cargo na CBO e uma função Python escolhe os agentes.
2. **Pesquisa** e **Análise (dados)** rodam em paralelo. Cada uma escreve só no seu campo do estado: trechos com citação, e números com fonte.
3. **Análise (síntese)** escreve o rascunho com os números já formatados, em linguagem simples. É a única chamada ao LLM; sem LLM configurado, usa um rascunho padrão.
4. **Validação** confere se toda citação existe, se todo parágrafo tem fonte, se todo valor veio da RAIS ou da evidência e se o aviso de diferença bruta aparece. Se reprovar, a Análise refaz uma vez; na segunda falha, o sistema se abstém.
5. **Orquestrador** entrega o texto aprovado sem alteração, com os limites dos dados e as fontes citadas ([ADR-011](../adr/011-orquestrador-formata-resposta.md)).

## Leitura da intenção

O nó `classificar` transforma a pergunta numa `leitura`: os assuntos (`salario`, `direitos`, `curriculo`, `negociacao` ou `outro`), o cargo, a UF, o salário informado e se a pergunta refere o currículo. O LLM só **lê**; quem decide o destino é uma tabela em código ([ADR-015](../adr/015-leitura-de-intencao-por-llm.md)).

- **Contrato fechado:** o código confere campo a campo. Assunto desconhecido é descartado, UF inválida e salário fora da faixa viram nulos, e objeto com chave a mais é recusado inteiro. O cargo lido ainda passa pela CBO: o que não bate não vira ocupação.
- **Guardrail antes:** pergunta bloqueada vai direto à resposta e nunca chega ao LLM. O texto do currículo também nunca chega ao classificador.
- **Reserva por regras:** falha, tempo (8 s, sem nova tentativa), cota esgotada, JSON inválido ou fora do esquema devolvem a leitura das regras; o pedido não cai por causa do LLM.
- **Chave `INTENCAO_LLM`:** `desligada` (padrão), `sombra` (o LLM lê e o rastreio guarda a divergência, mas a resposta sai das regras; cada pedido espera o LLM até 8 s, então não use na demonstração) ou `ligada`.
- **Prompt só no Langfuse** (`artemis/intencao`): teste com o label `staging` e só mova `production` depois da avaliação no golden set.

| Condição (em ordem de precedência) | Destino |
|---|---|
| `curriculo` com currículo anexado | `curriculo`: a API roda a análise fora do grafo |
| `curriculo` sem currículo anexado | `anexar_curriculo`: texto fixo pedindo para anexar |
| `negociacao` | `negociacao`: texto fixo de "ainda não disponível aqui" |
| `salario` sem cargo reconhecido e sem `direitos` | `perguntar`: texto fixo de cargo e estado |
| `salario` ou `direitos` | `consulta`: Pesquisa e Análise |
| nenhum dos anteriores | `fora_de_escopo` |

**Lembrança.** Quando falta o cargo, a resposta fixa pergunta cargo e estado e a lembrança guarda o que falta (`pergunta_pendente`: `cargo` ou `cargo_uf`). A lembrança também pode guardar o `salario_informado`, para a Artemis não perguntar de novo (decisão de 03/12): fica no Postgres do backend e some com a conversa, não vai ao prompt do classificador nem aos logs, mas o estado dos nós gravado no Langfuse o leva, como já levava o salário digitado na pergunta. Os dois campos só são emitidos com `ARTEMIS_LEMBRANCA_ESTENDIDA` ligada, porque o backend atual recusa chaves desconhecidas ([artemishub_backend#39](https://github.com/ArtemisHubApp/artemishub_backend/issues/39)).

**Negociação.** O classificador já devolve o assunto `negociacao`, mas o código ainda não roteia para o subgrafo ([artemishub_agents#89](https://github.com/ArtemisHubApp/artemishub_agents/issues/89), hoje só no terminal e com `MemorySaver`). A posição proposta no ADR-015 é guardar o estado entre turnos no backend e manter os agents sem estado; a decisão final fica em [artemishub_docs#50](https://github.com/ArtemisHubApp/artemishub_docs/issues/50).

**Limitação conhecida.** A regex `compara_pagamento` roda no Orquestrador mesmo com o LLM ligado e pode transformar em consulta de direitos o que o LLM leu como `outro`; é um caminho determinístico e seguro (a lei, sem número sem ocupação reconhecida).

**Avaliação.** O golden set ([artemishub_agents#63](https://github.com/ArtemisHubApp/artemishub_agents/issues/63)) não estava mesclado quando isto foi escrito; até haver medição antes e depois, a chave fica desligada.

## Segurança: nenhum agente obedece texto externo

<div class="grid cards" markdown>

-   **Roteamento em código**

    A intenção é lida por um classificador LLM com saída fechada (ou, na falha, por regras) e quem escolhe o próximo nó é uma função Python. O LLM só lê a pergunta (JSON fechado, validado em código, com regras de reserva) e escreve o rascunho; ele nunca decide a rota nem escreve para a usuária. Nem todo campo é um conjunto fechado: o cargo só vira ocupação se estiver na CBO, mas salário e UF só passam por conferência de faixa e de conjunto, então uma injeção pode, no máximo, errar o salário ou a UF (que a lembrança herda depois), disparar a análise do currículo ou negar o serviço. O impacto fica na conversa dela, sem efeito colateral, e a Validação confere os números da resposta.

-   **Conteúdo como dado**

    CV, documentos do RAG e mensagens vão em campos delimitados e marcados como não confiáveis, como o prompt atual do RAG já faz.

-   **Agentes não conversam entre si**

    Cada agente escreve só no seu campo do estado. Nenhum agente recebe a saída livre de outro como instrução.

-   **Tools sem efeito colateral**

    No MVP as ferramentas só leem. Salvar oportunidade ou atualizar plano passa pela API com confirmação da usuária.

</div>

## Observabilidade com Langfuse

| Recurso | Uso no Artemis |
|---|---|
| Traces | 1 trace por pergunta, 1 span por nó, tool e chamada de LLM |
| Sessões | `session = thread_id`, `user = id pseudonimizado` |
| Prompts versionados | um prompt por agente, rótulo `production` |
| Scores | faithfulness (LLM juiz), citação válida (regra), feedback da usuária |
| Datasets | `evaluation/*.jsonl` + cenários de injeção, rodados no CI |
| Latência e custo | alerta se p95 > 10 s (meta do PDR 10.3) |
| Equidade | scores por recorte agregado (RNF-14) |
| Privacidade | `mask()` remove PII antes de enviar (RNF-16) |

**Implementado no protótipo (19/11):** um trace `responder-pergunta` por pergunta. A raiz é um `agent`, com a pergunta como entrada e a resposta como saída. Os nós do LangGraph entram pelo `CallbackHandler`, e as etapas têm o tipo certo:

| Observação | Tipo | O que mostra |
|---|---|---|
| `guardrail`, `classificar`, `orquestrador`, `pesquisa`, `analise_dados`, `analise_sintese`, `validacao`, `resposta` | chain | estado que entrou e saiu de cada nó |
| `verificar-entrada` | guardrail | se a pergunta foi bloqueada |
| `classificar-intencao` | evaluator e generation | só com `INTENCAO_LLM` em `sombra` ou `ligada`: modo, origem da leitura (`llm` ou `regras`) e, em `sombra`, a divergência com as regras; o evaluator guarda o salário só como booleano, mas a generation pode levar o número como o modelo o devolveu |
| `buscar-direitos` | retriever | tema, top_k e trechos com citação |
| `consultar-rais` | tool | família da CBO, UF e números da RAIS |
| `redigir-rascunho` | generation | prompt, resposta, modelo e tokens |
| `validar-rascunho` | evaluator | veredito e motivo exato da reprovação |

Com a chave `INTENCAO_LLM` em `sombra` ou `ligada`, o span `classificar-intencao` (evaluator, com a generation da chamada ao LLM dentro) registra o modo, a origem da leitura e, em `sombra`, a divergência com as regras; o evaluator guarda o salário só como booleano, mas a generation pode levar o número como o modelo o devolveu. O prompt `artemis/intencao` também vive só no Langfuse.

Também já entraram (19/11): sessão por conversa no chat do terminal, o prompt da Análise versionado só no Langfuse (`artemis/analise-resposta`), environment e release, scores por trace (`validacao_aprovada`, `tentativas`, `abstencao`, `bloqueada`, `fora_de_escopo`) e memória da conversa só com intenção, ocupação e UF ([artemishub_agents#41](https://github.com/ArtemisHubApp/artemishub_agents/pull/41), [#46](https://github.com/ArtemisHubApp/artemishub_agents/pull/46), [#47](https://github.com/ArtemisHubApp/artemishub_agents/pull/47), [#49](https://github.com/ArtemisHubApp/artemishub_agents/pull/49)). Datasets e o `mask()` de PII entram nas próximas semanas. A Pesquisa usa o pacote `artemis_rag` no mesmo processo dos agentes ([artemishub_agents#55](https://github.com/ArtemisHubApp/artemishub_agents/pull/55)).

**API para o backend (01/12):** `POST /v1/responder`, sem banco e com token de serviço, segue o contrato `responder.v1.schema.json` ([artemishub_agents#36](https://github.com/ArtemisHubApp/artemishub_agents/issues/36)). A lembrança da conversa entra e sai em cada pedido; o histórico (só as perguntas da usuária, até 3) vai ao classificador e o nome é aceito e ainda não usado. A lembrança estendida (`pergunta_pendente` e `salario_informado`) só sai com `ARTEMIS_LEMBRANCA_ESTENDIDA` ligada, até o [artemishub_backend#39](https://github.com/ArtemisHubApp/artemishub_backend/issues/39) aceitá-la. No Langfuse, a sessão é o id da conversa, `user_id` é um pseudônimo calculado pelo backend e a resposta leva o `trace_id`.

**Faixa salarial para a tela (04/12):** `GET /v1/mercado/ocupacoes` e `GET /v1/mercado/faixa`, com o mesmo token de serviço, seguem o contrato `mercado.v1.schema.json` ([artemishub_agents#103](https://github.com/ArtemisHubApp/artemishub_agents/issues/103)). Leem a mesma tabela da RAIS que o grafo usa, sem passar pelo grafo, pelo LLM nem pelo Langfuse, e recusam parâmetro fora do contrato (como um salário).

## Ordem de implementação

1. **Até 20/11:** ADR do framework (este repositório), remote do DVC configurado e tabela de medianas por família CBO × UF × sexo versionada no git.
2. **Feito em 19/11:** pacote do RAG renomeado para `artemis_rag`, importável pelo `artemishub_agents` ([artemishub_rag#27](https://github.com/ArtemisHubApp/artemishub_rag/pull/27)).
3. **Feito em 19/11:** grafo da demo (Orquestrador, Pesquisa, Análise e Validação) com testes por nó e de ponta a ponta, executor `uv run python -m src.agentes.demo` e Langfuse instrumentando o grafo ([artemishub_agents#27](https://github.com/ArtemisHubApp/artemishub_agents/issues/27)).
4. Datasets de avaliação e de injeção no CI; juiz por LLM na Validação.
5. [Modelo salarial](modelo-salarial.md) no lugar das medianas; agente Perfil; subgrafo de Negociação; Oportunidades e Plano.

## Análise de currículo

Quando a conversa usa o currículo e a pergunta é sobre ele ou sobre o perfil, o classificador devolve o assunto `curriculo` e o grafo termina com o destino `curriculo`, um marcador sem texto (a API passa ao grafo só o booleano `tem_curriculo`). Então a API segue um caminho **fora do grafo**: o LLM propõe competências e o código confere o trecho citado. O texto do currículo nunca entra no grafo, no classificador nem no Langfuse. Como a pergunta de currículo passa pelo grafo, o texto da pergunta cai num trace `responder-pergunta` no Langfuse, sem scores (igual às demais perguntas, decisão de 24/11), e o `trace_id` continua nulo; o texto do CURRÍCULO nunca chega ao grafo, ao classificador, ao log nem aos traces. Sem currículo anexado, a pergunta sobre ele cai em `anexar_curriculo`. Detalhes e limites na [página do backend](backend.md#como-o-curriculo-e-analisado).
