---
origem: "Design do frontend mínimo (artemishub_frontend#2) e README do artemishub_frontend"
codigo: "github.com/ArtemisHubApp/artemishub_frontend"
---

# Arquitetura do frontend

!!! info "Estado em 01/12/2026"
    A interface web já permite criar conta, entrar, ver a página inicial, trocar como a usuária quer ser chamada e sair ([artemishub_frontend#11](https://github.com/ArtemisHubApp/artemishub_frontend/pull/11), em `staging`). A conversa no Oráculo de Carreira e a exclusão de conversas e da conta ainda não estão na tela. Não há deploy ([artemishub_backend#6](https://github.com/ArtemisHubApp/artemishub_backend/issues/6)).

A interface fala só com a API do [backend](backend.md). Nunca chama os agentes nem o LLM direto.

## Telas

| Tela | O que faz | Estado |
|---|---|---|
| Entrar e Criar conta | e-mail, senha, como a usuária quer ser chamada e aceite do Aviso de Privacidade | pronta |
| Aviso de Privacidade | pública, com o texto que vem da API | pronta |
| Início (aba Meus Alvos) | saudação com o nome e atalho para o Oráculo | pronta |
| Oráculo de Carreira | conversa com a Artemis e histórico | em construção |
| Minha conta | nome (com edição), e-mail e sair | pronta |
| Apagar conversas e conta | em Minha conta | em construção |
| Rede, Academia, Mercado | abas visíveis, marcadas como "em breve" | futuras |

## Camadas

```mermaid
flowchart LR
    UI[ui<br/>componentes e telas] --> APP[aplicacao<br/>casos de uso e portas]
    UI --> DOM[dominio<br/>regras puras]
    APP --> DOM
    ADA[adaptadores<br/>cliente HTTP] --> APP
    ADA --> DOM
    ADA -- "/v1" --> API[API do backend]
```

O lint reprova import na direção errada. Só o ponto de entrada (`main.tsx`) liga as camadas. Os tipos da API são gerados do OpenAPI do backend, e o CI falha se estiverem desatualizados em relação à cópia guardada no repositório.

**Stack:** React 19, Vite, TypeScript, Tailwind 4 e React Router. Testes com Vitest, Testing Library e axe.

## Design system

Cores iguais às deste site, fontes DM Sans e DM Serif Display servidas pela própria aplicação, componentes com seus estados e um catálogo disponível só no desenvolvimento. A navegação fica embaixo até 1023 px de largura e vira menu lateral a partir de 1024 px. Ser responsivo é requisito, de 320 a 1440 px; com a fonte ampliada ainda há ajustes a fazer ([artemishub_frontend#13](https://github.com/ArtemisHubApp/artemishub_frontend/issues/13)).

## Próximos passos

- Chamar a API pelo prefixo `/api` ([artemishub_frontend#12](https://github.com/ArtemisHubApp/artemishub_frontend/issues/12)).
- Instalar como aplicativo, PWA ([artemishub_frontend#8](https://github.com/ArtemisHubApp/artemishub_frontend/issues/8)).

## Sessão e privacidade

- A sessão fica num cookie `HttpOnly` gravado pela API: a página não lê nem guarda o token.
- Frontend e API ficam no mesmo endereço, sem CORS. No desenvolvimento, o Vite repassa `/v1` para a API.
- O cadastro pede só o primeiro nome ou apelido. Veja [Privacidade no backend](backend.md#privacidade).

## Como rodar

Veja o [README do frontend](https://github.com/ArtemisHubApp/artemishub_frontend#readme).
