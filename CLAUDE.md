# CRP-Atas — site estático (repositório público)

Site de dados abertos das atas do CRP-05 (RJ). Sem servidor: o SQLite oficial em WebAssembly
(`vendor/sqlite-wasm`, 3.46.1, com FTS5) abre `dados/atas.db.gz` no navegador. Idioma: português.

- `index.html` (moldura), `css/app.css` (tokens claro/escuro; IBM Plex local em `fonts/`),
  `js/app.js` (rotas `#/…` e telas: início, atas, ata, processos, processo, comissões, pessoas, sobre),
  `js/dados.js` (abertura da base com cache e todas as consultas), `js/ui.js` (componentes, gráfico SVG,
  paginação horizontal do celular), `sw.js` (PWA offline; `__VERSAO__` trocado na publicação).
- `dados/` não vai para o git: vem da última release (`atas.db.gz`) pelo workflow `pages.yml` (push ou disparo manual no master),
  que também gera `dados/meta.json` com `.github/scripts/meta.py`. Branch `master`; tags de release `base-*`.
- Teste local: copie `atas.db.gz` para `dados/`, rode `python3 .github/scripts/meta.py dados/atas.db.gz local > dados/meta.json`
  e `python -m http.server`.
- Regras: no celular (≤ 760 px) não pode haver rolagem vertical; "acompanhar processo" fica só no localStorage
  (nada de processo específico no código); base e site andam juntos (sem compatibilidade com bases antigas; publicar a base antes do site);
  textos de normas são literais e resumos aparecem como "resumo editorial, não oficial".
- Tabelas de normas: `norma`, `norma_dispositivo` (texto, titulo, resumo), e em `evento_dispositivo`
  as colunas `norma_id`, `dispositivo_id`, `vinculo`.
- Dispositivo citado: `titulo` com a referência em letra pequena; sem `titulo` (norma sem texto), só a referência.
