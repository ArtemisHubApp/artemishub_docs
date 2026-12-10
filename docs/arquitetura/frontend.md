---
origem: "Design do frontend mínimo (artemishub_frontend#2) e README do artemishub_frontend"
codigo: "github.com/ArtemisHubApp/artemishub_frontend"
---

# Arquitetura do frontend

!!! info "Estado em 01/12/2026"
    A interface web já permite criar conta, entrar, conversar com a Artemis no Oráculo de Carreira, reabrir conversas, trocar como a usuária quer ser chamada e sair ([artemishub_frontend#16](https://github.com/ArtemisHubApp/artemishub_frontend/pull/16), em `staging`). Apagar conversas ([artemishub_frontend#61](https://github.com/ArtemisHubApp/artemishub_frontend/issues/61)) já está na tela; apagar a conta ainda não. Não há deploy ([artemishub_backend#6](https://github.com/ArtemisHubApp/artemishub_backend/issues/6)).

A interface fala só com a API do [backend](backend.md). Nunca chama os agentes nem o LLM direto.

## Telas

| Tela | O que faz | Estado |
|---|---|---|
| Entrar | e-mail e senha, com os quatro destaques da Artemis ao lado (computador) ou antes (celular); veja [Entrar](#entrar) | pronta |
| Criar conta | e-mail, senha, como a usuária quer ser chamada e aceite do Aviso de Privacidade | pronta |
| Aviso de Privacidade | pública, com o texto que vem da API | pronta |
| Boas-vindas (`/boas-vindas`) | onboarding em passos curtos para conhecer a usuária, com tela extra opcional de dados de impacto | em construção |
| Início (aba Meus Alvos) | o alvo do perfil, o roadmap de três etapas com o estado guardado no backend, e os blocos de mercado, da Rede e do perfil | pronta |
| Salários & Mercado (`/mercado`) | faixa salarial da RAIS por cargo e estado, com o salário dela comparado no próprio navegador | pronta |
| Vagas (`/mercado/vagas`) | segunda aba de Salários & Mercado: vagas de STEM com busca, filtros, prazo, salvas e a faixa da RAIS do cargo em cada uma | em construção (a rota já existe; a lista fica vazia até a equipe aprovar as fontes da coleta) |
| Oráculo de Carreira | conversa com a Artemis, com espera e falhas tratadas, histórico das conversas e "Apagar" em cada uma, com confirmação | pronta |
| Minha conta | nome (com edição), e-mail, "Apagar todas as conversas" (com confirmação), sair e Aparência (tema claro, escuro ou automático) | pronta |
| Apagar a conta | em Minha conta | em construção |
| Rede Artemis (`/rede`) | feed com filtros por tema e salvas, busca no texto, nova publicação com imagem opcional, curtidas, comentários e exclusão | pronta |
| Academia Artemis (`/academia`) | cursos, programas, projetos e eventos para mulheres em STEM, com o que fecha em breve, filtros de tipo, preço e formato, e salvar | em construção (mesma rota de Vagas; vazia até a equipe aprovar as fontes) |

## Entrar

A tela de entrar mostra o que a Artemis faz em quatro destaques: Salários & Mercado, Oráculo de Carreira, Rede Artemis e Seus dados ([artemishub_frontend#68](https://github.com/ArtemisHubApp/artemishub_frontend/issues/68)). Cada destaque tem uma mini tela de exemplo, decorativa (o leitor de tela não a lê), com a etiqueta "Exemplo".

- **Computador** (a partir de 1024 px): duas colunas. À esquerda, o formulário ("Mire mais alto na sua carreira", e-mail, senha, "Primeira vez por aqui? Criar conta" e o Aviso de Privacidade); à direita, um painel com um carrossel de um destaque por vez, com setas, pontos e contador.
- **Celular**: abre nas boas-vindas, com o título, um carrossel para deslizar e os botões "Criar conta" e "Já tenho conta"; este abre o formulário, que tem "Voltar". Se houver aviso da sessão, erro ou envio em andamento, a tela abre (e fica) direto no formulário; quem já começou a digitar também fica nele se a tela estreitar. A escolha da vista fica só na memória da tela.

Os carrosséis nunca trocam sozinhos e não animam com movimento reduzido. O comportamento da sessão (avisos, erro, envio único, "Verificar de novo") não mudou.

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

**Stack:** React 19, Vite, TypeScript, Tailwind 4 e React Router. Testes com Vitest, Testing Library e axe; acessibilidade em navegador real com Playwright, axe e Lighthouse.

## Design system

Cores iguais às deste site, fontes DM Sans e DM Serif Display servidas pela própria aplicação, componentes com seus estados e um catálogo disponível só no desenvolvimento. A navegação fica embaixo até 1023 px de largura e vira menu lateral a partir de 1024 px. Ser responsivo é requisito, de 320 a 1440 px; com a fonte ampliada ainda há ajustes a fazer ([artemishub_frontend#13](https://github.com/ArtemisHubApp/artemishub_frontend/issues/13)).

## Modo noturno

O app tem tema claro e escuro em todas as telas ([artemishub_frontend#80](https://github.com/ArtemisHubApp/artemishub_frontend/issues/80)).

- **Escolha:** em Minha conta › Aparência (Automático, Claro ou Escuro) ou pelo atalho de lua e sol no topo das telas, de Entrar e de Criar conta. Automático segue o tema do sistema e muda sem recarregar.
- **Onde fica guardada:** no `localStorage` do aparelho, sem rota no backend. Uma troca feita em outra aba vale nas outras. Se o navegador bloquear o armazenamento, o app continua em Automático.
- **Sem piscar:** o `public/tema.js`, carregado antes da página, põe `data-tema` no `<html>`, a cor da barra do navegador e o favicon antes da primeira pintura. Depois, quem aplica é o `TemaProvider` (`aplicacao/tema/`, com a `PortaDoTema`), pelo adaptador `adaptadores/temaNoNavegador.ts`.
- **Cores:** cada token tem um valor por tema, em `ui/estilo.css`. No escuro, o fundo é neutro (`#121214`), os títulos em serifa ficam quase brancos e o rosa e o vinho ficam só nos acentos. Na Academia, cada tipo de oportunidade tem sua cor nos dois temas, e o nome do tipo continua escrito ([artemishub_frontend#81](https://github.com/ArtemisHubApp/artemishub_frontend/issues/81)). Os valores e as regras de uso estão no `docs/design-system.md` do frontend.
- **Pendências:** o ícone do app instalado continua claro até existir o logo escuro.

Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-10-modo-noturno-design.md).

## Currículo no chat

Enviar o currículo é opcional ([artemishub_frontend#17](https://github.com/ArtemisHubApp/artemishub_frontend/issues/17)). A usuária anexa um PDF ou uma foto no Oráculo, confere e corrige o texto lido, escolhe o que retirar e guarda. O currículo guardado vem ligado nas conversas novas; ela pode desligar em cada conversa, e ver, trocar ou apagar em Minha conta. O arquivo não é guardado. E-mail, telefone, CPF e CEP são retirados quando reconhecidos.

## Onboarding

Na primeira entrada depois do login, a usuária vê o onboarding em `/boas-vindas` ([artemishub_frontend#23](https://github.com/ArtemisHubApp/artemishub_frontend/issues/23)): passos de uma pergunta, com "Por que perguntamos:" em cada um e uma barra de progresso em forma de flecha até o alvo. As respostas viram o perfil no backend ([ADR-016](../adr/016-perfil-e-dados-de-impacto.md)).

- **Terminar depois:** o fluxo fecha e não abre sozinho de novo; o Início mostra um cartão para retomar de onde parou.
- **Tela extra, opcional:** faixa de idade, cor ou raça e gênero, só com a autorização marcada. Fica separada do perfil e nunca vai para a IA.
- **Minha conta:** mostra as respostas, permite editar ou apagar o perfil, e mostra se os dados de impacto estão compartilhados, com opção de retirar.
- **Celular primeiro:** uma coluna até 1023 px, com o botão de avançar fixo no rodapé (respeitando a área segura do aparelho); duas colunas a partir de 1024 px. Opções são `radio` e `checkbox` nativos, com alvo de toque de 44 px.

Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-03-onboarding-design.md).

## Início: alvo e roadmap

O Início ([artemishub_frontend#28](https://github.com/ArtemisHubApp/artemishub_frontend/issues/28)) mostra o alvo que ela escolheu no onboarding e um roadmap de carreira de três etapas (RF-16).

- **Alvo:** vem do perfil. Sem alvo, ela escolhe um dos três (o app grava `alvo` no perfil); "Trocar alvo" volta a essa escolha e o progresso de cada alvo é mantido.
- **Roadmap:** cada alvo tem três etapas fixas. A primeira não concluída é a atual e leva ao destino (Mercado ou Oráculo). Cada etapa está `nao_iniciada`, `em_andamento` ou `concluida`, e o estado vem em texto ("Concluído", "Em andamento"), não só em cor. Só a usuária muda o estado: "Concluí" e "Desfazer" (que volta para em andamento); abrir a ação de uma etapa não iniciada a marca em andamento. A mudança aparece na hora e, se a gravação falhar, só aquela etapa volta, com o aviso "Não deu para salvar. Tente de novo.".
- **Três blocos abaixo do roadmap**, cada um com o sobretítulo da página de origem:
    - **Salários & Mercado** (alvo `valor`) mostra a mediana e a faixa do cargo no estado dela, com a fonte, e só aparece quando há dado; nos outros alvos o bloco escuro é a dica do **Oráculo de Carreira**.
    - **Rede Artemis** mostra a publicação mais recente do tema ligado ao alvo (Carreira, Mentoria ou Trocas), só para leitura, com link para a Rede. Sem publicação ou se a consulta falhar, vira um convite a perguntar na Rede; o texto nunca diz que a Rede está vazia.
    - **Seu perfil** mostra cargo, estado, experiência e formação, só os preenchidos, e o que falta.
- **Menu lateral:** no computador, o cartão "Alvo ativo" mostra o título do alvo e "N de 3".

Camadas: regras em `dominio/plano.ts` e textos em `dominio/alvos.ts`; `PortaPlano`, `PlanoDaConta` (as etapas ficam na memória, lidas uma vez) e `usePublicacaoDoTema` em `aplicacao/`; `adaptadores/planoHttp.ts`; componentes em `ui/inicio/`. A faixa por experiência não entra aqui ([artemishub_frontend#27](https://github.com/ArtemisHubApp/artemishub_frontend/issues/27)). Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-04-inicio-com-alvo-design.md).

## Salários & Mercado

A aba Salários & Mercado ([artemishub_frontend#25](https://github.com/ArtemisHubApp/artemishub_frontend/issues/25)) mostra quanto o mercado paga por cargo e estado, com os dados da RAIS 2025 que os agentes já usam no chat.

- **O que comparar:** o cargo é buscado na CBO, com tolerância a erro de digitação, e o estado vem do perfil do onboarding. A primeira ocupação encontrada para o cargo do perfil já vem escolhida.
- **Faixa de mercado:** 25º percentil, mediana e 75º percentil do salário bruto, com a fonte. Só aparece recorte com pelo menos 30 vínculos; quando o estado tem poucos, a tela usa o Brasil todo e avisa.
- **Seu salário (opcional):** a usuária digita o salário e vê onde ele cai na faixa e a distância até a mediana. **O número nunca sai do navegador:** a comparação é feita na tela, e a API nem aceita um parâmetro de salário.
- **Negocie com dados:** três passos e um atalho para treinar a negociação no Oráculo.
- **Mulheres e homens neste recorte:** as duas medianas e a diferença bruta, com o aviso de que ela não controla outros fatores.

A faixa por experiência fica para depois: ela vem do modelo salarial, ainda em construção ([artemishub_frontend#27](https://github.com/ArtemisHubApp/artemishub_frontend/issues/27)). Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-04-salarios-e-mercado-design.md).

## Vagas

A aba Vagas ([artemishub_frontend#47](https://github.com/ArtemisHubApp/artemishub_frontend/issues/47)) fica dentro de Salários & Mercado: as duas são pílulas abaixo do título, e o menu continua com um item só (RF-20).

- **Filtros:** busca, Estado, Modelo (remoto, híbrido, presencial), Nível, "Só afirmativas" e Salvas. No computador os filtros ficam numa linha; no celular, numa folha com a contagem dos filtros ligados. Tudo fica na URL, para voltar e compartilhar a mesma lista.
- **Ordem:** prazo mais próximo (padrão) ou mais recentes. Vaga sem prazo aparece depois das que têm prazo; vencida vai para o fim.
- **Prazo em texto:** "Fecha em 3 dias" (até 7 dias, em destaque), "Inscrições até 20 dez" ou "Publicada há 6 dias".
- **Faixa do cargo:** cada vaga mostra o P25 a P75 da RAIS da família do cargo (CBO) no estado da vaga, ou no estado do perfil quando a vaga é remota. O link "Ver a faixa deste cargo" abre Salários já preenchida. Sem dado: "sem dado na RAIS".
- **Candidatura:** sempre no site de quem anunciou, em nova aba, só com link https.
- **Dados:** a tela usa a rota `GET /v1/oportunidades` e o salvar (`/v1/oportunidades/{id}/salva`) do backend ([artemishub_backend#51](https://github.com/ArtemisHubApp/artemishub_backend/pull/51)). A coleta é do plano de dados (`dag_oportunidades`). Nenhuma das fontes cadastradas está publicada ainda: cada uma espera a aprovação da equipe, e até lá a lista vem vazia. Os testes usam dados fictícios.
- **Pendente com a coleta:** se "Só afirmativas" já vem ligado e se a ordem padrão continua sendo o prazo, caso a maioria das vagas venha sem prazo. As duas são constantes únicas no front.

Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-04-vagas-e-academia-design.md).

## Academia Artemis

A Academia ([artemishub_frontend#48](https://github.com/ArtemisHubApp/artemishub_frontend/issues/48)) reúne cursos, programas, projetos e eventos para mulheres em STEM (RF-10, RF-11 e RF-13). É uma tela só, igual no computador e no celular.

- **Inscrições fechando:** um carrossel com o que fecha nos próximos 14 dias, do prazo mais próximo ao mais distante. Até 7 dias, o prazo fica em destaque. No computador há setas; no celular, ele rola com o dedo. Sem nada fechando, a seção não aparece.
- **Todas as oportunidades:** pílulas de tipo (Tudo, Cursos, Programas, Projetos, Eventos, Salvos) e os filtros Preço (gratuito ou pago) e Formato (online, presencial ou híbrido). No computador, os filtros ficam num botão "Filtros"; no celular, na mesma folha de Vagas. Tudo fica na URL.
- **Card:** o tipo em texto (e a cor do tipo, nos dois temas), a data nos eventos, quem oferece, as etiquetas, a fonte, o prazo, salvar e "Ver no site". A inscrição sempre acontece no site de quem oferece.
- **Em breve:** mentoria.
- **Dados:** a mesma rota `GET /v1/oportunidades` de Vagas, com o campo `formato` e o filtro `gratuito`, e as mesmas fontes, que ainda esperam aprovação.

## Rede Artemis

A aba Rede Artemis ([artemishub_frontend#29](https://github.com/ArtemisHubApp/artemishub_frontend/issues/29)) é o espaço de troca entre as usuárias.

- **Feed:** filtros Para você, Carreira, Trocas, Mentoria e Salvas, guardados na URL (`?tema=`, `?salvas=1`), e "Carregar mais" no fim.
- **Busca:** fica abaixo do texto de abertura e procura no texto das publicações. Vai para a URL (`?busca=`) 300 ms depois da última tecla, combina com o filtro e continua ao trocar de filtro.
- **Criar:** o botão "Criar publicação" abre o formulário num modal, com o feed ao fundo. No celular, o botão vira um "+" ao lado da busca e o formulário abre numa folha que cobre a tela, com "Publicar" preso embaixo. Se o feed está filtrado por um tema, esse tema já vem marcado. Esc e o clique no fundo perguntam antes de descartar o que foi escrito. Ao publicar, um toast diz "Publicação feita." e some sozinho. O formulário confere a imagem antes de enviar (PNG, JPG ou WebP até 5 MB) e avisa o que as outras vão ver: o apelido e a área.
- **Lateral:** "Um espaço de confiança, feito por nós", com os combinados da Rede (entre eles, não citar colegas, chefias ou empresas pelo nome), e o aviso de mentoras e círculos, que ainda vêm.
- **Curtir e salvar** mudam na hora e voltam ao estado anterior se a chamada falhar. Publicar, comentar e excluir esperam a resposta.
- **Atualiza sozinha** ([frontend#69](https://github.com/ArtemisHubApp/artemishub_frontend/issues/69)): com a aba visível, o feed e os comentários abertos se releem a cada 30 s e ao voltar para a aba ou janela (sem push em tempo real). Curtidas e comentários de outras pessoas mudam na hora, menos a curtida ou o salvar que a usuária ainda espera confirmar. Publicações novas não entram sozinhas, para não empurrar a leitura: aparece o botão "Ver N novas publicações". A leitura de comentários que chega depois de a usuária comentar ou excluir é descartada, e falha na releitura é silenciosa.
- O texto da usuária é sempre mostrado como texto, nunca como HTML.

Camadas: regras em `dominio/rede.ts`; `PortaRede`, `useFeed` e `useComentarios` em `aplicacao/rede/`; `adaptadores/redeHttp.ts`; componentes em `ui/rede/`. Desenho completo no [repositório do frontend](https://github.com/ArtemisHubApp/artemishub_frontend/blob/staging/docs/superpowers/specs/2026-12-04-rede-artemis-design.md).

## Aplicativo instalável

A interface é um PWA ([artemishub_frontend#8](https://github.com/ArtemisHubApp/artemishub_frontend/issues/8)): pode ser instalada pelo navegador, no computador ou no celular, quando servida em `localhost` ou com HTTPS. O aplicativo guarda no aparelho só as telas e os arquivos, nunca respostas da API; quando há versão nova, ele avisa e espera a usuária atualizar.

## Acessibilidade e compatibilidade

A CI do frontend abre cada tela em Chromium e em WebKit (motor do Safari), em celular e desktop, nos temas claro e escuro, com a API simulada, e reprova o PR por violação grave do axe (inclusive contraste), nota de acessibilidade do Lighthouse abaixo de 90 (só no tema claro), ou falha de teclado e reflow ([ADR-017](../adr/017-playwright-e-lighthouse-na-ci.md)). Navegadores, dispositivos e o que ainda é teste manual estão na [matriz de compatibilidade](../produto/compatibilidade.md).

## Sessão e privacidade

- A sessão fica num cookie `HttpOnly` gravado pela API: a página não lê nem guarda o token.
- Frontend e API ficam no mesmo endereço, sem CORS. O app chama `/api/v1/...`; o proxy (o Vite no desenvolvimento, o gateway no deploy) tira o `/api` e repassa ao backend, que continua em `/v1`.
- O cadastro pede só o primeiro nome ou apelido. Veja [Privacidade no backend](backend.md#privacidade).

## Como rodar

Veja o [README do frontend](https://github.com/ArtemisHubApp/artemishub_frontend#readme).
