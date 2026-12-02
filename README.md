# Atas CRP-05 · dados abertos

Site estático para consultar as atas do Conselho Regional de Psicologia do Rio de Janeiro (CRP-05):
busca no texto das atas e dos PDFs, deliberações sobre processos éticos (parecer, decisão, dispositivos
citados, penalidades, presentes e impedidos), processos com linha do tempo, comissões e pessoas.

**Site:** https://fabric-io-rodrigues.github.io/CRP-Atas/

## Como funciona

- Não há servidor: a base SQLite (`atas.db`) é baixada uma vez (≈ 4 MB compactada) e consultada no navegador
  com o [SQLite oficial em WebAssembly](https://sqlite.org/wasm), inclusive a busca de texto completo (FTS5).
- Funciona como aplicativo (PWA): pode ser instalado no celular e funciona offline depois da primeira visita.
- "Acompanhar um processo" guarda o número ou o SEI apenas no `localStorage` do navegador de quem usa.

## Dados

A base é publicada como **release** deste repositório (arquivo `atas.db.gz`). A cada push no `master` ou
disparo manual, o GitHub Actions (`.github/workflows/pages.yml`) baixa a base da última release, gera
`dados/meta.json` e publica o site no GitHub Pages. O repositório guarda só o código do site.

Fonte: atas publicadas no Portal da Transparência do CRP-05. A extração é literal: cada item guarda o
trecho da ata de onde saiu e só entra na base se esse trecho confere com o texto da ata. PDFs escaneados
foram transcritos literalmente, marcando o que não se lê como `[ilegível]`. Nada aqui substitui os
documentos oficiais.

## Publicar (uma vez)

1. Em *Settings › Pages*, escolha **Source: GitHub Actions**.
2. Crie uma release com o arquivo `atas.db.gz` anexado e dispare o workflow `pages.yml` no `master`
   (o script de publicação da base faz os dois).

## Rodar localmente

Coloque `atas.db.gz` em `dados/`, gere o `meta.json` e sirva a pasta:

```
python3 .github/scripts/meta.py dados/atas.db.gz local > dados/meta.json
python3 -m http.server 8000
```

## Licenças

SQLite: domínio público (pacote `@sqlite.org/sqlite-wasm`, Apache-2.0). Fontes IBM Plex: SIL Open Font License 1.1 (`fonts/OFL.txt`).
