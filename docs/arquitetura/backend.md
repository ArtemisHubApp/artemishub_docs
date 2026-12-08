---
origem: "Design do histórico de conversas e da memória curta (artemishub_backend#13) e README do artemishub_backend"
codigo: "github.com/ArtemisHubApp/artemishub_backend"
---

# Arquitetura do backend

!!! info "Estado em 01/12/2026"
    A API está pronta e testada, e os agentes já têm o endpoint `POST /v1/responder` ([artemishub_agents#36](https://github.com/ArtemisHubApp/artemishub_agents/issues/36)). Falta testar o backend e os agentes de ponta a ponta ([artemishub_backend#10](https://github.com/ArtemisHubApp/artemishub_backend/issues/10)) e fazer o deploy ([artemishub_backend#6](https://github.com/ArtemisHubApp/artemishub_backend/issues/6)). O envio de currículo, o currículo no chat e a análise dele pelos agentes já estão no código (v0.1.0), ainda sem implantação. A [interface web](frontend.md) está em construção. A stack está proposta no [ADR-001](../adr/001-stack.md).

O backend guarda as contas e o histórico de conversas da aba **Oráculo de Carreira**. Os agentes são um serviço separado e sem banco: recebem a pergunta e o contexto, e devolvem a resposta.

## Componentes

```mermaid
flowchart LR
    U([Usuária]) --> FE[Interface web<br/>Oráculo de Carreira]
    FE -- "HTTPS, mesmo endereço<br/>cookie de sessão" --> BE[artemishub_backend<br/>FastAPI]
    BE --> DB[(Postgres<br/>contas, conversas, mensagens,<br/>texto do currículo)]
    BE -- token de serviço --> AG[artemishub_agents<br/>POST /v1/responder]
    BE -- "bytes do currículo, token de serviço" --> LE[leitor<br/>sem internet, sem banco]
    AG --> RAG[artemishub_rag]
    AG --> RAIS[(RAIS)]
    AG --> LLM[(LLM<br/>provedor configurável)]
    AG -. traces e prompts .-> LF[[Langfuse]]
```

**Stack:** Python 3.12, FastAPI, SQLAlchemy 2 (async) com asyncpg, Alembic e Postgres 16. O código segue as camadas `domain`, `application` e `adapters`, com as dependências apontando para dentro.

## Como uma pergunta é respondida

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuária
    participant B as Backend
    participant P as Postgres
    participant A as Agentes
    U->>B: pergunta na conversa
    B->>P: confere a dona, trava a conversa e grava a pergunta
    alt outra pergunta em andamento
        B-->>U: 409 ocupada
    else livre
        B->>A: pergunta, até 3 trocas aprovadas e lembrança
        alt respondeu em até 60 s
            A-->>B: resposta, situação e nova lembrança
            B->>P: grava a resposta e libera a conversa
            B-->>U: 201 com pergunta e resposta
        else falhou ou demorou
            B->>P: grava o aviso e libera a conversa
            B-->>U: 201 "Não consegui responder agora"
        end
    end
```

O banco não fica preso enquanto os agentes respondem. Se a trava passar de 60 s e outra pergunta tomar o lugar, a resposta atrasada é descartada (409 `expirada`).

## Rotas

| Grupo | Rotas |
|---|---|
| Contas | `POST /v1/auth/cadastro`, `POST /v1/auth/login`, `POST /v1/auth/sair`, `GET`, `PATCH` e `DELETE /v1/conta`, `GET /v1/consentimento` |
| Conversas | `GET`, `POST` e `DELETE /v1/conversas` (lista paginada, criar, apagar todas), `GET` e `DELETE /v1/conversas/{id}` |
| Perguntas | `POST /v1/conversas/{id}/mensagens` |
| Currículo | `POST /v1/curriculo/leitura`, `PUT`, `GET` e `DELETE /v1/curriculo`, `PATCH /v1/conversas/{id}` |
| Perfil (onboarding) | `GET`, `PUT` e `DELETE /v1/perfil`; `GET`, `PUT` e `DELETE /v1/dados-de-impacto` |
| Plano do Início (RF-16) | `GET /v1/plano` e `PUT /v1/plano/{alvo}/{etapa}`: o estado de cada etapa do roadmap (`nao_iniciada`, `em_andamento`, `concluida`), por usuária, alvo e etapa; o `GET` traz só as etapas com linha (as outras valem `nao_iniciada`) |
| Salários & Mercado | `GET /v1/mercado/ocupacoes` e `GET /v1/mercado/faixa`: repassam a busca de ocupações e a faixa da RAIS aos agentes; nada é gravado e o salário da usuária não passa por aqui |
| Rede Artemis | `GET` e `POST /v1/rede/publicacoes` (feed com `tema`, `salvas`, `busca` sem acento nem maiúscula, pela extensão `unaccent`, e cursor; publicar em `multipart`), `DELETE /v1/rede/publicacoes/{id}`, `PUT` e `DELETE .../curtida` e `.../salva`, `GET` e `POST .../comentarios` (até 200 por publicação; o seguinte recebe 422 `limite_de_comentarios`), `DELETE /v1/rede/comentarios/{id}`, `GET /v1/rede/imagens/{id}` |
| Saúde | `GET /health` |

A referência completa fica no README e no [OpenAPI](https://github.com/ArtemisHubApp/artemishub_backend/blob/main/contratos/openapi.json) do repositório.

## Currículo

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuária
    participant B as Backend
    participant L as Leitor
    participant P as Postgres
    U->>B: envia PDF, JPEG ou PNG (até 10 MB)
    B->>B: confere o tipo pelo conteúdo
    B->>L: bytes do arquivo
    L-->>B: texto e trechos com dados pessoais
    B-->>U: texto para conferir (nada gravado)
    U->>B: texto conferido e o que retirar
    B->>B: retira e-mail, telefone, CPF e CEP
    B->>P: grava só o texto mascarado
```

- **O arquivo nunca é gravado**, nem em arquivo temporário. O PDF pode ter até 5 páginas; o modelo de leitura está no [ADR-014](../adr/014-modelo-de-leitura-de-curriculo.md).
- **Mesmo chat:** não há um tipo de conversa para currículo. Conversa criada quando já há currículo salvo nasce usando-o; as anteriores, não. A usuária liga e desliga em cada conversa, e apagar o currículo desliga todas.
- Nas conversas ligadas, o texto mascarado vai aos agentes em toda pergunta. Eles só o usam quando a pergunta é sobre o currículo ou o perfil; nas outras, não vai a lugar nenhum.

### Como o currículo é analisado

- A Artemis aponta competências, cada uma com o **trecho do currículo** que a mostra, além de pontos fortes, lacunas e sugestões.
- O LLM propõe e o código confere: competência sem trecho literal no currículo é descartada, assim como sugestão com link ou valor. O restante é apresentado como interpretação.
- O texto vai ao provedor de LLM, mas **não vai para o Langfuse**: lá ficam só contagens.
- **Limites:** o trecho existir não prova que ele sustenta a competência, as respostas variam entre execuções e ainda não há avaliação com gabarito ([artemishub_agents#62](https://github.com/ArtemisHubApp/artemishub_agents/issues/62)), avaliação de viés conclusiva nem a bateria de testes de injeção ([artemishub_agents#21](https://github.com/ArtemisHubApp/artemishub_agents/issues/21)).
- Guardar e confirmar competências na tela ainda não existe ([artemishub_agents#10](https://github.com/ArtemisHubApp/artemishub_agents/issues/10)).
- O leitor ocupado ou fora do ar responde 503; arquivo ilegível ou de outro tipo, 415; grande demais, 413.

## Perfil e dados de impacto

O onboarding ([artemishub_frontend#23](https://github.com/ArtemisHubApp/artemishub_frontend/issues/23)) grava o **perfil** da usuária em `perfis`: códigos fechados, validados no domínio e por `CHECK` no banco ([ADR-016](../adr/016-perfil-e-dados-de-impacto.md)).

- `GET /v1/perfil` nunca dá 404: sem perfil, volta tudo vazio e `onboarding: null` (o frontend abre o fluxo).
- O estado do onboarding só avança (nulo → `dispensado` → `concluido`). Apagar o perfil em Minha conta limpa as respostas e mantém `concluido`.
- O perfil ainda não vai para os agents; isso é a segunda entrega da [artemishub_backend#40](https://github.com/ArtemisHubApp/artemishub_backend/issues/40).

Os **dados de impacto** (faixa de idade, cor ou raça, gênero) são opcionais e ficam em outra tabela, com consentimento próprio e versionado. Não vão aos agents, a logs nem ao Langfuse; servem só para estatísticas agregadas, com pelo menos 5 pessoas por grupo. Se o texto do consentimento mudar, o envio com a versão antiga recebe 409 e a tela pede a autorização de novo. Detalhes no [desenho do backend](https://github.com/ArtemisHubApp/artemishub_backend/blob/staging/docs/superpowers/specs/2026-12-03-perfil-e-dados-de-impacto-design.md).

## Plano do Início

O roadmap do Início ([artemishub_backend#46](https://github.com/ArtemisHubApp/artemishub_backend/issues/46), parte da [#4](https://github.com/ArtemisHubApp/artemishub_backend/issues/4)) guarda o estado de cada etapa em `etapas_do_alvo`, com chave `(usuaria_id, alvo, etapa)`.

- As etapas são fixas por alvo: `valor` = `faixa`, `argumentos`, `treino`; `oportunidade` = `curriculo`, `bolsas`, `candidatura`; `proximo_passo` = `destino`, `caminhos`, `primeiro_passo`. Alvo, etapa e estado são validados no domínio e por `CHECK` no banco (a etapa tem de ser do alvo; senão, 422).
- O `PUT` é um upsert: duas abas gravando a mesma etapa não geram erro. Trocar de alvo não apaga o progresso do anterior.
- Apagar o perfil **não** apaga as etapas (o alvo pode voltar); apagar a conta apaga tudo, em cascata.
- Só guarda códigos fechados e a data: nenhum dado pessoal novo, e nada disso vai aos agents.

## Rede Artemis

A Rede ([artemishub_backend#47](https://github.com/ArtemisHubApp/artemishub_backend/issues/47)) guarda tudo no Postgres do backend. Nada da Rede vai aos agents, ao Langfuse nem aos logs.

- **Publicação:** texto de 1 a 1000 caracteres, tema (`carreira`, `trocas`, `mentoria`) e uma imagem opcional com descrição de até 300 caracteres. Comentário: até 500 caracteres. Caracteres de controle são recusados.
- **Imagem:** até 5 MB, PNG, JPEG ou WebP conferidos pelos primeiros bytes, até 25 milhões de pixels (conferidos antes de decodificar). A rotação do EXIF é aplicada, o lado maior fica em até 2000 px, e só a versão recodificada em WebP é guardada, sem metadados.
- **Quem é quem:** a autora aparece só com o apelido (o nome da conta) e a área (a primeira do perfil); nunca o e-mail, o cargo ou o estado. Excluir algo de outra pessoa responde 404, igual a não existir.
- **Feed:** 20 por página, mais recentes primeiro, com o mesmo cursor das conversas. A busca procura no texto sem diferenciar maiúsculas nem acentos, pela extensão `unaccent` do Postgres (migração 0009). No Azure Database for PostgreSQL, inclua `UNACCENT` no parâmetro de servidor `azure.extensions` antes de aplicá-la; sem isso a migração falha. Curtir e salvar duas vezes conta uma.

Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-04-rede-artemis-design.md).

## Dados

| Tabela | Guarda |
|---|---|
| `usuarias` | nome (primeiro nome ou apelido), e-mail, hash da senha (argon2) e data do consentimento |
| `conversas` | dona, título, lembrança (intenção, ocupação e UF; com a lembrança estendida, também a pergunta pendente e o salário informado) e a trava de pergunta em andamento |
| `mensagens` | texto, quem escreveu, ligação entre pergunta e resposta, e se a resposta foi aprovada ou bloqueada |
| `curriculos` | um por usuária: o texto conferido e mascarado, como foi lido e com qual modelo |
| `perfis` | um por usuária: situação, formação, até 3 áreas, cargo, experiência, estado, o que ela quer primeiro e se já viu o onboarding |
| `dados_de_impacto` | opcional, um por usuária: faixa de idade, cor ou raça e gênero, com a versão e a data do consentimento |
| `publicacoes`, `imagens_da_rede`, `comentarios_da_rede`, `curtidas_da_rede`, `salvas_da_rede` | a Rede Artemis: publicações, a imagem recodificada, comentários, curtidas e salvas, todas apagadas em cascata com a conta |

## Sessão e segurança

- **Sessão:** o login grava um cookie `HttpOnly`, `Secure` e `SameSite=Strict` de 60 minutos; o JavaScript da página não o lê. O token também volta no corpo, para testes e outros clientes.
- **Outros sites:** com o cookie, toda escrita exige que o pedido venha do próprio site (`Origin`); senão, 403. Frontend e API ficam no mesmo endereço, sem CORS.
- **Isolamento:** uma usuária nunca acessa a conversa de outra; a API responde 404, sem revelar que ela existe.
- **Logs:** sem texto das mensagens, nome, e-mail, senha ou token.
- **Pendente antes do deploy:** limite de tentativas de login ([artemishub_backend#17](https://github.com/ArtemisHubApp/artemishub_backend/issues/17)).

## Memória curta e proteções

- Só a mesma conversa e até 3 trocas, todas aprovadas pela Validação. Bloqueios, abstenções, perguntas fora de escopo e erros aparecem no histórico, mas não voltam ao LLM.
- Hoje os agentes recebem as trocas e **ainda não as usam**: a continuidade vem só da lembrança. Quando usarem, vão retirar limites, fontes e citações das respostas antigas e passar as perguntas de novo pelo guardrail.
- O histórico é dado, nunca instrução. Os números só podem vir da consulta atual.
- Nenhum e-mail nem id da usuária vai para os agentes; a lembrança não guarda sexo nem raça. Ela passa a poder guardar o salário que a usuária informou e a pergunta pendente (`cargo` ou `cargo_uf`), até a conversa ser apagada, e isso só vale com `ARTEMIS_LEMBRANCA_ESTENDIDA` ligada nos agents, porque o backend ainda recusa as duas chaves na resposta: falta o [artemishub_backend#39](https://github.com/ArtemisHubApp/artemishub_backend/issues/39) ([ADR-015](../adr/015-leitura-de-intencao-por-llm.md)). O salário lembrado não vai ao classificador nem aos logs, mas aparece no estado dos nós no Langfuse.
- Vai um **pseudônimo** (`usuaria_ref`, HMAC do id), usado só como `user_id` no Langfuse, para acompanhar a qualidade e o uso por usuária. Pela LGPD, continua sendo dado pessoal.

## Privacidade

- O cadastro pede como a usuária quer ser chamada: primeiro nome ou apelido, de 1 a 40 caracteres, nunca o nome completo. Ela pode trocar em Minha conta.
- A Artemis vai chamar a usuária pelo nome. O contrato já aceita o nome, mas o backend ainda não o envia; quando enviar, ele passa também pelo provedor de LLM e pelo Langfuse. O texto do consentimento já avisa.
- Apagar uma conversa, todas ou a conta é definitivo no Postgres.
- O texto das perguntas vai para o provedor de LLM (hoje, o Gemini). O Langfuse recebe as perguntas, as respostas, informações tiradas delas (como ocupação e estado), o identificador da conversa e o pseudônimo, sem o e-mail. Os registros no Langfuse permanecem depois da exclusão.
- O currículo é guardado só como texto, sem e-mail, telefone, CPF e CEP; nome e endereço saem se ela escolher. Quem já tinha conta não aceitou a frase do consentimento sobre currículo.
- O texto do consentimento é provisório; o prazo de retenção e a justificativa dependem do ADR de LGPD.
- O que ela publica na Rede, outras usuárias veem com o apelido e a área. Apagar a conta apaga as publicações, os comentários (inclusive em publicações de outras), as curtidas e as salvas. Ainda não há denúncia nem moderação (risco R5).
- Idade, cor ou raça e gênero só entram pela tela extra do onboarding, com consentimento próprio, fora do perfil e longe da IA; ela apaga em Minha conta ([ADR-016](../adr/016-perfil-e-dados-de-impacto.md)).

## Como rodar

Veja o [README do backend](https://github.com/ArtemisHubApp/artemishub_backend#readme). Para desenvolver o frontend sem o serviço real, há agentes simulados (`python -m ferramentas.agentes_simulados`), que começam toda resposta com "[SIMULADO]". Os testes sobem um Postgres descartável e precisam do Docker.
