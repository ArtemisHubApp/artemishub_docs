---
origem: "Onboarding da plataforma (artemishub_frontend#23, artemishub_backend#42) · decisão da equipe em 03/12/2026"
---

# ADR-016: perfil estruturado da usuária e dados de impacto separados, com consentimento próprio

- **Status:** proposto (aguardando aprovação do time)
- **Data:** 03/12/2026
- **Issues:** [artemishub_docs#86](https://github.com/ArtemisHubApp/artemishub_docs/issues/86), [artemishub_backend#42](https://github.com/ArtemisHubApp/artemishub_backend/issues/42), [artemishub_frontend#23](https://github.com/ArtemisHubApp/artemishub_frontend/issues/23). Relacionadas: [artemishub_backend#40](https://github.com/ArtemisHubApp/artemishub_backend/issues/40) (perfil para os agents), [artemishub_docs#51](https://github.com/ArtemisHubApp/artemishub_docs/issues/51) (ADR de LGPD)

## Contexto

O onboarding pergunta à usuária o momento dela (situação, formação, áreas, cargo, experiência, estado e o que ela quer primeiro) para melhorar as recomendações. A [backend#40](https://github.com/ArtemisHubApp/artemishub_backend/issues/40) já tinha definido como esse dado deve viver: perfil estruturado, esquema fechado e pequeno, dono único no backend, **sem sexo, raça nem origem**.

O onboarding também tem uma tela extra, opcional, para a Artemis medir quem alcança: faixa de idade, cor ou raça e identidade de gênero. Três pontos pesam aqui:

- cor ou raça é dado pessoal sensível (art. 11 da LGPD) e precisa de consentimento específico e destacado;
- o relatório de vieses e o RNF-14 pedem que raça, gênero e idade não cheguem à IA nem influenciem uma recomendação;
- a [docs#51](https://github.com/ArtemisHubApp/artemishub_docs/issues/51) (ADR de LGPD) ainda está aberta e decide retenção, menores de idade e o texto final dos consentimentos.

## Decisão

### 1. Perfil na tabela `perfis`

- Uma linha por usuária, com colunas tipadas e um `CHECK` por campo; os códigos vivem no domínio do backend (`domain/perfil.py`) e um teste confere que domínio e migração batem. Lista completa no [desenho do backend](https://github.com/ArtemisHubApp/artemishub_backend/blob/staging/docs/superpowers/specs/2026-12-03-perfil-e-dados-de-impacto-design.md).
- Dono único: o backend. Rotas `GET`, `PUT` e `DELETE /v1/perfil`, sempre filtradas pela usuária da sessão e apagadas em cascata com a conta.
- A coluna `onboarding` (nulo, `dispensado`, `concluido`) **nunca regride**: o `PUT` grava o mais avançado entre o guardado e o enviado. Apagar o perfil deixa `concluido`, para o fluxo não voltar.

### 2. Dados de impacto na tabela `dados_de_impacto`

- Opcionais, numa tabela própria, **fora do perfil**, com a versão e a data do consentimento. Sem consentimento, nada é gravado; versão diferente da vigente recebe 409 e a tela pede a autorização de novo.
- **Nunca** vão aos agents, a logs, ao Langfuse ou a mensagens de erro, e nunca entram numa recomendação. Os módulos que falam com os agents são proibidos de importá-los (teste de imports no backend).
- Apagar (`DELETE /v1/dados-de-impacto`, em Minha conta) é retirar o consentimento: a linha some.
- **Consulta só agregada.** Só integrantes da equipe consultam, apenas contagens, e um grupo só aparece com **pelo menos 5 pessoas**; grupo menor entra em "outros", que também precisa de 5 ou mais, senão é suprimido. Nada de cruzar duas dimensões (por exemplo, cor ou raça por faixa de idade) com grupos abaixo do mínimo, nem publicar totais que permitam achar um grupo suprimido por subtração. Ainda não há rota nem relatório: quando houver, segue esta regra.

### 3. Menores de idade

A faixa "Menos de 18" existe na tela extra, para não forçar uma resposta falsa. A [docs#51](https://github.com/ArtemisHubApp/artemishub_docs/issues/51) decide se adolescentes podem compartilhar esses dados (e com qual consentimento); até lá, vale o mesmo fluxo.

## Alternativas

| Alternativa | Por que perdeu |
|---|---|
| Perfil em `jsonb` | campo novo sem migração, mas o esquema fechado da #40 viraria só convenção |
| Dados de impacto como colunas do perfil | misturaria dado sensível com o que vai aos agents |
| Não coletar dados de impacto | a Artemis não saberia se alcança mulheres negras, trans ou fora do eixo Sul-Sudeste, que é o propósito dela |
| Rota de onboarding separada do perfil | duplicaria os dados; o estado do onboarding é uma coluna do próprio perfil |

## Consequências

- Cada campo novo do perfil pede migração e mudança no domínio, no esquema da API e no frontend.
- A segunda entrega da [backend#40](https://github.com/ArtemisHubApp/artemishub_backend/issues/40) manda o perfil aos agents, **sem** os dados de impacto.
- O texto do consentimento é provisório até a #51. Quando mudar, a versão sobe; quem já compartilhou continua valendo com a versão antiga, sem autorizar de novo, a menos que a #51 decida outra coisa.
- Excluir a conta apaga perfil e dados de impacto em cascata.

## Fontes

- [artemishub_backend#40](https://github.com/ArtemisHubApp/artemishub_backend/issues/40), [artemishub_backend#42](https://github.com/ArtemisHubApp/artemishub_backend/issues/42), [artemishub_frontend#23](https://github.com/ArtemisHubApp/artemishub_frontend/issues/23)
- [Desenho do onboarding no frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-03-onboarding-design.md)
- [LGPD, art. 11](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
