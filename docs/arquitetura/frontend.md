---
origem: "Design do frontend mínimo (artemishub_frontend#2) e README do artemishub_frontend"
codigo: "github.com/ArtemisHubApp/artemishub_frontend"
---

# Arquitetura do frontend

!!! info "Estado em 01/12/2026"
    A interface web já permite criar conta, entrar, conversar com a Artemis no Oráculo de Carreira, reabrir conversas, trocar como a usuária quer ser chamada e sair ([artemishub_frontend#16](https://github.com/ArtemisHubApp/artemishub_frontend/pull/16), em `staging`). Apagar conversas e a conta ainda não está na tela. Não há deploy ([artemishub_backend#6](https://github.com/ArtemisHubApp/artemishub_backend/issues/6)).

A interface fala só com a API do [backend](backend.md). Nunca chama os agentes nem o LLM direto.

## Telas

| Tela | O que faz | Estado |
|---|---|---|
| Entrar e Criar conta | e-mail, senha, como a usuária quer ser chamada e aceite do Aviso de Privacidade | pronta |
| Aviso de Privacidade | pública, com o texto que vem da API | pronta |
| Início (aba Meus Alvos) | saudação com o nome e atalho para o Oráculo | pronta |
| Oráculo de Carreira | conversa com a Artemis, com espera e falhas tratadas, e histórico das conversas | pronta |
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
    ADA -- "/api/v1" --> API[API do backend]
```

O lint reprova import na direção errada. Só o ponto de entrada (`main.tsx`) liga as camadas. Os tipos da API são gerados do OpenAPI do backend, e o CI falha se estiverem desatualizados em relação à cópia guardada no repositório.

**Stack:** React 19, Vite, TypeScript, Tailwind 4 e React Router. Testes com Vitest, Testing Library e axe.

## Design system

Cores iguais às deste site, fontes DM Sans e DM Serif Display servidas pela própria aplicação, componentes com seus estados e um catálogo disponível só no desenvolvimento. A navegação fica embaixo até 1023 px de largura e vira menu lateral a partir de 1024 px. Ser responsivo é requisito, de 320 a 1440 px; com a fonte ampliada ainda há ajustes a fazer ([artemishub_frontend#13](https://github.com/ArtemisHubApp/artemishub_frontend/issues/13)).

## Currículo no chat

Enviar o currículo é opcional ([artemishub_frontend#17](https://github.com/ArtemisHubApp/artemishub_frontend/issues/17)). A usuária anexa um PDF ou uma foto no Oráculo, confere e corrige o texto lido, escolhe o que retirar e guarda. O currículo guardado vem ligado nas conversas novas; ela pode desligar em cada conversa, e ver, trocar ou apagar em Minha conta. O arquivo não é guardado. E-mail, telefone, CPF e CEP são retirados quando reconhecidos.

## Aplicativo instalável

A interface é um PWA ([artemishub_frontend#8](https://github.com/ArtemisHubApp/artemishub_frontend/issues/8)): pode ser instalada pelo navegador, no computador ou no celular, quando servida em `localhost` ou com HTTPS. O aplicativo guarda no aparelho só as telas e os arquivos, nunca respostas da API; quando há versão nova, ele avisa e espera a usuária atualizar.

## Sessão e privacidade

- A sessão fica num cookie `HttpOnly` gravado pela API: a página não lê nem guarda o token.
- Frontend e API ficam no mesmo endereço, sem CORS. O app chama `/api/v1/...`; o proxy (o Vite no desenvolvimento, o gateway no deploy) tira o `/api` e repassa ao backend, que continua em `/v1`.
- O cadastro pede só o primeiro nome ou apelido. Veja [Privacidade no backend](backend.md#privacidade).

## Como rodar

Veja o [README do frontend](https://github.com/ArtemisHubApp/artemishub_frontend#readme).
