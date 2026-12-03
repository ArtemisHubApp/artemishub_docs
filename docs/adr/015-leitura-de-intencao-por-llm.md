---
origem: "Classificador de intenção no sistema multiagente (artemishub_agents#85 e #86) · decisão da dona do produto em 01/12/2026"
---

# ADR-015: a leitura da intenção é feita por um classificador LLM, e o código decide a rota

- **Status:** proposto (aguardando aprovação do time)
- **Data:** 03/12/2026
- **Issues:** [artemishub_docs#83](https://github.com/ArtemisHubApp/artemishub_docs/issues/83), [artemishub_agents#85](https://github.com/ArtemisHubApp/artemishub_agents/issues/85), [artemishub_agents#86](https://github.com/ArtemisHubApp/artemishub_agents/issues/86). Relacionadas: [artemishub_agents#89](https://github.com/ArtemisHubApp/artemishub_agents/issues/89) (negociação), [artemishub_docs#50](https://github.com/ArtemisHubApp/artemishub_docs/issues/50) (estado entre turnos), [artemishub_backend#39](https://github.com/ArtemisHubApp/artemishub_backend/issues/39) (lembrança estendida)

## Contexto

Até aqui o Orquestrador lê a intenção só por regras. Elas falham com gíria, abreviação e erro de digitação. Dois casos da issue:

- "sou dev e ganho 5000, eh justo?" vira a ocupação "dev eh", que não existe na CBO, e a resposta é uma abstenção genérica.
- Com o currículo ligado, "o que falta de competencias pra eu ganhar mais que ganho atualmente?" cai em salário, não analisa o currículo e termina em abstenção.

Em 01/12 a dona do produto decidiu que a leitura da intenção é feita por um LLM: o que a arquitetura contempla, ele entende e roteia, inclusive com erro ortográfico; o que ela não contempla é "outro" e segue para o fora de escopo.

Isso mexe numa das justificativas das decisões anteriores. O [ADR-002](002-framework-multiagente.md) escolheu o LangGraph em parte pelo "isolamento contra injeção: agentes só leem campos tipados; roteamento fora do LLM", e o PDR pede que nenhum agente execute instrução vinda do texto da usuária ou de documentos. O [ADR-011](011-orquestrador-formata-resposta.md) descreve o Orquestrador com "guardrail e intenção, em código". Este ADR trata isso de frente.

## Decisão

Um **LLM passa a ler a pergunta, mas só classifica**. Quem decide a rota continua sendo o código.

### O que muda e o que se mantém

| | Antes | Agora |
|---|---|---|
| Quem lê a pergunta | regras em código | um classificador LLM (com as regras de reserva) |
| Quem decide o destino | código, por tabela | código, por tabela (igual) |
| Saída do LLM | não havia | JSON fechado, validado por esquema; valor fora do esquema é descartado |
| Cargo | regras + CBO | o que o LLM leu ainda é conferido na CBO; o que não bate não vira ocupação |
| Guardrail | antes de tudo | antes de tudo; pergunta bloqueada nunca chega ao LLM |
| Falha do LLM | não se aplica | reserva por regras (falha, tempo, cota, JSON inválido); o pedido não cai |
| Prompt | prompt só da Análise | `artemis/intencao`, só no Langfuse; nenhum texto no código |
| Texto do currículo | fora do grafo | continua fora do grafo e nunca chega ao classificador |

O ADR **substitui parcialmente o ADR-011** na afirmação de que a leitura da intenção é só código. O restante do ADR-011 (o Orquestrador formata a resposta, sem agente de Comunicação) continua valendo, assim como o resto do ADR-002.

O risco de injeção que sobra é o de um texto da usuária influenciar a classificação. Nem todo campo do contrato é um conjunto fechado: `cargo` é texto livre (até 100 caracteres, sem dígito) e `salario_informado` é qualquer número entre o piso e 1.000.000. Uma injeção ou um erro do LLM pode, portanto, influenciar:

- (a) um salário errado, comparado com a RAIS, mostrado no rascunho e gravado na lembrança, o que envenena os turnos seguintes daquela conversa;
- (b) uma UF errada, que também é herdada depois;
- (c) o assunto `curriculo` com currículo anexado, que dispara a análise do currículo (chamada ao LLM e cota);
- (d) `outro` ou um assunto errado, que nega o serviço para a pergunta da própria usuária.

O cargo só vira ocupação se for achado na CBO; salário e UF só passam por conferência de faixa e de conjunto. O impacto fica dentro da conversa dela: não há outra usuária afetada, nenhuma ferramenta com efeito colateral, e nenhum texto livre do LLM chega à resposta. A Validação ainda confere os números da resposta contra os dados da RAIS.

### Onde mora o classificador

Um **nó do grafo LangGraph**, no padrão Routing: um nó com saída estruturada validada que só grava a decisão no estado, seguido de uma aresta condicional. O fluxo fica:

```text
guardrail → classificar → orquestrador → (pesquisa ∥ análise de dados) → síntese → validação → resposta
```

- **`guardrail`:** a verificação de entrada, agora num nó próprio. Pergunta bloqueada vai direto à resposta.
- **`classificar`:** chama o LLM, valida o JSON e grava só a `leitura` no estado.
- **`orquestrador`:** continua código. Confere o cargo na CBO, herda da lembrança, decide se falta cargo ou UF e escolhe o destino por uma tabela. A aresta condicional tem mapa explícito e ramo de reserva (`fora_de_escopo`) para qualquer valor inesperado.

### Contrato da leitura (JSON fechado)

| Campo | Regra |
|---|---|
| `assuntos` | lista de `salario`, `direitos`, `curriculo`, `negociacao`, `outro`; valor desconhecido é descartado; vazio vira `outro` |
| `cargo` | texto de até 100 caracteres, sem dígito; fora disso, nulo; só vira ocupação se achado na CBO |
| `uf` | sigla de UF válida; outro valor, nulo |
| `salario_informado` | número finito entre o piso e 1.000.000; fora disso, nulo |
| `refere_curriculo` | verdadeiro só se vier exatamente `true` |
| `falta` | aceito, mas ignorado: o código recalcula |

Objeto com chave fora dessas seis, ou que não seja objeto, é recusado inteiro e cai nas regras. O LLM recebe a pergunta atual como dado delimitado, até 3 perguntas anteriores da usuária (nunca as respostas da Artemis) e a lembrança (assuntos, ocupação, UF e a pergunta pendente), nunca o salário lembrado.

### Destinos (tabela em código, na ordem de precedência)

| Condição | Destino |
|---|---|
| `curriculo` com currículo anexado | `curriculo`: marcador; a API roda a análise fora do grafo |
| `curriculo` sem currículo anexado | `anexar_curriculo`: texto fixo pedindo para anexar |
| `negociacao` | `negociacao`: texto fixo de "ainda não disponível aqui" (ver abaixo) |
| `salario` sem cargo reconhecido e sem `direitos` | `perguntar`: texto fixo de cargo e estado |
| `salario` ou `direitos` | `consulta`: Pesquisa e Análise, como antes |
| nenhum dos anteriores | `fora_de_escopo` |

O currículo continua sendo analisado pela API, fora do grafo; o grafo só devolve o marcador `curriculo`. Quando faltam cargo e estado, a resposta é um texto fixo em código, sem LLM de redação, sem fonte e sem número da RAIS, e a lembrança guarda o que falta em `pergunta_pendente` (`cargo` ou `cargo_uf`) para entender a resposta seguinte.

### Reserva por regras e a chave `INTENCAO_LLM`

Qualquer falha do classificador devolve a leitura das regras, com limite de 8 s e sem nova tentativa. A chave `INTENCAO_LLM` controla o uso:

| Valor | O que faz |
|---|---|
| `desligada` (padrão) | só as regras |
| `sombra` | o LLM lê e o rastreio guarda a divergência com as regras, mas a resposta sai das regras |
| `ligada` | o LLM decide a leitura; falhando, as regras |

**Antes de ligar:** (1) medir no golden set, antes (regras) e depois (LLM), com o resultado no PR (RNF-11 e RNF-12); (2) rodar em `sombra` primeiro; (3) testar o prompt com o label `staging` e só mover `production` depois que a avaliação passar.

### Salário informado na lembrança (decisão da dona do produto, 03/12)

A lembrança pode guardar `salario_informado`, para a Artemis não perguntar de novo. Ele fica no `jsonb` da conversa no Postgres do backend e some com a conversa; a retenção segue a da conversa, e o ADR de LGPD sobre prazo de retenção segue em aberto. Regras:

- nunca vai ao prompt do classificador, aos logs nem aos `passos`;
- o estado dos nós do LangGraph registrado no Langfuse **leva** o valor, como já levava o salário digitado na pergunta (decisão de 24/11); o span `consultar-rais` registra só sim ou não, e o span `classificar-intencao` (evaluator) só um booleano, mas a generation dele pode levar o salário como número, do jeito que o modelo o devolveu;
- segue para a consulta à RAIS e ao redator quando a ocupação da pergunta bate com a da lembrança ou quando a resposta é ao que foi perguntado (pergunta pendente); um salário na pergunta nova o substitui;
- a lembrança continua sem sexo, raça ou origem.

### Negociação: o gancho

O classificador já devolve o assunto `negociacao`, e o código ainda **não roteia** para o subgrafo: uma entrada da tabela aponta para o texto fixo "ainda não disponível aqui" (provisório, à espera da aprovação da dona do produto). Quando o subgrafo existir (agents#89), troca-se essa entrada pelo nó dele.

O subgrafo da negociação roda hoje só no terminal e usa `MemorySaver`; em produção ele precisa de um lugar para guardar o estado entre turnos (docs#50). **Posição proposta:** o estado fica no backend e os agents continuam sem estado. O backend guarda o estado serializado da negociação e o envia a cada turno, como já faz com a lembrança. A decisão final fica no ADR de docs#50.

Alternativa listada: um schema próprio no mesmo Postgres, com usuário de banco separado, para o checkpointer do LangGraph. Dá a persistência pronta da biblioteca, mas os agents passariam a guardar estado da usuária, o que contraria a regra de que dados pessoais ficam só no Postgres do backend e exige gerir o ciclo de vida desse estado (inclusive apagar com a conversa).

## Alternativas

| | Abordagem | Resultado |
|---|---|---|
| A | Classificar na API, antes do grafo, e passar a leitura a ele | descartada: a documentação do LangGraph descreve o roteamento como nó mais aresta condicional, e a API ganharia lógica de roteamento |
| B | Classificador como nó e o currículo também como nó | descartada: refatora o fluxo do currículo e arrisca o texto dele no trace |
| C | LLM só quando as regras falham (o híbrido original da agents#86) | descartada: o que as regras entendem *errado* ("dev eh" como ocupação) nunca chega ao LLM |
| **D** | **Classificador como nó do grafo; o currículo continua executado pela API** | **escolhida** |

**Handoffs** (um agente passa a conversa a outro) foram rejeitados aqui: os agents são sem estado e a conversa é do backend. Só fariam sentido na simulação de negociação.

## Consequências

- Uma chamada a mais ao LLM por pergunta, na cota gratuita do Gemini, que é pequena. Falta de cota cai nas regras.
- Em `sombra`, cada pedido espera o LLM até 8 s antes de responder pelas regras; não usar `sombra` na demonstração.
- Mais código para testar: esquema, reserva, tabela de destinos e injeção, com LLM simulado.
- **A mudança de contrato não é compatível com o backend atual:** o modelo de resposta dele recusa chave extra na lembrança. Por isso os agents só emitem `pergunta_pendente` e `salario_informado` com `ARTEMIS_LEMBRANCA_ESTENDIDA` ligada (padrão: desligada), até o [backend#39](https://github.com/ArtemisHubApp/artemishub_backend/issues/39) aceitar, guardar e devolver os campos.
- O salário lembrado aparece nos traces do Langfuse (estado dos nós), como o digitado já aparecia.
- A regex `compara_pagamento` roda no Orquestrador mesmo com o LLM ligado e pode transformar em consulta de direitos o que o LLM leu como `outro`. É um caminho determinístico e seguro (a lei, sem número sem ocupação reconhecida).
- A avaliação do classificador ainda não tem resultado: o golden set ([agents#63](https://github.com/ArtemisHubApp/artemishub_agents/issues/63)) não estava mesclado na data deste texto. Até haver medição, a chave fica `desligada` e a demonstração usa as regras.

## Fontes

- [LangChain: Choosing the right multi-agent architecture](https://www.langchain.com/blog/choosing-the-right-multi-agent-architecture): classifica o nosso grafo como Router, sem estado entre chamadas; não diz onde o classificador deve ficar.
- [LangGraph: Workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents): o roteamento é um nó com saída estruturada mais arestas condicionais.
- [Arquitetura multiagente](../arquitetura/multiagentes.md)
- [`docs/multiagentes.md` no artemishub_agents](https://github.com/ArtemisHubApp/artemishub_agents/blob/staging/docs/multiagentes.md)
