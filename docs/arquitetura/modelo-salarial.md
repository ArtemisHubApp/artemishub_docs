---
origem: "Arquitetura multiagente do Artemis (Challenge 2) · seção Modelo salarial"
codigo: "github.com/ArtemisHubApp/artemishub_agents"
---

# Modelo salarial

Esta página descreve o modelo salarial do Artemis, implementado no `artemishub_agents` (issue #4, em três partes: #51, #52 e #53). A decisão técnica está no [ADR-018](../adr/018-modelo-salarial.md). O código está em [artemishub_agents#102](https://github.com/ArtemisHubApp/artemishub_agents/pull/102) (modelo) e [artemishub_agents#105](https://github.com/ArtemisHubApp/artemishub_agents/pull/105) (integração no agente salarial). Para as estatísticas agregadas da RAIS, veja a [consulta salarial](consulta-salarial.md).

O modelo é uma regressão treinada na RAIS STEM 2025. O problema é que o salário histórico já carrega a diferença de gênero e raça. Um modelo treinado nele, do jeito que ele é, aprende a pagar menos às mulheres. Tirar sexo e raça das variáveis não resolve: a diferença continua chegando ao modelo pela ocupação, pelo setor e pela jornada, só que sem aparecer.

Por isso, sexo e raça entram no treino para separar o efeito deles do efeito do perfil, e fixá-los num grupo de referência na hora de prever. É a lógica da decomposição de Oaxaca-Blinder, usada na economia do trabalho para medir diferença salarial.

```text
log(salário_hora) = f(CBO, UF, escolaridade, tempo_emprego, setor, porte) + g(sexo, raça | perfil) + ε

faixa_mercado    = quantis de f + g(sexo e raça reais)    → o que mulheres com esse perfil recebem hoje
faixa_referência = quantis de f + g(grupo de referência)  → o que o mercado paga ao grupo de referência com o mesmo perfil
diferença        = faixa_referência − faixa_mercado       → diferença por CBO e UF, não só a média nacional
```

!!! example "Exemplo real · Analista de desenvolvimento de sistemas · DF · superior completo · 2 anos de experiência · R$ mil por mês (base 40 h, set/2026)"
    | Faixa | P25 | P50 | P75 |
    |---|---|---|---|
    | Referência: homens brancos com o mesmo perfil | 4,0 | 6,0 | 8,3 |
    | Mercado: mulheres com o mesmo perfil | 3,6 | 5,4 | 7,6 |

    A referência passa o mercado em **11,5%** no meio da faixa. Com 10 anos de experiência, a diferença sobe para **15,8%**. Saída de `estimar_faixa` em 03/12/2026, com a RAIS 2025 corrigida pelo IPCA.

## Decisões

<div class="grid cards" markdown>

-   **Sexo e raça da usuária não mudam a estimativa**

    Na previsão, os dois ficam fixos no grupo de referência para todas. Eles servem só para retirar o efeito da discriminação, nunca para dizer quanto ela vale, como pede o RNF-14.

-   **Salário por hora, não por mês**

    Mais mulheres têm jornada parcial. Sem dividir pelas horas contratadas, o modelo confunde "trabalha menos horas" com "ganha menos pela mesma função". A tela converte de volta para 40 h.

-   **Faixa calibrada, não número único**

    Regressão por quantis (HistGradientBoosting do scikit-learn, P10 a P90; ver [ADR-018](../adr/018-modelo-salarial.md)) e conformal prediction para garantir a cobertura de 80% do PDR. Calibrando separado por sexo × raça, a cobertura fica igual entre os grupos, o que atende a meta de no máximo 5 pontos percentuais de diferença no erro.

-   **Avaliar no modo factual**

    MAE, MAPE, cobertura e equidade do erro são medidos prevendo com o sexo e a raça verdadeiros, contra o baseline de mediana por CBO e UF. A faixa de referência é derivada e "erra para cima" com mulheres de propósito, então não entra nessas métricas.

-   **Grupo de referência: homens brancos**

    Decisão do grupo em 03/12/2026, a partir da RAIS 2025: com o mesmo perfil, homens pardos ganham 4,6% e pretos 6,1% menos que os brancos, e mulheres de 6,7% (amarelas) a 14,6% (pretas) menos. Homens amarelos ganham 1,6% a mais, mas são 41 vezes menos; o homem branco é o maior grupo e está praticamente empatado com o topo. A escolha fica em `config/modelo_salarial.toml`.

-   **A referência é um piso**

    Parte da desigualdade fica "explicada" pelo próprio perfil, porque mulheres são enquadradas em CBOs e níveis mais baixos para o mesmo trabalho. A tela deve dizer que a diferença mostrada é conservadora (RNF-13 e RNF-15).

</div>

!!! note "O que a usuária vê"
    A tela mostra a faixa de referência como **faixa para negociar**. A faixa de mercado, a diferença e a diferença bruta por raça ficam em "ver detalhes" (decisão do grupo em 03/12/2026), para informar sem desmotivar. Como a raça da usuária não é perguntada, a faixa de mercado é a das mulheres de todas as raças, e a diferença por raça aparece à parte, agregada por família da CBO e região.

## Como foi feito

1. **Preparo (#51):** RAIS STEM 2025 (2,48 milhões de vínculos), sem jornada abaixo de 10 h, jornada ausente preenchida com a típica da CBO × UF do treino, salário por hora e experiência potencial (idade − anos de estudo − 6). Divisão 70/10/20 dentro de 2025: **não há validação por ano**, porque só existe a RAIS 2025.
2. **Modelo (#52):** regressão quantílica com o HistGradientBoosting do scikit-learn (P10 a P90) e calibração conformal por sexo × raça. Escolhido depois de comparar cerca de 35 famílias de modelos com o LazyPredict.
3. **Resultado:** erro médio de R$ 2.516 contra R$ 3.607 do baseline (mediana da CBO × UF), **30,2% menor**; a faixa de 80% acerta 79,8% no teste. O erro de mulheres pretas caiu de 72,2% para 35,8% do salário.
4. **Experimentos** no MLflow (parâmetros, métricas por grupo, margens da calibração e versão dos dados pelo md5 do DVC).
5. **Ferramenta (#53):** `estimar_faixa(cbo, uf, escolaridade, experiencia_anos, horas_semanais, ...)`, sem sexo, raça ou idade. Devolve as duas faixas (P25–P75), a diferença, a diferença bruta por raça, o mês do IPCA, a fonte e os avisos. O agente Salarial só explica esses números (integração na #54).

6. **Publicação:** o pacote treinado vai para o DVC no DagsHub (`models/faixa_salarial_<ano>.dvc`), como a RAIS, e o ano do treino fica gravado nele. O `joblib.load` executa código do arquivo, então o pacote só pode vir desse remote (ver [ADR-018](../adr/018-modelo-salarial.md)).
7. **No agente (#54):** jornada, experiência e escolaridade são lidas da pergunta, e a faixa para negociar entra na resposta ao lado dos números da RAIS por sexo. Sem o pacote, o agente responde só com a RAIS.

Os valores saem corrigidos pelo IPCA do mês de referência (tabela 1737 do SIDRA/IBGE) sobre a média do ano da RAIS. A faixa é mensal, na base de 40 h e depende do perfil; a RAIS agregada da tela Salários & Mercado é bruta, por família da CBO e UF. A saída da `estimar_faixa` informa a base (horas, mês dos preços, ano dos dados e fonte) para a tela não misturar as duas.

Detalhes, tabelas e comandos: [`docs/modelo_salarial.md`](https://github.com/ArtemisHubApp/artemishub_agents/blob/staging/docs/modelo_salarial.md) no `artemishub_agents`.

O agente de Análise já usa `src.salarios.consultar` do `artemishub_agents` para consultar medianas, P25 e P75 por família da CBO × UF × sexo da RAIS STEM 2025, com recortes de pelo menos 30 vínculos.

## Referências

- Oaxaca, R. (1973). *Male-Female Wage Differentials in Urban Labor Markets.*
- Blinder, A. (1973). *Wage Discrimination: Reduced Form and Structural Estimates.*
- Romano, Y., Patterson, E. e Candès, E. (2019). *Conformalized Quantile Regression.*
- [Fairlearn](https://fairlearn.org)
