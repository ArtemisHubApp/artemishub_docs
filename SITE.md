# Site da documentação (MkDocs Material)

Endereço configurado para publicação no GitHub Pages: <https://artemishubapp.github.io/artemishub_docs/>

## Publicar (uma vez)

1. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Faça push na `main`. O workflow `.github/workflows/docs.yml` constrói e publica o site.

A documentação original em `docs/01-definicoes/` foi preservada. A navegação usa as novas seções do site.

## Visualizar localmente no PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m mkdocs serve --dev-addr 127.0.0.1:8000
.\.venv\Scripts\python.exe -m mkdocs build --strict
```

Acesse <http://127.0.0.1:8000/artemishub_docs/>.

## Onde mexer

| O quê | Onde |
|---|---|
| Cores, fontes e tokens da identidade visual | `docs/assets/stylesheets/artemis.css` (seção 1) |
| Logo, emblema e favicon | `docs/assets/images/brand/` (PNGs gerados da logo oficial) |
| Landing page | `overrides/home.html` |
| Menu e plugins | `mkdocs.yml` |
| Termos com dica ao passar o mouse | `docs/includes/abbreviations.md` |

## Identidade visual

Paleta extraída da logo oficial: creme `#f5f2e9`, ameixa `#53063a`, carmim `#a60c0b` e rosa `#e9cfd9`.

O tema escuro (`slate`) segue o modo noturno do app: fundos e superfícies só em preto e cinza neutros (a exceção é o brilho ameixa atrás do emblema, no hero da home), rosa da marca só nos acentos, vermelho só em botões, sem coral.

| Token | Cor | Uso no tema escuro |
|---|---|---|
| `--art-dark-bg` | `#121214` | fundo da página |
| `--art-dark-bar` | `#18181b` | cabeçalho, abas, rodapé |
| `--art-dark-surface` | `#1e1e22` | cartões, tabelas, números |
| `--art-dark-surface-2` | `#2a2a30` | código, busca, superfície elevada |
| `--art-dark-text` | `#f4f2f3` | texto principal e títulos |
| `--art-dark-text-2` | `#b4b0b6` | texto secundário |
| `--art-dark-line` | `#2e2e34` | linhas divisórias |
| `--art-dark-border` | `#8c8892` | borda de componentes interativos |
| `--art-dark-link` | `#f2c2d2` | links, aba ativa, eyebrow, kicker, timeline |
| `--art-dark-bubble` | `#3b1530` | balão da Artemis e fundo dos ícones dos cards (ícone em `#e9cfd9`) |

Botão principal no escuro: fundo carmim `#a60c0b` e texto creme `#f5f2e9`. Nas versões `-dark`, o emblema é creme com flecha e estrela em carmim `#a60c0b`, e o wordmark tem "artemis" em carmim e "• HUB" em creme, como na versão clara (nada de coral). A cor da barra do navegador (`theme-color`) acompanha o tema escolhido: `#f5f2e9` no claro e `#121214` no escuro (`artemis.js`). Hovers usam sombra neutra no escuro e sombra ameixa no claro. O texto passa de 4,5:1 (WCAG AA) em todas as combinações.

Os tokens ficam na seção 1 de `docs/assets/stylesheets/artemis.css`. Os emblemas e wordmarks em `docs/assets/images/brand/` foram gerados a partir da imagem da logo (fundo transparente, versões clara e escura).
