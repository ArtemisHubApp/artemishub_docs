---
origem: "Spec do modelo de faixa salarial (artemishub_agents, docs/superpowers/specs/2026-11-22-modelo-faixa-salarial-design.md)"
---

# ADR-018: modelo de faixa salarial

- **Status:** proposto (aguardando aprovação do time)
- **Data:** 03/12/2026 (revisado no mesmo dia: HistGradientBoosting no lugar do LightGBM; renumerado de 015 para 017 em 04/12 e para 018 em 10/12, porque o 015, o 016 e o 017 entraram antes)
- **Issues:** [artemishub_agents#4](https://github.com/ArtemisHubApp/artemishub_agents/issues/4) (partes [#51](https://github.com/ArtemisHubApp/artemishub_agents/issues/51), [#52](https://github.com/ArtemisHubApp/artemishub_agents/issues/52) e [#53](https://github.com/ArtemisHubApp/artemishub_agents/issues/53)), relacionadas a [#5](https://github.com/ArtemisHubApp/artemishub_agents/issues/5) e [#54](https://github.com/ArtemisHubApp/artemishub_agents/issues/54)

## Contexto

A Artemis precisa dar à usuária uma faixa salarial de referência para o perfil dela (ocupação, UF, escolaridade, experiência). A fonte é a RAIS STEM 2025 (2,48 milhões de vínculos). O salário histórico já carrega a diferença de gênero e raça: um modelo treinado nele aprende a pagar menos às mulheres, mesmo sem ver sexo e raça, porque a diferença chega pela ocupação, pelo setor e pela jornada (página [Modelo salarial](../arquitetura/modelo-salarial.md)). O RNF-14 proíbe usar atributos sensíveis para inferir o valor individual, e a Constituição (art. 7º, XXX) proíbe diferença de salário por sexo, cor e idade.

## Decisão

1. **Abordagem de Oaxaca-Blinder:** sexo e raça **entram no treino**, para separar o efeito deles do efeito do perfil, e **ficam fixos na previsão**. Por isso a função `estimar_faixa` nunca recebe sexo, raça ou idade da usuária. Ela devolve duas faixas: a **de mercado** (mulheres com o perfil, hoje) e a **de referência** (o grupo de referência com o mesmo perfil). O grupo de referência é configurável; o padrão é **homem branco**, a referência da EDA (a confirmar pelo time).
2. **Modelo:** regressão quantílica com o **HistGradientBoosting do scikit-learn** (perda quantílica, um modelo para cada quantil: 0,10; 0,25; 0,50; 0,75 e 0,90), sobre o log do salário por hora, com **calibração conformal (CQR)** separada por sexo × raça, para a cobertura ficar parecida entre os grupos. É a implementação do scikit-learn inspirada no LightGBM, e roda sem dependências do sistema. Como aceita no máximo 255 categorias por variável, as 254 CBOs mais frequentes no treino ficam e as demais (17 das 271, as mais raras) viram `outras`.
3. **Experiência potencial** (idade − anos de estudo − 6) no treino, no lugar da idade crua. Na previsão, vem da experiência que a usuária informa.
4. **Go/no-go:** o modelo só segue para a `estimar_faixa` se o MAE for pelo menos **15% menor** que o do baseline (mediana da CBO × UF) e a cobertura do intervalo de 80% no teste for de pelo menos **79,5%**. A folga de 0,5 p.p. existe porque o conformal garante 80% em média, e só o sorteio do teste faz a cobertura variar em torno disso; sem a folga, um modelo correto levaria no-go por acaso em cerca de metade das vezes.
5. **MLflow** para os experimentos: local agora (`sqlite:///mlflow.db`), servidor compartilhado (DagsHub) quando o time decidir.

## Alternativas

- **LightGBM** (a escolha da spec de 22/11 e da página de arquitetura): mesma família e mais rápido, mas no macOS precisa do `libomp` instalado pelo Homebrew. Nos Macs do laboratório não há permissão para isso, e o resto do time cairia no mesmo problema. Em Linux (CI e produção) funcionaria.
- **CatBoost:** roda sem instalar nada, trata bem categorias com muitos valores (como a CBO) e treina os cinco quantis num modelo só. Ficou como alternativa: muda mais a spec e treina mais devagar.
- **Comparação de famílias com o LazyPredict** (sugestão do monitor), numa amostra da RAIS 2025 (40 mil vínculos no treino, 10 mil no teste, configuração padrão, CBO, UF e CNAE em target encoding), prevendo o log do salário por hora. O HistGradientBoosting ficou em 1º lugar (R² 0,667) e foi o mais rápido do topo; os conjuntos de árvores ocuparam os quatro primeiros lugares, e os modelos lineares ficaram em R² 0,604. A tabela completa entra na página do modelo no `artemishub_agents` (`docs/modelo_salarial.md`) com o PR da #52.
- **Modelo cego** (sexo e raça fora do treino, usados só na avaliação de equidade): mais simples e segue o RNF-14 ao pé da letra, mas a desigualdade entra pelas outras variáveis sem aparecer, e não dá para mostrar a faixa "sem a diferença".
- **Decomposição de Oaxaca-Blinder clássica** (regressão linear por grupo, só tabelas agregadas, como na EDA do [artemishub_agents#28](https://github.com/ArtemisHubApp/artemishub_agents/pull/28)): mede a parte explicada e a não explicada da diferença, mas não dá uma faixa para o perfil da usuária. Continua útil como conferência e no relatório.

## Consequências

- A diferença entre as duas faixas vira o argumento da usuária na negociação; a resposta precisa dizer que a referência é um **piso conservador**, porque parte da desigualdade fica "explicada" pela própria ocupação.
- **Sem validação ano a ano:** só há a RAIS 2025. Treino e teste são divisões dentro do mesmo ano.
- A experiência potencial superestima a real de quem teve pausas na carreira, mais comuns entre mulheres; parte disso pode cair no efeito de sexo.
- O modelo treinado vira um artefato que precisa chegar à imagem dos `agents`. Pelo [ADR-012](012-implantacao-e-pipelines-de-dados.md), isso passa pelo DVC/DagsHub e por uma `dag_salarial`; responde à pergunta em aberto do ADR-012 sobre qual modelo salarial usar.
- **Cadeia de confiança:** o pacote é salvo com `joblib` (pickle), e `joblib.load` executa código do arquivo. Por isso o pacote só pode vir do nosso remote DVC no DagsHub, que passa a fazer parte da cadeia de confiança: quem tem escrita nele consegue rodar código nos `agents`. Nunca carregar um pacote de outra origem.
- Se der no-go, o PR da #52 é mergeado mesmo assim, com os experimentos registrados, e o time decide antes da #53.
