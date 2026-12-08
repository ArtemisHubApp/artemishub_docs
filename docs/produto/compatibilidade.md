---
origem: "RNF-05 do PDR · artemishub_docs#52 · medição na CI: artemishub_frontend#3"
---

# Matriz de compatibilidade

O [RNF-05](requisitos.md) pede que os fluxos principais funcionem "nos navegadores e dispositivos definidos na matriz de compatibilidade do projeto". Esta página é essa matriz. Ela separa o que a **CI mede** do que fica em **teste manual**, para não fingir cobertura que não existe.

## Navegadores

As versões mínimas vêm do alvo de compilação do Vite 8 do frontend (`build.target` padrão: Chrome e Edge 111, Firefox 114, Safari e iOS 16.4). Quem usa versão mais antiga pode ver a tela quebrada, e o app não avisa.

| Navegador | Versão mínima | Verificação hoje |
|---|---|---|
| Chrome (Android e desktop) | 111 | **CI**: Chromium atual, em 390×844 e 1280×800 |
| Edge | 111 | indireta: mesmo motor do Chromium da CI |
| Samsung Internet | a que usa Chromium 111 | indireta: mesmo motor do Chromium da CI |
| Safari (iOS e macOS) | 16.4 | **CI parcial**: WebKit do Playwright (axe e reflow), que é o motor do Safari mas não o Safari real; o resto, **manual** |
| Firefox | 114 | **manual**, ainda não feita |

"Indireta" quer dizer que o motor é o mesmo, mas ninguém abriu o app naquele navegador. O WebKit da CI roda o axe e o reflow a 320 px, mas não o teclado (no Safari o Tab não foca links; links vão com Option+Tab) nem o Lighthouse.

## Dispositivos de referência

| Dispositivo | Para que serve | Verificação hoje |
|---|---|---|
| Celular Android de entrada | tela pequena, CPU fraca, toque | emulado na CI (viewport 390×844); aparelho real: **manual** |
| iPhone | Safari no iOS, instalação do PWA | WebKit emulado na CI (iPhone 14, 390×844: axe e reflow); aparelho real e instalação do PWA: **manual**, ainda não feita |
| Computador (1280×800 ou maior) | menu lateral, teclado | **CI** (1280×800) |

## O que precisa funcionar em cada um

| Fluxo | Medido na CI hoje | Fica manual |
|---|---|---|
| Cadastro e entrada | abre as telas, sem violação de acessibilidade (axe) e com Lighthouse ≥ 90 | enviar o formulário em cada navegador |
| Onboarding | idem | idem |
| Conversa com o Oráculo | idem, com uma conversa aberta | enviar pergunta e ler a resposta de verdade |
| Envio de currículo (PDF ou foto) | não | tirar foto no celular e enviar; **o leitor não roda na CI** |
| Instalar o PWA | não | instalar no Android (Chrome) e no iPhone (Compartilhar → Adicionar à Tela de Início) |
| Teclado: Tab, foco visível e "Pular para o conteúdo" | sim, só em Chromium, em todas as telas com o link | Safari (Option+Tab) e leitor de tela (VoiceOver, TalkBack) |
| Sem rolagem lateral a 320 px | sim, em Chromium e WebKit | — |

A CI usa a API simulada: ela prova que as telas renderizam e são acessíveis, não que a jornada funciona de ponta a ponta com o backend.

## Limitações conhecidas

- **HEIC não é aceito.** O currículo aceita PDF, JPEG e PNG, e a Rede aceita PNG, JPEG e WebP. No iPhone, a foto direto da câmera pode sair em HEIC dependendo da configuração; **não verificamos** se o seletor do iOS converte sozinho.
- **Sem notificação push.** O app não pede permissão de notificação. Se vier a ter, no iOS ela só vale com o PWA instalado.
- **O service worker só existe no build.** No `npm run dev` ele fica desligado, então instalação e atualização só se testam com `npm run build` e `vite preview`, em HTTPS ou `localhost`.
- **Lighthouse mede só acessibilidade**, em Chromium. Desempenho e PWA não são medidos.
- **O WebKit da CI não é o Safari.** Ele roda o axe e o reflow, mas não cobre o iOS real, a instalação do PWA, o seletor de fotos nem o teclado. **Firefox não roda na CI** (ver [ADR-017](../adr/017-playwright-e-lighthouse-na-ci.md)).

## Como a matriz é usada

A [CI do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/README.md#acessibilidade-na-ci) reprova o PR por violação grave do axe, nota de acessibilidade do Lighthouse abaixo de 90 e falha nas checagens de teclado e reflow. Uma linha desta matriz só passa de "manual" para "CI" quando houver teste que a cubra.
