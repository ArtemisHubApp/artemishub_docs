---
origem: "Grupo 11 - Second Challenge - RAG (Relatório de Projeto, Semana 2) · seção Como reproduzir"
codigo: "github.com/ArtemisHubApp/artemishub_rag"
---

# Como reproduzir

Com **Python 3.11 a 3.13** e **uv**, os comandos abaixo reconstroem a base, o índice, as métricas e a demonstração. Os embeddings rodam localmente; só a geração precisa de `LLM_API_KEY`, `LLM_BASE_URL` e `LLM_MODEL=gemini-3.5-flash-lite` no arquivo `.env`.

```bash title="Passo a passo"
git clone https://github.com/ArtemisHubApp/artemishub_rag.git && cd artemishub_rag
uv sync --dev && cp .env.example .env
uv run python -m artemis_rag.pipeline
uv run python -m artemis_rag.eda
uv run python -m artemis_rag.evaluate
uv run python -m artemis_rag.demo
```

| Comando | O que faz | Veja |
|---|---|---|
| `artemis_rag.pipeline` | coleta, valida, gera chunks e publica o índice | [Pipeline](../rag/pipeline.md) |
| `artemis_rag.eda` | perfil das fontes e alertas de qualidade | [Pipeline](../rag/pipeline.md) |
| `artemis_rag.evaluate` | métricas de recuperação por página | [Avaliação](../avaliacao/index.md) |
| `artemis_rag.demo` | executa as cinco perguntas da demonstração | [Demonstração](../rag/demonstracao.md) |

## Protótipo multiagente

Com Git, Python 3.12 ou superior e uv, clone o repositório dos agentes ao lado do clone do RAG e rode, a partir de `artemishub_agents`:

```bash
uv run python -m src.agentes.demo
uv run python -m src.agentes.chat
```

A demonstração executa uma pergunta de exemplo e mostra as etapas do grafo. O chat aceita perguntas no terminal. Para testar perguntas sobre direitos, prepare o índice do RAG com o comando de pipeline acima. Se o RAG estiver em outro diretório, aponte `ARTEMIS_RAG_DIR` para ele, ou `ARTEMIS_RAG_INDEX_DIR` direto para o índice. Para usar a síntese gerada pelo modelo, configure as variáveis do LLM e as chaves do Langfuse, de onde vem o prompt. Sem uma delas, o protótipo usa um rascunho padrão.

Confira a UF e a família ocupacional usadas nas estatísticas salariais e abra as fontes citadas nas respostas sobre direitos. Se o protótipo se abstiver, o texto não mostra o motivo: veja-o no passo a passo (`/passos` no chat) antes de reformular a pergunta. Veja o [fluxo multiagente](../arquitetura/multiagentes.md) e os [limites dos dados salariais](../arquitetura/consulta-salarial.md#como-interpretar).

## Sistema completo na sua máquina

Para ver o sistema inteiro funcionando, sem conta de nuvem e só com o Docker, use o compose do [orquestrador](https://github.com/ArtemisHubApp/artemishub_orchestration): `python scripts/demo.py`. Ele sobe o frontend, o backend, os agentes, o leitor de currículo, o índice do RAG e o banco, e a interface fica em `http://localhost:5173`.

- O primeiro start leva vários minutos e precisa de internet (imagens, dependências, modelo do RAG e fontes oficiais).
- Sem as chaves do LLM e do Langfuse, salário e direitos funcionam com o rascunho padrão e a análise de currículo avisa que não consegue analisar.
- É o plano B da apresentação. A implantação na nuvem é outra coisa e ainda não existe ([ADR-012](../adr/012-implantacao-e-pipelines-de-dados.md)).
- Testado no macOS com processador ARM; Windows e Linux ainda não foram testados.

!!! info "Integração contínua"
    O CI roda **Ruff** e **pytest** em Python 3.11, 3.12 e 3.13 a cada push.
