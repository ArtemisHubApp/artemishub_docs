# ADR-016 e páginas do onboarding: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** registrar a decisão do perfil estruturado e dos dados de impacto (ADR-016) e atualizar as páginas do site que descrevem o backend e o frontend.

**Architecture:** só documentação MkDocs; publica pela `main` depois do release.

**Tech Stack:** MkDocs (`pip install -r requirements.txt`, `mkdocs build --strict`).

**Spec:** `artemishub_frontend/docs/superpowers/specs/2026-12-03-onboarding-design.md` e `artemishub_backend/docs/superpowers/specs/2026-12-03-perfil-e-dados-de-impacto-design.md`. Issue: #86.

## Global Constraints

- Formato do ADR-002 (contexto, decisão, comparação/alternativas, consequências, fontes), status "proposto" até a aprovação no PR; ao aprovar, "aceito" no arquivo e na tabela, no mesmo PR.
- O ADR não fecha retenção nem texto final do consentimento: remete à #51.
- Sem dado pessoal real em exemplos.

## Review Focus

1. O ADR precisa dizer quem pode consultar os dados de impacto agregados e com qual mínimo por grupo (5), senão o "só agregado" fica sem regra. Conferido na Task 1.
2. Menores de idade na tela extra: o ADR registra que a opção "Menos de 18" existe e que a #51 decide se adolescentes podem compartilhar. Conferido na Task 1.

---

### Task 1: ADR-016

**Files:**
- Create: `docs/adr/016-perfil-e-dados-de-impacto.md`
- Modify: `docs/adr/index.md` (linha nova na tabela), `mkdocs.yml` (`- ADR-016 Perfil e dados de impacto: adr/016-perfil-e-dados-de-impacto.md` depois do ADR-015; `superpowers/` em `exclude_docs`, para este plano não virar página do site)

- [ ] **Step 1: escrever o ADR**, título "ADR-016: perfil estruturado da usuária e dados de impacto separados, com consentimento próprio". Conteúdo:
  - **Contexto:** onboarding (frontend#23), backend#40 (perfil fechado, sem sexo, raça ou origem), RNF-14 e o relatório de vieses, art. 11 da LGPD, #51 aberta.
  - **Decisão:** (1) perfil em `perfis`, colunas tipadas com `CHECK`, dono único no backend, a lista de campos e códigos (link para o desenho do backend), `onboarding` que nunca regride; (2) dados de impacto em `dados_de_impacto`, opcionais, com consentimento específico versionado, nunca enviados aos agents, a logs ou ao Langfuse, nunca usados em recomendação; apagar = retirar o consentimento; consulta só agregada, por integrante da equipe, com pelo menos 5 pessoas por grupo mostrado; (3) a faixa "Menos de 18" existe e a #51 decide se adolescentes podem compartilhar.
  - **Alternativas:** perfil em `jsonb`; dados de impacto como colunas do perfil; não coletar dados de impacto; rota de onboarding separada. Uma linha de por que cada uma perdeu.
  - **Consequências:** migração a cada campo novo; a segunda entrega da #40 manda o perfil aos agents sem os dados de impacto; o texto do consentimento muda com a #51 (versão sobe e quem já compartilhou continua valendo com a versão antiga, sem precisar autorizar de novo, a menos que a #51 decida outra coisa).
  - **Fontes:** issues e PRs.
- [ ] **Step 2:** linha na tabela do `index.md` ("Perfil estruturado e dados de impacto separados, com consentimento próprio", "proposto") e entrada no `nav`.
- [ ] **Step 3:** `mkdocs build --strict` → sem aviso.
- [ ] **Step 4: commit** — `docs: ADR-016 do perfil e dos dados de impacto (#86)`.

### Task 2: páginas de arquitetura

**Files:**
- Modify: `docs/arquitetura/backend.md` (seção nova "Perfil e dados de impacto" depois de "Currículo"; linhas novas em "Rotas" e em "Dados"; uma linha em "Privacidade"), `docs/arquitetura/frontend.md` (linha de `/boas-vindas` em "Telas"; seção "Onboarding" depois de "Currículo no chat", com o fluxo, a retomada pelo Início, Minha conta e o celular)

- [ ] **Step 1:** escrever as seções, curtas, com link para os desenhos nos repos e para o ADR-016.
- [ ] **Step 2:** `mkdocs build --strict` → sem aviso.
- [ ] **Step 3: commit** — `docs: onboarding e perfil nas páginas de arquitetura (#86)`.
- [ ] **Step 4:** PR para `staging`, título `docs: ADR do perfil e dos dados de impacto do onboarding`, `Closes #86`, citando os PRs do backend#42 e do frontend#23 (e eles citam este).
