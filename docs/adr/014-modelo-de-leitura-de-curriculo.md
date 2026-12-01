---
origem: "Teste comparativo do leitor de currículo (artemishub_agents#72, #74 e #75)"
---

# ADR-014: modelo de leitura de currículo

- **Status:** proposto (aguardando aprovação do time)
- **Data:** 01/12/2026
- **Issues:** [artemishub_agents#14](https://github.com/ArtemisHubApp/artemishub_agents/issues/14), [artemishub_agents#75](https://github.com/ArtemisHubApp/artemishub_agents/issues/75)

## Contexto

A usuária pode enviar o currículo em PDF ou foto. PDF com texto é extraído direto (PyMuPDF); PDF escaneado e foto precisam de um modelo de leitura. Restrições do [ADR-012](012-implantacao-e-pipelines-de-dados.md): o arquivo não sai da nossa infraestrutura, o leitor roda **só em CPU**, em até 2 vCPU e 4 GiB, sem internet, com licença permissiva. O critério sugerido no desenho do currículo é p95 de até 10 s por página e memória de até 2 GiB.

## Decisão

Usar o **Tesseract 5 em português**, depois de um pré-processamento que acha a folha, endireita a perspectiva e tira a sombra. O modelo fica atrás da porta `ModeloDeLeitura`, para ser trocado sem mudar o resto do serviço.

## Comparação

**10 currículos fictícios**, fotos simuladas, CPU de 2 núcleos ([avaliação](https://github.com/ArtemisHubApp/artemishub_agents/tree/staging/avaliacao/leitor)). CER é o erro por caractere.

| Motor | CER escaneado | CER foto boa | CER foto ruim | p95 por página | Memória |
|---|---|---|---|---|---|
| **Tesseract + pré-processamento** | 8,1% | 9,0% | 12,8% | 1,1 s | 262 MB¹ |
| Tesseract puro | 8,1% | 18,5% | 46,6% | 1,4 s | 245 MB¹ |
| docTR + pré-processamento | 10,0% | 11,7% | 12,4% | 4,0 s | 1,8 GB |
| docTR | 10,0% | 11,4% | 13,7% | 3,8 s | 1,9 GB |
| RapidOCR (pacote padrão) | 26,5% | 27,3% | 21,8% | 1,9 s | 884 MB |

¹ Medição sem o processo do próprio Tesseract, portanto subestimada.

**Modelos de visão e linguagem**, em uma amostra de **um só currículo** (escaneado, foto boa e foto ruim), Docker em Mac ARM com 2 CPUs e 4 GiB:

| Modelo | Tempo por página | CER | Texto inventado | Memória |
|---|---|---|---|---|
| Florence-2-base | ~15 s | 19 a 37% | 5 a 19% | 1,3 GB |
| GLM-OCR (GGUF Q8) | ~315 s | 0,3 a 0,5% | nenhum | 3,6 GB |
| PaddleOCR-VL-1.5 (GGUF) | ~810 s | 0% | nenhum | 2,8 GB |

Na mesma amostra, o Tesseract teve CER de 1,7%, 1,8% e 8,7%, em menos de 1 s por página. Com a GPU de um Mac (Apple M4), o GLM-OCR levou de 27 a 41 s por página, com o mesmo erro. Quase todo o tempo é o processamento da imagem. **Nenhum modelo de visão atende o critério.**

## Alternativas

- **docTR:** erro parecido na foto ruim, com cerca de sete vezes a memória publicada e mais lento.
- **RapidOCR:** o modelo padrão do pacote não lê bem o português.
- **GLM-OCR ou PaddleOCR-VL:** muito mais precisos na amostra, principalmente na foto ruim, mas lentos demais sem GPU. Ficam como opção se o projeto passar a ter GPU, com um teste nos 10 currículos antes.
- **Serviço externo ou LLM multimodal:** descartado no desenho, porque a imagem com dados pessoais sairia da nossa infraestrutura antes da máscara.

## Consequências

- O container é leve e roda na cota prevista.
- A foto ruim continua com erro perceptível: a **conferência do texto pela usuária** é parte necessária do fluxo.
- Duas colunas saem com as linhas intercaladas.
- Cada réplica do leitor lê um currículo por vez; atender mais gente exige mais réplicas ([artemishub_backend#6](https://github.com/ArtemisHubApp/artemishub_backend/issues/6)).
- **Limites do teste:** fotos simuladas, sem foto real de celular; a amostra dos modelos de visão é pequena demais para generalizar.
