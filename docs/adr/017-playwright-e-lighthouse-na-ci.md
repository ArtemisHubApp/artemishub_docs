---
origem: "Acessibilidade e linguagem simples (artemishub_frontend#3) · RNF-04 e RNF-05 do PDR"
---

# ADR-017: Playwright, axe e Lighthouse na CI do frontend, com a API simulada

- **Status:** aceito
- **Data:** 08/12/2026
- **Issues:** [artemishub_frontend#3](https://github.com/ArtemisHubApp/artemishub_frontend/issues/3), [artemishub_docs#52](https://github.com/ArtemisHubApp/artemishub_docs/issues/52)

## Contexto

O PDR exige conformidade com a WCAG 2.2 AA (RNF-04), nota de acessibilidade ≥ 90 no Lighthouse e nenhum erro crítico no axe. Até aqui o axe rodava só nos testes de unidade, em jsdom, que não calcula estilo e portanto **não mede contraste**. O Lighthouse nunca foi medido, e não havia navegador real na CI. Quase todas as telas ficam atrás de login e dependem da API, então auditá-las exige uma resposta para cada rota.

## Decisão

Um job `acessibilidade` na CI do frontend, que roda `npm run a11y`:

- **Playwright** em Chromium real, contra o build servido por `vite preview`, com o service worker bloqueado.
- **API simulada** no próprio Playwright (`page.route`), com dados fictícios tipados pelo `openapi.json` do backend. Rota que o app pede e a simulação não tem derruba o teste.
- **axe** com as regras WCAG 2.0, 2.1 e 2.2 A e AA, inclusive contraste. Reprova em `critical` e `serious`.
- **Lighthouse** (modo `snapshot`, só a categoria de acessibilidade), nota mínima 90.
- Checagens que o axe não cobre: primeiro Tab no "Pular para o conteúdo", foco visível e reflow a 320 px.
- Cada tela em celular (390×844) e desktop (1280×800), em Chromium e em WebKit (motor do Safari). No WebKit rodam o axe e o reflow; teclado e Lighthouse ficam só no Chromium. Uma lista única (`e2e/telas.ts`) e um teste que falha se uma rota do app ficar de fora.

## Alternativas

- **Só telas públicas, com um stub mínimo da API:** barato, mas deixa de fora quase todo o app.
- **Backend real na CI** (Postgres, backend e agentes simulados): mais fiel, porém depende de outro repositório, de segredos e é lento e frágil. Continua sendo o caminho para um teste de jornada, que fica fora desta decisão.
- **Lighthouse CI (`lhci`) contra o build:** não alcança as telas autenticadas sem montar a sessão por fora.

## Consequências

- Violação de acessibilidade, inclusive de contraste, passa a reprovar o PR. A primeira rodada já achou um defeito real (rótulo duplicado no menu lateral).
- Tela nova precisa de uma linha em `e2e/telas.ts` e das rotas que pede em `e2e/api.ts`; o job custa uns 2,5 minutos na CI.
- A simulação pode divergir do backend: os tipos do contrato e a falha em rota não simulada reduzem o risco, mas não o eliminam.
- **WebKit não é o Safari.** Ele cobre o axe e o reflow no motor do Safari, mas o teste de teclado só vale no Chromium (no Safari o Tab não foca links, e o resultado muda com o sistema) e o Lighthouse só existe em Chromium. Firefox, iOS real, instalação do PWA e o seletor de fotos seguem em teste manual (ver a [matriz de compatibilidade](../produto/compatibilidade.md)).
- A validação com usuária de baixa familiaridade digital não é automatizável e continua sendo do grupo.

## Fontes

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [Playwright](https://playwright.dev/), [axe-core](https://github.com/dequelabs/axe-core) e [Lighthouse](https://github.com/GoogleChrome/lighthouse)
- [ADR-010](010-codigo-limpo-hexagonal.md): checagens automáticas no CI
