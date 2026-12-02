// Atas CRP-05 — aplicação (roteador e telas)
import * as D from "./dados.js";
import {
  $, $$, esc, fmtData, fmtN, MESES, MESES_LONGOS, RESULTADO, ORDEM_RES, resInfo, TIPO_EV, PEN, ACAO, PAPEL,
  etqRes, etq, ICONES, destacar, marcarSnippet, barrasEmpilhadas, paginacao, montarPaginador, paginador, celular, esconderDica,
} from "./ui.js";

const REPO = "https://github.com/fabric-io-rodrigues/CRP-Atas";
const vista = () => $("#vista");
let ultimaAta = null;

/* ================================================================ preferências */
const guardar = {
  ler(k, padrao) { try { const v = localStorage.getItem("crp-atas:" + k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } },
  gravar(k, v) { try { localStorage.setItem("crp-atas:" + k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível */ } },
};
const seguidos = () => guardar.ler("seguidos", []);
const gravarSeguidos = (l) => guardar.gravar("seguidos", l);
function seguir(item) {
  const l = seguidos();
  const st = D.statusSeguido(item);
  item.id = item.id || `s${Date.now()}`;
  item.visto = { eventos: st.n_eventos, mencoes: st.n_mencoes };
  l.push(item);
  gravarSeguidos(l);
}
function deixarDeSeguir(id) { gravarSeguidos(seguidos().filter((s) => s.id !== id)); }
function marcarVisto(id) {
  const l = seguidos(); const s = l.find((x) => x.id === id); if (!s) return;
  const st = D.statusSeguido(s); s.visto = { eventos: st.n_eventos, mencoes: st.n_mencoes }; gravarSeguidos(l);
}
const seguidoDoProcesso = (chaveProc) => seguidos().find((s) => s.processo === chaveProc);

/* ================================================================ roteador */
function lerHash() {
  const h = location.hash.replace(/^#\/?/, "") || "inicio";
  const [rota, qs] = h.split("?");
  return { rota: rota || "inicio", p: Object.fromEntries(new URLSearchParams(qs || "")) };
}
export function ir(rota, p = {}) {
  const u = new URLSearchParams();
  Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "" && v !== false) u.set(k, v); });
  location.hash = `#/${rota}${[...u].length ? "?" + u : ""}`;
}
const ROTAS = {};
const SECAO = { ata: "atas", processo: "processos", comissao: "comissoes", pessoa: "pessoas" };
async function rotear() {
  const { rota, p } = lerHash();
  const sec = SECAO[rota] || rota;
  $$("[data-sec]").forEach((a) => a.classList.toggle("ativo", a.dataset.sec === sec));
  if (rota !== "atas") $("#busca-topo input").value = "";
  esconderDica();
  const f = ROTAS[rota] || ROTAS.inicio;
  try { f(p); } catch (e) { console.error(e); vista().innerHTML = `<div class="cartao vazio">Erro: ${esc(e.message)}</div>`; }
  document.title = (document.querySelector("#vista h1")?.textContent?.trim() || "Atas CRP-05") + (rota === "inicio" ? "" : " · Atas CRP-05");
  window.scrollTo(0, 0);
  montarPaginador($("#visor"), vista(), $("#paginas"));
}

/* ================================================================ componentes */
const dicaDispositivo = (d) => [d.titulo ? d.ref : "", d.resumo ? `${d.resumo} (resumo editorial, não oficial)` : "", d.trecho ? `Na ata: "${d.trecho}"` : ""].filter(Boolean).join("\n\n");
function cartaoEvento(e, { naAta = false, naLinha = false, borda = true } = {}) {
  const proc = [e.rotulo_processo, e.numero_interno ? "nº " + e.numero_interno : ""].filter(Boolean).join(" ") || "Processo (sem número no texto)";
  const disp = e.dispositivos.map((d) => `<a class="etq acento disp" href="#/processos?disp=${encodeURIComponent(d.chave)}&dispr=${encodeURIComponent(d.nome)}" title="${esc(dicaDispositivo(d))}">${d.titulo ? `${esc(d.titulo)} <span class="ref">${esc(d.ref)}</span>` : esc(d.ref)}</a>`).join("");
  const pens = e.penalidades.map((p) => etq(`${PEN[p.tipo] || p.tipo}${p.anuidades ? ` · ${p.anuidades} anuidade(s)` : ""}${p.dias ? ` · ${p.dias} dias` : ""}`)).join("");
  const pessoas = (l) => l.map((p) => `<a href="#/pessoa?k=${encodeURIComponent(p.chave)}">${esc(p.nome)}</a>`).join(", ");
  const cor = resInfo(e.resultado).cor;
  return `<article class="evento ${borda ? "borda" : ""}" style="--cor:${cor}">
    <div class="topo-ev">
      ${naLinha ? "" : `<span class="mono">${fmtData(e.data)}</span>`}
      ${naAta ? "" : `<a href="#/ata?id=${e.ata_id}">${esc(e.ata_titulo || "ata")}</a>`}
      <span style="flex:1"></span>${etq(TIPO_EV[e.tipo_evento] || e.tipo_evento)} ${etqRes(e.resultado)}
    </div>
    ${naLinha ? "" : `<div class="proc"><a href="#/processo?k=${encodeURIComponent(e.processo)}">${esc(proc)}</a>${e.sei ? ` <span class="sei">SEI ${esc(e.sei)}</span>` : ""}</div>`}
    ${e.vinculo ? `<div class="nota" style="margin:0">Ligado ao processo pelo ${esc(e.vinculo)}: este item não cita o SEI.</div>` : ""}
    <dl>
      ${e.numeracao_anterior ? `<dt>Numeração anterior</dt><dd>${esc(e.numeracao_anterior)}</dd>` : ""}
      ${e.parecer ? `<dt>Parecer</dt><dd>${esc(e.parecer)}</dd>` : ""}
      ${e.decisao ? `<dt>Decisão</dt><dd>${esc(e.decisao)}</dd>` : ""}
      ${disp ? `<dt>Dispositivos</dt><dd class="etqs">${disp}</dd>` : ""}
      ${pens ? `<dt>Penalidade</dt><dd class="etqs">${pens}</dd>` : ""}
      ${e.impedidos.length ? `<dt>Impedidos</dt><dd>${pessoas(e.impedidos)}</dd>` : ""}
      ${e.votacao || e.voto_contrario_ao_parecer ? `<dt>Votação</dt><dd>${esc(e.votacao === "maioria" ? "Maioria" : e.votacao ? "Unanimidade" : "")}${e.voto_contrario_ao_parecer ? `${e.votacao ? " · " : ""}voto contrário ao parecer` : ""}</dd>` : ""}
    </dl>
    ${e.presentes.length ? `<details><summary>Presentes na apreciação (${e.presentes.length})</summary><p class="peq" style="margin:6px 0 0">${pessoas(e.presentes)}</p></details>` : ""}
    <details><summary>Trecho literal da ata (${esc(e.fonte === "integra" ? "página da ata" : e.fonte || "")})</summary><blockquote class="literal">${esc(e.trecho)}</blockquote></details>
  </article>`;
}

function listaMovimentos(movs, { comissao = true, pessoa = true } = {}) {
  if (!movs.length) return `<div class="vazio">Nenhum movimento registrado.</div>`;
  return `<div class="lista">${movs.map((m) => `<div class="item" style="grid-template-columns: 96px 1fr">
      <a class="mono peq" href="#/ata?id=${m.ata_id}">${fmtData(m.data)}</a>
      <div>
        <div><b style="font-weight:600">${esc(ACAO[m.acao] || m.acao || "—")}</b>
          ${pessoa ? (m.pessoa ? ` · <a href="#/pessoa?k=${encodeURIComponent(m.pessoa_chave)}">${esc(m.pessoa)}</a>` : "") : ""}
          ${comissao ? ` · <a href="#/comissao?k=${encodeURIComponent(m.comissao_chave)}">${esc(m.comissao)}</a>` : ""}</div>
        <div class="etqs" style="margin-top:4px">${pessoa && m.crp ? etq(m.crp) : ""}${m.papel ? etq(PAPEL[m.papel] || m.papel) : ""}${m.portaria ? etq("Portaria " + m.portaria.replace(/^portaria\s*/i, "")) : ""}${m.deliberacao ? etq(m.deliberacao) : ""}</div>
        <details style="margin-top:4px"><summary>trecho literal</summary><blockquote class="literal">${esc(m.trecho)}</blockquote></details>
      </div></div>`).join("")}</div>`;
}

const iconeMarcador = ICONES.marcador;

/* ================================================================ Início */
ROTAS.inicio = () => {
  const r = D.resumo(), t = r.totais;
  const segs = seguidos();
  const cartaoSeguido = (s) => {
    const st = D.statusSeguido(s);
    const novo = st.n_eventos > (s.visto?.eventos || 0) || st.n_mencoes > (s.visto?.mencoes || 0);
    const nome = s.apelido || [s.tipo ? D.ROTULO_FAMILIA[s.tipo] : "", s.numero].filter(Boolean).join(" ") || s.sei;
    const destino = st.processos[0] ? `#/processo?k=${encodeURIComponent(st.processos[0])}&s=${s.id}` : `#/atas?q=${encodeURIComponent(s.sei ? `"${s.sei}"` : s.numero)}&s=${s.id}`;
    const status = st.ultimo
      ? `${novo ? "Nova deliberação" : "Última"} em ${fmtData(st.ultimo.data)}: ${resInfo(st.ultimo.resultado).rot.toLowerCase()}`
      : st.n_mencoes ? `Citado em ${st.n_mencoes} ata(s), sem deliberação extraída` : `Ainda não aparece nas atas (até ${fmtData(ultimaAta?.data)})`;
    return `<a class="seguido ${novo ? "novo" : ""}" href="${destino}">
      <span class="tit"><span>${esc(nome)}</span>${novo ? `<span class="selo">novidade</span>` : ""}</span>
      ${s.sei ? `<span class="sei">${esc(s.sei)}</span>` : ""}
      <span class="st">${esc(status)}</span></a>`;
  };
  const series = ORDEM_RES.map((k) => ({ id: k, rot: RESULTADO[k].rot, cor: RESULTADO[k].cor }));
  const anosFila = [...new Set(r.fila.flatMap((f) => Object.keys(f.anos)))].sort();
  const maxF = Math.max(1, ...r.fila.flatMap((f) => Object.values(f.anos)));
  const maxD = Math.max(1, ...r.dispositivos.map((d) => d.condenacoes));
  vista().innerHTML = `
  <div class="pilha">
    <section class="hero">
      <div class="hero-txt">
        <h1>Deliberações éticas do CRP-05, ata por ata</h1>
        <p>${fmtN(t.atas)} atas publicadas e ${fmtN(t.eventos)} deliberações sobre processos éticos extraídas desde 2019. Cada número leva ao trecho literal da ata de onde saiu.</p>
        <form class="busca" id="busca-hero" role="search">
          <label class="campo">${ICONES.busca}<span class="sr">Buscar nas atas</span>
            <input type="search" name="q" placeholder='Busque no texto das atas e PDFs: palavra, "frase exata", nº ou SEI'></label>
          <button class="btn prim" type="submit">Buscar</button>
        </form>
        <div class="sugestoes"><span>Experimente:</span>
          <a href="#/atas?q=desaforamento">desaforamento</a>
          <a href="#/atas?q=${encodeURIComponent('"abertura de processo ético"')}">"abertura de processo ético"</a>
          <a href="#/atas?q=${encodeURIComponent('"censura pública"')}">censura pública</a>
          <a href="#/processos?pen=suspensao">processos com suspensão</a>
        </div>
      </div>
      <aside class="cartao seguidos" aria-labelledby="t-seg">
        <div class="cab"><h2 id="t-seg" style="display:flex;gap:8px;align-items:center;color:var(--tinta)"><span style="color:var(--seguir)">${iconeMarcador(false)}</span>Processos que você acompanha</h2><span class="peq muted">neste navegador</span></div>
        ${segs.length ? segs.map(cartaoSeguido).join("") : `<p class="peq muted" style="margin:0">Nenhum ainda. Informe o número ou o SEI de um processo: quando ele aparecer numa ata nova, você vê aqui.</p>`}
        <button type="button" class="add-seguir" id="bt-seguir">${ICONES.mais} Acompanhar um processo (nº ou SEI)</button>
        <form class="form-seguir" id="form-seguir" hidden>
          <label>Número<input name="numero" placeholder="ex.: 53/2026" inputmode="text" autocomplete="off"></label>
          <label>Tipo<select name="tipo"><option value="">Qualquer</option><option value="repr">Representação</option><option value="inv">Processo Investigativo</option><option value="proc">Processo ético</option></select></label>
          <label class="largo">SEI (opcional)<input name="sei" placeholder="570500152.000000/2026-00" autocomplete="off"></label>
          <label class="largo">Apelido (opcional)<input name="apelido" placeholder="como você quer ver na lista" autocomplete="off"></label>
          <div class="largo" style="display:flex;gap:8px"><button class="btn prim peq" type="submit">Acompanhar</button><button class="btn peq" type="button" id="cancela-seguir">Cancelar</button></div>
          <p class="largo peq muted" style="margin:0" id="erro-seguir"></p>
        </form>
        <p class="peq muted" style="margin:0">Fica salvo só no seu navegador; nada é enviado.</p>
      </aside>
    </section>

    <section class="kpis" aria-label="Números da base">
      <a class="kpi" href="#/atas"><span class="r">Atas na base</span><span class="v">${fmtN(t.atas)}</span><span class="d">${fmtN(t.atas_2019)} desde 2019</span></a>
      <a class="kpi" href="#/processos"><span class="r">Deliberações extraídas</span><span class="v">${fmtN(t.eventos)}</span><span class="d">em ${fmtN(t.processos)} processos</span></a>
      <a class="kpi" href="#/processos?resultado=condenacao"><span class="r">Deliberações com penalidade</span><span class="v">${fmtN(t.com_penalidade)}</span><span class="d">${r.penalidades.map((p) => `${PEN[p.tipo] || p.tipo}: ${p.n}`).join(" · ")}</span></a>
      <a class="kpi" href="#/atas?transc=1"><span class="r">PDFs lidos</span><span class="v">${fmtN(t.documentos)}</span><span class="d">${t.docs_pdf} com texto · ${t.docs_agente} transcritos de imagem</span></a>
      <a class="kpi" href="#/comissoes"><span class="r">Comissões e órgãos</span><span class="v">${fmtN(t.comissoes)}</span><span class="d">${fmtN(t.movimentos)} instituições e destituições</span></a>
    </section>

    <section class="linha-flex">
      <div class="cartao col-larga" style="flex: 3 1 560px">
        <div class="cab"><h2>Deliberações por ano e resultado</h2><button class="link-btn" type="button" id="bt-tab-ano">ver tabela</button></div>
        <div class="legenda">${series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.rot)}</span>`).join("")}</div>
        <div class="grafico" id="g-ano"></div>
        <div class="tabela-wrap" id="t-ano" hidden><table><thead><tr><th>Ano</th>${series.map((s) => `<th class="n">${esc(RESULTADO[s.id].curto)}</th>`).join("")}<th class="n">Total</th></tr></thead><tbody>
          ${r.eventos_ano.map((a) => `<tr><td class="mono">${a.ano}</td>${series.map((s) => `<td class="n">${a[s.id] || 0}</td>`).join("")}<td class="n"><b>${series.reduce((n, s) => n + (a[s.id] || 0), 0)}</b></td></tr>`).join("")}</tbody></table></div>
        <p class="nota">Toque numa barra para ver os processos daquele ano e resultado. 2019 a 2021 vêm de atas escaneadas transcritas.</p>
      </div>
      <div class="cartao" style="flex: 2 1 400px; min-width: 0">
        <h2>Fila de pareceres</h2>
        <p class="sub">Ano do número do processo (colunas) × ano em que o parecer foi lido em plenária (linhas).</p>
        <div class="tabela-wrap"><div class="calor" style="grid-template-columns: 42px repeat(${anosFila.length}, minmax(26px, 1fr)); min-width: ${42 + anosFila.length * 29}px">
          <span class="cab-c"></span>${anosFila.map((a) => `<span class="cab-c">'${a.slice(2)}</span>`).join("")}
          ${r.fila.map((f) => `<span class="lin">${f.ano}</span>${anosFila.map((a) => {
            const n = f.anos[a] || 0;
            if (!n) return `<span style="background:var(--vazio);color:var(--vazio-txt)">·</span>`;
            const i = Math.min(6, Math.floor((n / maxF) * 6.99));
            return `<span title="${n} parecer(es) de processos de ${a} lidos em ${f.ano}" style="background:var(--seq-${i + 1});color:${i >= 3 ? "#FFFFFF" : "#0B0B0B"}">${n}</span>`;
          }).join("")}`).join("")}
        </div></div>
      </div>
    </section>

    <section class="linha-flex">
      <div class="cartao" style="flex: 2 1 400px; min-width: 0">
        <h2>Dispositivos mais citados em condenações</h2>
        <p class="sub">Código de Ética (Res. CFP 10/2005), salvo indicação. Toque para listar os processos.</p>
        <div class="barras-h">${r.dispositivos.map((d) => `<a class="barra-h" href="#/processos?disp=${encodeURIComponent(d.chave)}&dispr=${encodeURIComponent(d.nome)}" title="${esc([d.resumo, `${d.condenacoes} condenação(ões); ${d.citacoes} citação(ões) no total`].filter(Boolean).join("\n\n"))}">
          <span class="r">${d.titulo ? `${esc(d.titulo)}<span class="ref">${esc(d.ref)}</span>` : esc(d.ref)}</span>
          <span class="trilho"><span style="width:${Math.round((d.condenacoes / maxD) * 100)}%"></span></span><span class="n">${d.condenacoes}</span></a>`).join("")}</div>
      </div>
      <div class="cartao col-larga" style="flex: 3 1 520px">
        <div class="cab"><h2>Últimas deliberações</h2><a class="peq" href="#/processos">todos os processos →</a></div>
        <div class="lista" style="margin-top:6px">${r.ultimas.map((e) => `<a class="item item-ult" href="#/processo?k=${encodeURIComponent(e.processo)}">
          <span class="mono peq muted">${fmtData(e.data)}</span>
          <span style="min-width:0"><span class="tit">${esc([e.rotulo_processo, e.numero_interno].filter(Boolean).join(" ") || "Processo")}</span><br><span class="sei">${esc(e.sei || "")}</span></span>
          ${etqRes(e.resultado, celular())}</a>`).join("")}</div>
      </div>
    </section>
  </div>`;

  barrasEmpilhadas($("#g-ano"), r.eventos_ano.map((a) => ({ rotulo: a.ano, valores: a })), series,
    (d, s) => ir("processos", { ano: d.rotulo, resultado: s ? s.id : "" }), celular() ? 190 : 230);
  $("#bt-tab-ano").addEventListener("click", (e) => {
    const t = $("#t-ano"), g = $("#g-ano"); t.hidden = !t.hidden; g.hidden = !t.hidden; e.target.textContent = t.hidden ? "ver tabela" : "ver gráfico";
  });
  $("#busca-hero").addEventListener("submit", (e) => { e.preventDefault(); ir("atas", { q: new FormData(e.target).get("q").trim() }); });
  const form = $("#form-seguir");
  $("#bt-seguir").addEventListener("click", () => { form.hidden = false; $("#bt-seguir").hidden = true; form.numero.focus(); paginador()?.medir(); });
  $("#cancela-seguir").addEventListener("click", () => { form.hidden = true; $("#bt-seguir").hidden = false; paginador()?.medir(); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    d.numero = d.numero.trim(); d.sei = d.sei.trim(); d.apelido = d.apelido.trim();
    if (!d.numero && !d.sei) { $("#erro-seguir").textContent = "Informe o número ou o SEI."; return; }
    if (d.sei && !D.RX_SEI.test(d.sei)) { $("#erro-seguir").textContent = "O SEI deve ter o formato 570500152.000000/2026-00."; return; }
    const st = D.statusSeguido(d);
    if (st.processos.length === 1) { d.processo = st.processos[0]; if (!d.apelido && !d.numero) d.apelido = D.processo(d.processo)?.numeros[0] || ""; }
    seguir(d);
    rotear();
  });
};

/* ================================================================ Atas */
ROTAS.atas = (p) => {
  const tipos = p.tipos ? p.tipos.split("|") : [];
  const porPag = celular() ? 12 : 25;
  const r = D.atas({ q: p.q || "", ano: p.ano || "", mes: p.mes || "", tipos, comDel: p.del === "1", comMov: p.mov === "1", comTransc: p.transc === "1",
                     ordem: p.ordem || "relevancia", pag: +p.pag || 1, porPag });
  if (p.s) marcarVisto(p.s);
  $("#busca-topo input").value = p.q || "";
  const f = D.filtrosAtas();
  const maxAno = Math.max(...f.anos.map((a) => a.n));
  const meses = p.ano ? D.mesesDoAno(p.ano) : null;
  const maxMes = meses ? Math.max(1, ...meses) : 1;
  const tiposDisp = D.tiposReuniao(p.ano);
  const novo = (mud) => ir("atas", { ...p, pag: "", ...mud });

  let resultados;
  if (p.q) {
    resultados = r.itens.map((a) => `<a class="resultado" href="#/ata?id=${a.id}&q=${encodeURIComponent(p.q)}">
      <div class="data-bloco"><div class="d">${a.data.slice(8, 10)}</div><div class="m">${MESES[+a.data.slice(5, 7) - 1]}</div><div class="y">${a.data.slice(0, 4)}</div></div>
      <div class="corpo"><span class="tit">${esc(a.titulo)}</span>
        <div class="etqs">${etq(a.tipo_reuniao)}${a.n_eventos ? etq(`${a.n_eventos} deliberação(ões)`, "acento") : ""}${a.n_movimentos ? etq(`${a.n_movimentos} mov. de comissão`) : ""}${a.transcrita ? etq("PDF transcrito") : ""}</div>
        ${a.trechos.map((t) => `<p class="trecho"><span class="f">${esc(t.fonte)}</span>${marcarSnippet(t.trecho)}</p>`).join("")}
      </div></a>`).join("");
  } else {
    let mesAnt = "";
    resultados = `<div class="cartao"><div class="lista">` + r.itens.map((a) => {
      const m = a.data.slice(0, 7);
      const cab = m !== mesAnt ? `<h3 class="rotulo mes-grupo">${MESES_LONGOS[+m.slice(5) - 1]} de ${m.slice(0, 4)}</h3>` : "";
      mesAnt = m;
      const info = [a.tipo_reuniao, a.n_eventos ? `${a.n_eventos} deliberação(ões)` : "", a.n_movimentos ? `${a.n_movimentos} mov. comissão` : ""].filter(Boolean).join(" · ");
      return `${cab}<a class="item item-ata" href="#/ata?id=${a.id}"><span class="mono peq muted">${a.data.slice(8, 10)}/${a.data.slice(5, 7)}</span><span style="font-weight:500">${esc(a.titulo)}</span><span class="info">${esc(info)}</span></a>`;
    }).join("") + `</div></div>`;
  }

  vista().innerHTML = `
  <h1 class="sr">Atas</h1>
  <div class="linha-flex">
    <details class="col-estreita filtros-mob" style="max-width: 300px" ${celular() ? "" : "open"}>
      <summary>Filtros${[p.ano, p.mes ? MESES[p.mes - 1] : "", tipos.length ? tipos.length + " tipo(s)" : "", p.del || p.mov || p.transc ? "conteúdo" : ""].filter(Boolean).map((x) => " · " + x).join("")}</summary>
      <div class="filtros" aria-label="Filtros">
      <div class="cartao">
        <h2 class="rotulo" style="margin-bottom:8px">Ano</h2>
        <div class="anos">
          <button type="button" class="ano-btn" data-ano="" aria-pressed="${!p.ano}"><span class="a">Todos</span><span></span><span class="n">${fmtN(f.anos.reduce((s, a) => s + a.n, 0))}</span></button>
          ${f.anos.map((a) => `<button type="button" class="ano-btn" data-ano="${a.ano}" aria-pressed="${String(a.ano) === p.ano}">
            <span class="a">${a.ano}</span><span class="b"><span style="width:${Math.round((a.n / maxAno) * 100)}%"></span></span><span class="n">${a.n}</span></button>`).join("")}
        </div>
        ${meses ? `<h2 class="rotulo" style="margin:16px 0 8px">Mês em ${esc(p.ano)}</h2>
          <div class="meses">${meses.map((n, i) => `<button type="button" class="${n ? "" : "zero"}" ${n ? "" : "disabled"} data-mes="${i + 1}" aria-pressed="${String(i + 1) === p.mes}" title="${MESES[i]}/${p.ano}: ${n} ata(s)" aria-label="${MESES_LONGOS[i]}: ${n} atas" style="height:${Math.max(3, Math.round((n / maxMes) * 60))}px"></button>`).join("")}</div>
          <div class="meses-rot">${MESES.map((m) => `<span>${m[0].toUpperCase()}</span>`).join("")}</div>` : ""}
      </div>
      <div class="cartao pilha-p" style="gap:6px">
        <h2 class="rotulo">Tipo de reunião</h2>
        ${tiposDisp.map((t) => `<label class="check"><input type="checkbox" data-tipo="${esc(t.tipo)}" ${tipos.includes(t.tipo) ? "checked" : ""}><span class="c">${esc(t.tipo)}</span><span class="n">${t.n}</span></label>`).join("")}
        <h2 class="rotulo" style="margin-top:10px">Conteúdo</h2>
        <label class="check"><input type="checkbox" data-flag="del" ${p.del === "1" ? "checked" : ""}><span class="c">Com deliberações éticas</span></label>
        <label class="check"><input type="checkbox" data-flag="mov" ${p.mov === "1" ? "checked" : ""}><span class="c">Com movimento de comissões</span></label>
        <label class="check"><input type="checkbox" data-flag="transc" ${p.transc === "1" ? "checked" : ""}><span class="c">Com PDF transcrito de imagem</span></label>
      </div>
      </div>
    </details>
    <section class="col-larga pilha-p" style="gap:14px">
      <form class="busca" id="busca-atas" role="search" style="max-width:none">
        <label class="campo">${ICONES.busca}<span class="sr">Buscar nas atas</span><input type="search" name="q" value="${esc(p.q || "")}" placeholder='palavra, "frase exata", prefixo*, nº ou SEI'></label>
      </form>
      <div class="cab">
        <p style="margin:0;color:var(--tinta-2)">${r.erro ? esc(r.erro) : `<b style="font-weight:600">${fmtN(r.total)} ata(s)</b>${p.q ? ` com <b style="font-weight:600">${esc(p.q)}</b> · na página e nos PDFs, sem diferenciar acentos` : ""}${p.mes ? ` · ${MESES_LONGOS[p.mes - 1]}` : ""}`}</p>
        ${p.q ? `<div class="segmento" role="group" aria-label="Ordenar"><button type="button" data-ordem="relevancia" aria-pressed="${(p.ordem || "relevancia") === "relevancia"}">Mais relevantes</button><button type="button" data-ordem="data" aria-pressed="${p.ordem === "data"}">Mais recentes</button></div>` : ""}
      </div>
      ${r.itens.length ? resultados : `<div class="cartao vazio">Nenhuma ata com esses filtros.</div>`}
      ${paginacao(r.pag, r.paginas, (n) => novo({ pag: n }))}
    </section>
  </div>`;

  $$("[data-ano]").forEach((b) => b.addEventListener("click", () => novo({ ano: b.dataset.ano, mes: "" })));
  $$("[data-mes]").forEach((b) => b.addEventListener("click", () => novo({ mes: b.dataset.mes === p.mes ? "" : b.dataset.mes })));
  $$("[data-tipo]").forEach((c) => c.addEventListener("change", () => novo({ tipos: $$("[data-tipo]").filter((x) => x.checked).map((x) => x.dataset.tipo).join("|") })));
  $$("[data-flag]").forEach((c) => c.addEventListener("change", () => novo({ [c.dataset.flag]: c.checked ? "1" : "" })));
  $$("[data-ordem]").forEach((b) => b.addEventListener("click", () => novo({ ordem: b.dataset.ordem })));
  $("#busca-atas").addEventListener("submit", (e) => { e.preventDefault(); novo({ q: new FormData(e.target).get("q").trim(), ordem: "" }); });
};

/* ================================================================ Ata */
function blocosDeTexto(texto) {
  const partes = (texto || "").replace(/\r/g, "").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const saida = [];
  for (const p of partes) {
    if (p.length < 1400) { saida.push(p); continue; }
    // blocos longos sem quebra: divide antes de itens numerados ("2.1 Representação…")
    const pedacos = p.split(/(?<=[.:;])\s+(?=\d{1,2}(?:\.\d{1,2})*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/);
    let atual = "";
    for (const x of pedacos) { if (atual && (atual.length + x.length > 900)) { saida.push(atual); atual = x; } else atual = atual ? atual + " " + x : x; }
    if (atual) saida.push(atual);
  }
  return saida;
}
const norm = (s) => (s || "").replace(/\s+/g, " ").trim();

ROTAS.ata = (p) => {
  const a = D.ata(p.id);
  if (!a) { vista().innerHTML = `<div class="cartao vazio">Ata não encontrada.</div>`; return; }
  const q = p.q || "";
  const textoPagina = a.integra_util && a.integra ? a.integra : "";
  const docsComTexto = a.documentos.filter((d) => d.texto_origem !== "vazio");
  const aba = p.aba || (a.eventos.length && !q ? "texto" : "texto");
  const contRes = {};
  a.eventos.forEach((e) => { const k = ORDEM_RES.includes(e.resultado) ? e.resultado : "outros"; contRes[k] = (contRes[k] || 0) + 1; });
  const abas = [["texto", "Texto anotado", null], ["delib", "Deliberações", a.eventos.length], ["comissoes", "Comissões", a.movimentos.length],
    ["pessoas", "Participantes", a.participantes.length], ["seis", "Processos citados", a.seis.length], ["docs", "Documentos", a.documentos.length]];
  const mes = MESES_LONGOS[+a.data.slice(5, 7) - 1];

  const textoAnotado = () => {
    let fontes = [];
    if (textoPagina) fontes.push({ rot: "Página da ata", texto: textoPagina, fonte: "integra" });
    else for (const d of docsComTexto) { const doc = D.documento(d.sha256); fontes.push({ rot: d.texto_origem === "agente" ? "PDF escaneado, transcrito literalmente" : "Texto do PDF", texto: doc.texto, fonte: "pdf:" + d.sha256.slice(0, 12) }); }
    if (!fontes.length) return `<div class="cartao vazio">${a.resumo ? esc(a.resumo) : "Esta ata não tem texto: a página traz só o aviso de sigilo do julgamento ou o PDF não foi lido."}</div>`;
    return fontes.map((f) => {
      const usados = new Set();
      const blocos = blocosDeTexto(f.texto).map((b) => {
        const nb = norm(b);
        const evs = a.eventos.filter((e) => !usados.has(e.id) && ((e.sei && nb.includes(e.sei)) || nb.includes(norm(e.trecho).slice(0, 70))));
        evs.forEach((e) => usados.add(e.id));
        return `<div class="par"><p>${destacar(b, q)}</p>${evs.map((e) => `<a class="anota" href="#/processo?k=${encodeURIComponent(e.processo)}">
          <span class="r"><span class="p" style="background:${resInfo(e.resultado).cor}"></span>${esc(resInfo(e.resultado).rot)}</span>
          <span>${esc([e.rotulo_processo, e.numero_interno].filter(Boolean).join(" "))}</span><span style="color:var(--acento)">abrir processo →</span></a>`).join("")}</div>`;
      }).join("");
      return `<article class="cartao"><p class="rotulo" style="margin:0 0 12px">${esc(f.rot)}${q ? ` · destacando <mark>${esc(q)}</mark>` : ""}</p><div class="texto-ata">${blocos}</div></article>`;
    }).join("");
  };
  const conteudo = {
    texto: textoAnotado,
    delib: () => (a.eventos.length ? `<div class="pilha-p">${a.eventos.map((e) => cartaoEvento(e, { naAta: true })).join("")}</div>` : `<div class="cartao vazio">Nenhuma deliberação sobre processo ético nesta ata.</div>`),
    comissoes: () => `<div class="cartao">${listaMovimentos(a.movimentos)}</div>`,
    pessoas: () => `<div class="cartao">${a.participantes.length ? `<div class="etqs">${a.participantes.map((x) => `<a class="etq" href="#/pessoa?k=${encodeURIComponent(x.chave)}">${esc(x.nome)}</a>`).join("")}</div>` : `<p class="muted">A página da ata não lista participantes.</p>`}<p class="nota">Conforme a página da ata no site do CRP. A presença em cada deliberação está na aba Deliberações.</p></div>`,
    seis: () => `<div class="cartao">${a.seis.length ? `<div class="etqs">${a.seis.map((s) => `<a class="etq mono" href="#/processos?q=${encodeURIComponent(s.sei)}">${esc(s.sei)}</a>`).join("")}</div>` : `<p class="muted">Nenhum SEI de processo ético (570500152…) no texto.</p>`}</div>`,
    docs: () => `<div class="cartao">${a.documentos.length ? `<div class="lista">${a.documentos.map((d) => `<div class="item" style="grid-template-columns:1fr">
        <div class="etqs" style="align-items:center">${etq(d.texto_origem === "agente" ? "Transcrito de imagem" : d.texto_origem === "pdf" ? "PDF com texto" : "Sem texto")}
          <span class="peq muted mono">${d.paginas || "?"} pág. · ${fmtN(Math.round((d.bytes || 0) / 1024))} KB · ${esc(d.sha256.slice(0, 12))}</span>
          ${d.url ? `<a class="peq" href="${esc(d.url)}" target="_blank" rel="noopener">PDF original no site do CRP ↗</a>` : ""}
          ${d.texto_origem !== "vazio" ? `<button class="link-btn" type="button" data-doc="${d.sha256}">ler texto</button>` : ""}</div>
        <div id="doc-${d.sha256.slice(0, 12)}"></div></div>`).join("")}</div>` : `<p class="muted">Nenhum PDF ligado a esta ata.</p>`}
      <p class="nota">"Transcrito de imagem": PDF escaneado, transcrito literalmente; o que não se lê aparece como [ilegível].</p></div>`,
  };
  vista().innerHTML = `
    <nav class="caminho" aria-label="Caminho"><a href="#/atas">Atas</a><span>/</span><a href="#/atas?ano=${a.ano}">${a.ano}</a><span>/</span><a href="#/atas?ano=${a.ano}&mes=${+a.data.slice(5, 7)}">${mes}</a></nav>
    <div class="cab" style="align-items:flex-end;margin-top:8px">
      <div><h1>${esc(a.titulo)}</h1>
        <div class="meta-linha"><span class="mono">${fmtData(a.data)}</span>${etq(a.tipo_reuniao)}${a.eventos.length ? etq(`${a.eventos.length} deliberação(ões)`, "acento") : ""}
          ${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">ver no site do CRP ↗</a>` : ""}</div></div>
      <div style="display:flex;gap:8px">
        ${a.anterior ? `<a class="btn peq" href="#/ata?id=${a.anterior}" aria-label="Ata anterior">‹ anterior</a>` : ""}
        ${a.proxima ? `<a class="btn peq" href="#/ata?id=${a.proxima}" aria-label="Próxima ata">próxima ›</a>` : ""}
      </div>
    </div>
    ${a.eventos.length ? `<div class="cartao" style="margin-top:16px"><div class="barra-comp">${ORDEM_RES.filter((k) => contRes[k]).map((k) => `<span style="flex:${contRes[k]};background:${RESULTADO[k].cor}"></span>`).join("")}</div>
      <div class="etqs" style="margin-top:10px">${ORDEM_RES.filter((k) => contRes[k]).map((k) => `<span class="etq"><span class="p" style="background:${RESULTADO[k].cor}"></span>${RESULTADO[k].rot}: <b>${contRes[k]}</b></span>`).join("")}</div></div>` : ""}
    <div class="abas" role="tablist">${abas.map(([k, t, n]) => `<button role="tab" type="button" data-aba="${k}" aria-selected="${k === aba}">${t}${n !== null ? `<span class="c">${n}</span>` : ""}</button>`).join("")}</div>
    <div id="aba">${conteudo[aba]()}</div>`;
  const ligar = () => $$("[data-doc]").forEach((b) => b.addEventListener("click", () => {
    const d = D.documento(b.dataset.doc), alvo = $(`#doc-${b.dataset.doc.slice(0, 12)}`);
    alvo.innerHTML = alvo.innerHTML ? "" : `<div class="texto-doc" style="margin-top:8px">${destacar(d.texto, q)}</div>`;
    b.textContent = alvo.innerHTML ? "fechar texto" : "ler texto";
    paginador()?.medir();
  }));
  ligar();
  $$("[data-aba]").forEach((b) => b.addEventListener("click", () => {
    history.replaceState(null, "", `#/ata?id=${a.id}${q ? "&q=" + encodeURIComponent(q) : ""}&aba=${b.dataset.aba}`);
    $$("[data-aba]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $("#aba").innerHTML = conteudo[b.dataset.aba]();
    ligar();
    const pg = paginador(); if (pg) { pg.medir(); pg.mostrarElemento($(".abas")); }
  }));
  if (q) setTimeout(() => { const m = $("#aba mark"); if (m) { if (paginador()) paginador().mostrarElemento(m); else m.scrollIntoView({ block: "center" }); } }, 80);
};

/* ================================================================ Processos */
ROTAS.processos = (p) => {
  const lista = D.processos(p);
  const porPag = celular() ? 10 : 25, pagN = +p.pag || 1, paginas = Math.ceil(lista.length / porPag);
  const itens = lista.slice((pagN - 1) * porPag, pagN * porPag);
  const opc = (vals, sel, rot = (x) => x) => vals.map((v) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(rot(v))}</option>`).join("");
  vista().innerHTML = `
    <h1>Processos</h1>
    <p class="sub" style="font-size:15px;max-width:760px">Representações, processos investigativos e processos éticos deliberados em plenária, agrupados pelo número SEI (ou pelo número do processo quando o SEI não aparece).</p>
    <form class="pilha-p" id="f" style="gap:10px;margin-bottom:14px">
      <label class="campo">${ICONES.busca}<span class="sr">Buscar processo</span><input type="search" name="q" value="${esc(p.q || "")}" placeholder="Número, SEI ou texto da decisão (ex.: 16/2021, 570500152.000072)"></label>
      <div class="etqs" style="gap:8px">
        <select name="resultado" class="btn peq" aria-label="Resultado"><option value="">Qualquer resultado</option>${opc(ORDEM_RES, p.resultado, (k) => RESULTADO[k].rot)}</select>
        <select name="familia" class="btn peq" aria-label="Tipo"><option value="">Qualquer tipo</option>${opc(["repr", "inv", "proc"], p.familia, (k) => D.ROTULO_FAMILIA[k])}</select>
        <select name="ano" class="btn peq" aria-label="Ano"><option value="">Qualquer ano</option>${opc(D.anosEventos(), p.ano)}</select>
        <select name="pen" class="btn peq" aria-label="Penalidade"><option value="">Qualquer penalidade</option>${opc(Object.keys(PEN), p.pen, (k) => PEN[k])}</select>
        ${p.disp ? `<span class="etq acento" style="padding:4px 6px 4px 12px">Dispositivo: ${esc(p.dispr || p.disp)} <button type="button" class="link-btn" id="tira-disp" aria-label="Remover filtro de dispositivo" style="font-size:16px;padding:0 4px">×</button></span>` : ""}
      </div>
    </form>
    <p class="muted" style="margin:0 0 10px">${fmtN(lista.length)} processo(s)${paginas > 1 ? ` · página ${pagN} de ${paginas}` : ""}</p>
    <div class="cartao" style="padding:6px 18px">${itens.length ? `<div class="lista">${itens.map((x) => `<a class="item" href="#/processo?k=${encodeURIComponent(x.chave)}" style="grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.6fr)">
        <span><span class="tit">${esc(x.numeros.join(" · ") || "(sem número no texto)")}</span>${x.sei ? `<br><span class="sei">SEI ${esc(x.sei)}</span>` : ""}
          <br><span class="peq muted">${x.n_eventos} deliberação(ões) · última ${fmtData(x.ultima)}</span></span>
        <span style="display:flex;flex-direction:column;gap:6px">${etqRes(x.ultimo_resultado)}<span class="peq muted">${esc((x.ultima_decisao || x.ultimo_parecer || "").slice(0, 150))}</span>
          ${x.penalidades.length || x.dispositivos.length ? `<span class="etqs">${x.penalidades.map((k) => etq(PEN[k] || k)).join("")}${x.dispositivos.slice(0, 4).map((d) => `<span class="etq acento disp" title="${esc(d.titulo ? d.ref : "")}">${esc(d.nome)}</span>`).join("")}</span>` : ""}</span>
      </a>`).join("")}</div>` : `<div class="vazio">Nenhum processo com esses filtros.</div>`}</div>
    ${paginacao(pagN, paginas, (n) => ir("processos", { ...p, pag: n }))}`;
  const f = $("#f");
  const enviar = () => { const d = Object.fromEntries(new FormData(f)); ir("processos", { ...d, disp: p.disp, dispr: p.dispr }); };
  f.addEventListener("submit", (e) => { e.preventDefault(); enviar(); });
  $$("select", f).forEach((s) => s.addEventListener("change", enviar));
  $("#tira-disp")?.addEventListener("click", () => { const d = Object.fromEntries(new FormData(f)); ir("processos", d); });
};

ROTAS.processo = (p) => {
  const x = D.processo(p.k);
  if (!x) { vista().innerHTML = `<div class="cartao vazio">Processo não encontrado.</div>`; return; }
  const s = seguidoDoProcesso(x.chave) || (p.s ? seguidos().find((i) => i.id === p.s) : null);
  if (s) marcarVisto(s.id);
  const titulo = x.numeros[0] || (x.sei ? `SEI ${x.sei}` : "Processo");
  const evsDesc = [...x.eventos].reverse();
  vista().innerHTML = `
    <nav class="caminho" aria-label="Caminho"><a href="#/processos">Processos</a><span>/</span><span>${esc(titulo)}</span></nav>
    <div class="cab" style="align-items:flex-start;margin-top:8px">
      <div class="pilha-p" style="gap:6px">
        ${x.familia ? `<span class="rotulo">${esc(x.familia)}</span>` : ""}
        <h1>${esc(x.numeros.join(" · ") || titulo)}</h1>
        <div class="meta-linha" style="margin:0">${x.sei ? `<span class="etq mono">SEI ${esc(x.sei)}</span>` : ""}${x.anteriores.length ? `<span>numeração anterior ${esc(x.anteriores.join(", "))}</span>` : ""}
          <span>${x.n_eventos} deliberação(ões) · ${fmtData(x.primeira)} a ${fmtData(x.ultima)}</span></div>
      </div>
      <button type="button" class="btn ${s ? "seguindo" : ""}" id="bt-seguir" aria-pressed="${!!s}">${ICONES.marcador(!!s)} ${s ? "Acompanhando" : "Acompanhar"}</button>
    </div>
    <section class="cartao" style="margin-top:18px" aria-label="Etapas">
      <div class="cab"><h2>Onde o processo está, segundo as atas</h2><span class="peq muted">Etapas da Res. CFP 11/2019 que aparecem em deliberações de plenária</span></div>
      <ol class="etapas">${x.etapas.map((e, i) => `<li class="etapa ${e.estado}"><span class="bola-l"><span class="bola">${i + 1}</span><span class="fio"></span></span>
        <span class="t">${esc(e.titulo)}</span><span class="d">${esc(e.det)}</span></li>`).join("")}</ol>
    </section>
    <div class="linha-flex" style="margin-top:20px">
      <section class="col-larga" aria-label="Linha do tempo">
        <h2 style="margin-bottom:12px">Deliberações, da mais recente</h2>
        <ol class="tempo">${evsDesc.map((e) => `<li style="--cor:${resInfo(e.resultado).cor}">${cartaoEvento(e, { borda: false })}</li>`).join("")}</ol>
      </section>
      <aside class="col-estreita pilha" style="gap:16px">
        <div class="aviso"><h3 style="color:var(--tinta);margin-bottom:4px">Acompanhar este processo</h3>Quando uma ata nova com este número ou SEI entrar na base, ele aparece com o selo "novidade" no início. Salvo só neste navegador.</div>
        <div class="cartao"><h3>Onde o SEI aparece</h3>
          ${x.mencoes.length ? `<div class="lista" style="margin-top:6px">${x.mencoes.map((m) => `<a class="item" style="grid-template-columns:92px 1fr" href="#/ata?id=${m.ata_id}&q=${encodeURIComponent(`"${x.sei}"`)}"><span class="mono peq muted">${fmtData(m.data)}</span><span class="peq">${esc(m.titulo)} <span class="muted">· ${esc(m.fonte === "integra" ? "página" : m.fonte === "resumo" ? "resumo" : "PDF")}</span></span></a>`).join("")}</div>` : `<p class="muted peq">Sem número SEI no texto.</p>`}
          <p class="nota">Inclui atas em que o número aparece fora das deliberações, como pautas e anexos.</p></div>
        <div class="cartao peq"><h3>Sobre estes dados</h3><p style="margin:6px 0 0;color:var(--tinta-2)">Cada campo foi extraído do texto da ata e só entrou na base se o trecho literal confere com a fonte. Etapas fora das atas (notificação, defesa, prazos) não aparecem aqui.</p></div>
      </aside>
    </div>`;
  $("#bt-seguir").addEventListener("click", () => {
    const atual = seguidoDoProcesso(x.chave);
    if (atual) deixarDeSeguir(atual.id);
    else seguir({ processo: x.chave, numero: x.eventos.find((e) => e.numero_interno)?.numero_interno || "", tipo: x.familiaId, sei: x.sei || "", apelido: x.numeros[0] || "" });
    rotear();
  });
};

/* ================================================================ Comissões */
ROTAS.comissoes = (p) => {
  const todas = D.comissoes();
  const cats = ["Todas", ...[...new Set(todas.map((c) => c.categoria))].sort()];
  const cat = p.cat || "Todas";
  const q = D.semAcento(p.q || "");
  const lista = todas.filter((c) => (cat === "Todas" || c.categoria === cat) && (!q || D.semAcento(c.nome).includes(q)));
  const porPag = celular() ? 12 : 25, pagN = +p.pag || 1, paginas = Math.ceil(lista.length / porPag);
  vista().innerHTML = `
    <h1>Comissões e órgãos</h1>
    <p class="sub" style="font-size:15px">Instituições, destituições e criações registradas nas atas desde 2019. Grafias que diferem só em acento ou maiúsculas foram agrupadas.</p>
    <form id="f" class="pilha-p" style="gap:10px;margin-bottom:12px"><label class="campo">${ICONES.busca}<span class="sr">Filtrar</span><input type="search" name="q" value="${esc(p.q || "")}" placeholder="Filtrar pelo nome (instrução, ética, mediação…)"></label></form>
    <div class="etqs" style="margin-bottom:14px">${cats.map((c) => `<button type="button" class="etq ${c === cat ? "acento" : ""}" data-cat="${esc(c)}" style="cursor:pointer;min-height:32px">${esc(c)}</button>`).join("")}</div>
    <p class="muted" style="margin:0 0 10px">${fmtN(lista.length)} comissão(ões) ou órgão(s)</p>
    <div class="cartao" style="padding:6px 18px"><div class="lista">${lista.slice((pagN - 1) * porPag, pagN * porPag).map((c) => `<a class="item" href="#/comissao?k=${encodeURIComponent(c.chave)}" style="grid-template-columns:minmax(0,1fr) auto">
      <span><span class="tit">${esc(c.nome)}</span><br><span class="peq muted">${esc(c.categoria)} · ${c.movimentos} movimento(s) · ${c.pessoas} pessoa(s)</span></span>
      <span class="peq" style="text-align:right">${c.ativos} ativo(s)*<br><span class="mono muted">${fmtData(c.ultima)}</span></span></a>`).join("") || `<div class="vazio">Nada encontrado.</div>`}</div></div>
    <p class="nota">* Estimativa: última ação registrada nas atas para cada pessoa.</p>
    ${paginacao(pagN, paginas, (n) => ir("comissoes", { ...p, pag: n }))}`;
  $("#f").addEventListener("submit", (e) => { e.preventDefault(); ir("comissoes", { cat: p.cat, q: new FormData(e.target).get("q").trim() }); });
  $$("[data-cat]").forEach((b) => b.addEventListener("click", () => ir("comissoes", { q: p.q, cat: b.dataset.cat === "Todas" ? "" : b.dataset.cat })));
};

ROTAS.comissao = (p) => {
  const c = D.comissao(p.k);
  if (!c) { vista().innerHTML = `<div class="cartao vazio">Comissão não encontrada.</div>`; return; }
  const ativos = c.composicao.filter((x) => x.ativo), ex = c.composicao.filter((x) => !x.ativo);
  const linha = (x) => `<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><a href="#/pessoa?k=${encodeURIComponent(x.chave)}">${esc(x.nome)}</a><br><span class="peq muted">${esc([x.crp, PAPEL[x.papel] || x.papel].filter(Boolean).join(" · "))}</span></span>
    <span class="peq" style="text-align:right">${esc(ACAO[x.acao] || x.acao)}<br><a class="mono" href="#/ata?id=${x.ata_id}">${fmtData(x.desde)}</a></span></div>`;
  vista().innerHTML = `
    <nav class="caminho"><a href="#/comissoes">Comissões</a></nav>
    <h1 style="margin-top:8px">${esc(c.nome)}</h1>
    <div class="meta-linha">${etq(c.categoria)}<span>${c.movimentos.length} movimento(s)</span>${c.variantes.length > 1 ? `<span class="peq muted">grafias: ${c.variantes.map(esc).join(" · ")}</span>` : ""}</div>
    <div class="linha-flex" style="margin-top:18px">
      <section class="cartao col-estreita" style="max-width:420px"><h2>Composição estimada <span class="muted" style="font-weight:400">(${ativos.length})</span></h2>
        <p class="sub">Quem foi instituído(a) e não aparece destituído(a) depois, nas atas. Atos fora das atas não entram.</p>
        <div class="lista">${ativos.map(linha).join("") || `<div class="vazio">Ninguém ativo pela estimativa.</div>`}</div>
        ${ex.length ? `<details style="margin-top:10px"><summary>Ex-integrantes (${ex.length})</summary><div class="lista">${ex.map(linha).join("")}</div></details>` : ""}</section>
      <section class="cartao col-larga"><h2>Histórico, do mais recente</h2>${listaMovimentos(c.movimentos, { comissao: false })}</section>
    </div>`;
};

/* ================================================================ Pessoas */
ROTAS.pessoas = (p) => {
  const q = D.semAcento(p.q || ""), qd = (p.q || "").replace(/\D/g, "");
  const lista = D.pessoas().filter((x) => !q || x.chave.includes(D.chave(p.q)) || (qd.length >= 3 && x.crps.some((c) => c.replace(/\D/g, "").includes(qd))));
  const porPag = celular() ? 12 : 30, pagN = +p.pag || 1, paginas = Math.ceil(lista.length / porPag);
  vista().innerHTML = `
    <h1>Pessoas</h1>
    <p class="sub" style="font-size:15px">Nomes que aparecem nas atas como integrantes de comissões, presentes ou impedidos em deliberações, ou participantes das reuniões (agentes públicos).</p>
    <form id="f" style="margin-bottom:12px"><label class="campo">${ICONES.busca}<span class="sr">Filtrar</span><input type="search" name="q" value="${esc(p.q || "")}" placeholder="Nome ou nº do CRP"></label></form>
    <p class="muted" style="margin:0 0 10px">${fmtN(lista.length)} pessoa(s)</p>
    <div class="cartao" style="padding:6px 18px"><div class="lista">${lista.slice((pagN - 1) * porPag, pagN * porPag).map((x) => `<a class="item" href="#/pessoa?k=${encodeURIComponent(x.chave)}" style="grid-template-columns:minmax(0,1fr) auto">
      <span><span class="tit">${esc(x.nome)}</span><br><span class="peq muted mono">${esc(x.crps.slice(0, 2).join(" · "))}</span></span>
      <span class="peq muted" style="text-align:right">${[x.movimentos ? `${x.movimentos} mov.` : "", x.presencas ? `${x.presencas} presenças` : "", x.impedimentos ? `${x.impedimentos} imped.` : "", x.atas ? `${x.atas} atas` : ""].filter(Boolean).join(" · ")}<br><span class="mono">${fmtData(x.ultima)}</span></span></a>`).join("") || `<div class="vazio">Ninguém encontrado.</div>`}</div></div>
    ${paginacao(pagN, paginas, (n) => ir("pessoas", { ...p, pag: n }))}`;
  $("#f").addEventListener("submit", (e) => { e.preventDefault(); ir("pessoas", { q: new FormData(e.target).get("q").trim() }); });
};

ROTAS.pessoa = (p) => {
  const x = D.pessoa(p.k);
  if (!x) { vista().innerHTML = `<div class="cartao vazio">Pessoa não encontrada.</div>`; return; }
  const pres = x.participacoes.filter((i) => i.papel === "presente"), imp = x.participacoes.filter((i) => i.papel === "impedido");
  const linha = ({ e }) => `<a class="item" href="#/processo?k=${encodeURIComponent(e.processo)}" style="grid-template-columns:96px minmax(0,1fr) auto">
    <span class="mono peq muted">${fmtData(e.data)}</span><span>${esc([e.rotulo_processo, e.numero_interno].filter(Boolean).join(" ") || "Processo")}<br><span class="sei">${esc(e.sei || "")}</span></span>${etqRes(e.resultado, true)}</a>`;
  const res = {}; pres.forEach(({ e }) => { const k = ORDEM_RES.includes(e.resultado) ? e.resultado : "outros"; res[k] = (res[k] || 0) + 1; });
  vista().innerHTML = `
    <nav class="caminho"><a href="#/pessoas">Pessoas</a></nav>
    <h1 style="margin-top:8px">${esc(x.nome)}</h1>
    <div class="meta-linha">${x.crps.map((c) => etq(c)).join("")}${x.variantes.length > 1 ? `<span class="peq muted">grafias: ${x.variantes.map(esc).join(" · ")}</span>` : ""}</div>
    <section class="kpis" style="margin-top:18px">
      <div class="kpi"><span class="r">Movimentos em comissões</span><span class="v">${x.movimentos.length}</span></div>
      <div class="kpi"><span class="r">Presente em deliberações</span><span class="v">${pres.length}</span><span class="d">${ORDEM_RES.filter((k) => res[k]).map((k) => `${RESULTADO[k].curto}: ${res[k]}`).join(" · ")}</span></div>
      <div class="kpi"><span class="r">Impedimentos declarados</span><span class="v">${imp.length}</span></div>
      <div class="kpi"><span class="r">Atas como participante</span><span class="v">${x.atas.length}</span></div>
    </section>
    <div class="linha-flex" style="margin-top:20px">
      <section class="cartao col-larga"><h2>Comissões</h2>${listaMovimentos(x.movimentos, { pessoa: false })}</section>
      <section class="col-estreita pilha" style="max-width:460px">
        ${imp.length ? `<div class="cartao"><h2>Impedimentos</h2><div class="lista">${imp.map(linha).join("")}</div></div>` : ""}
        <div class="cartao"><h2>Presença em deliberações</h2>${pres.length ? `<div class="lista">${pres.slice(0, 60).map(linha).join("")}</div>${pres.length > 60 ? `<p class="nota">Mostrando 60 de ${pres.length}.</p>` : ""}` : `<p class="muted">Sem registro.</p>`}</div>
        ${x.atas.length ? `<div class="cartao"><h2>Atas como participante</h2><div class="etqs" style="margin-top:8px">${x.atas.map((a) => `<a class="etq mono" href="#/ata?id=${a.id}">${fmtData(a.data)}</a>`).join("")}</div></div>` : ""}
      </section>
    </div>`;
};

/* ================================================================ Sobre */
let pedidoInstalar = null;
ROTAS.sobre = () => {
  const m = window.__meta || {};
  vista().innerHTML = `
    <h1>Sobre os dados</h1>
    <div class="linha-flex" style="margin-top:18px">
      <section class="cartao col-larga pilha-p" style="gap:12px;font-size:15px;line-height:1.65">
        <p style="margin:0"><b>De onde vêm.</b> Das atas publicadas pelo Conselho Regional de Psicologia do Rio de Janeiro (CRP-05) no seu Portal da Transparência: o texto das páginas e os PDFs anexos. PDFs escaneados foram transcritos literalmente, marcando o que não se lê como [ilegível].</p>
        <p style="margin:0"><b>O que foi extraído.</b> Das atas desde 2019: deliberações sobre processos éticos (parecer, decisão, dispositivos citados, penalidade, presentes e impedidos) e movimentos de comissões. Cada item guarda o trecho literal de onde saiu e só entrou na base se esse trecho confere com o texto da ata.</p>
        <p style="margin:0"><b>Limites.</b> O que não está nas atas não aparece aqui: julgamentos correm em sigilo e as atas trazem pouco sobre eles; prazos, notificações e defesas não constam. A composição das comissões é uma estimativa. Nada aqui substitui a consulta aos documentos oficiais.</p>
        <p style="margin:0"><b>Privacidade.</b> O site não usa servidor nem coleta dados: a base é baixada e consultada no seu navegador. Os processos que você acompanha ficam só no seu navegador.</p>
      </section>
      <aside class="col-estreita pilha" style="gap:16px">
        <div class="cartao peq pilha-p" style="gap:6px"><h2>Esta versão da base</h2>
          <span>Atualizada em <b>${esc(fmtData((m.indexado_em || "").slice(0, 10)))}</b></span>
          <span>Ata mais recente: ${esc(fmtData(ultimaAta?.data))}</span>
          <span>Publicação: <span class="mono">${esc(m.tag || "—")}</span></span>
          <a href="${REPO}/releases/latest" target="_blank" rel="noopener">Baixar a base (SQLite) ↗</a>
          <a href="${REPO}" target="_blank" rel="noopener">Código do site ↗</a></div>
        <div class="cartao peq pilha-p" style="gap:8px"><h2>Usar como aplicativo</h2>
          <span>No celular, instale pelo menu do navegador ("Adicionar à tela inicial"). Depois da primeira visita, funciona offline.</span>
          <button class="btn prim peq" type="button" id="bt-instalar" ${pedidoInstalar ? "" : "hidden"}>Instalar</button></div>
      </aside>
    </div>`;
  $("#bt-instalar")?.addEventListener("click", async () => { pedidoInstalar?.prompt(); pedidoInstalar = null; $("#bt-instalar").hidden = true; });
};
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedidoInstalar = e; const b = $("#bt-instalar"); if (b) b.hidden = false; });

/* ================================================================ início do app */
function aplicarTema() {
  const t = guardar.ler("tema", null);
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}
$("#tema").addEventListener("click", () => {
  const escuro = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  guardar.gravar("tema", escuro ? "light" : "dark");
  aplicarTema();
});
aplicarTema();
$("#busca-topo").addEventListener("submit", (e) => { e.preventDefault(); ir("atas", { q: $("#busca-topo input").value.trim() }); });

async function iniciar() {
  const meta = await D.lerMeta();
  window.__meta = meta || {};
  const status = $("#status-base");
  vista().innerHTML = `<div class="carga"><h1 style="font-size:22px">Carregando a base de atas</h1>
    <p class="muted">Na primeira visita são baixados cerca de ${meta?.bytes_gz ? Math.round(meta.bytes_gz / 1048576) + " MB" : "alguns MB"}; depois a base fica guardada e o site funciona offline.</p>
    <div class="trilho"><span id="barra"></span></div><p class="peq muted" id="carga-txt">iniciando…</p></div>`;
  try {
    await D.abrirBase((rec, tot) => {
      const pct = tot ? Math.min(100, Math.round((rec / tot) * 100)) : 0;
      const b = $("#barra"); if (b) b.style.width = pct + "%";
      const t = $("#carga-txt"); if (t) t.textContent = tot ? `${pct}% · ${(rec / 1048576).toFixed(1)} de ${(tot / 1048576).toFixed(1)} MB` : `${(rec / 1048576).toFixed(1)} MB`;
    });
  } catch (e) {
    vista().innerHTML = `<div class="carga"><h1 style="font-size:22px">Não foi possível abrir a base</h1><p class="muted">${esc(e.message)}</p>
      <p class="peq muted">Se estiver offline na primeira visita, conecte-se e recarregue a página.</p></div>`;
    status.classList.add("carregando");
    return;
  }
  ultimaAta = D.ultimaAta();
  const idx = (meta?.indexado_em || D.metaLocal("indexado_em") || "").slice(0, 10);
  status.classList.remove("carregando");
  status.innerHTML = `<span class="ponto"></span><span>Base de <b style="font-weight:600">${fmtData(idx)}</b><span class="longo"> · última ata ${fmtData(ultimaAta?.data)}</span></span>`;
  status.title = `Base atualizada em ${fmtData(idx)}; ata mais recente de ${fmtData(ultimaAta?.data)}`;
  window.addEventListener("hashchange", rotear);
  let eraCelular = celular();
  matchMedia("(max-width: 760px)").addEventListener("change", () => { if (celular() !== eraCelular) { eraCelular = celular(); rotear(); } });
  rotear();
}
iniciar();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => { /* sem modo offline */ });
}
