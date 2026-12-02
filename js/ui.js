// Componentes de interface: formatação, etiquetas, gráficos e a paginação horizontal do celular.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmtData = (d) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d || "—");
export const fmtN = (n) => (n ?? 0).toLocaleString("pt-BR");
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const celular = () => matchMedia("(max-width: 760px)").matches;

export const RESULTADO = {
  abertura_processo_etico: { rot: "Abertura de processo ético", curto: "Abertura", cor: "var(--r1)" },
  arquivamento: { rot: "Arquivamento", curto: "Arquivamento", cor: "var(--r2)" },
  condenacao: { rot: "Condenação", curto: "Condenação", cor: "var(--r3)" },
  absolvicao: { rot: "Absolvição", curto: "Absolvição", cor: "var(--r4)" },
  acordo_homologado: { rot: "Acordo homologado", curto: "Acordo", cor: "var(--r5)" },
  outros: { rot: "Outros / sem classificação", curto: "Outro", cor: "var(--r0)" },
};
export const ORDEM_RES = ["abertura_processo_etico", "arquivamento", "condenacao", "absolvicao", "acordo_homologado", "outros"];
export const resInfo = (r) => RESULTADO[r] || { rot: r ? r.replace(/_/g, " ") : "Sem classificação", curto: "Outro", cor: "var(--r0)" };
export const TIPO_EV = { leitura_parecer: "Leitura de parecer", julgamento: "Julgamento", acordo_mediacao: "Acordo / mediação",
  recurso: "Recurso", desaforamento: "Desaforamento", outro: "Outro" };
export const PEN = { advertencia: "Advertência", multa: "Multa", censura_publica: "Censura pública", suspensao: "Suspensão", cassacao: "Cassação" };
export const ACAO = { instituicao: "Instituição", destituicao: "Destituição", criacao: "Criação", extincao: "Extinção", prorrogacao: "Prorrogação",
  outro: "Outro", destituicao_geral: "Destituição (geral)", extincao_geral: "Extinção da comissão" };
export const PAPEL = { coordenacao: "Coordenação", coordenacao_adjunta: "Coord. adjunta", membro: "Membro", titular: "Titular",
  suplente: "Suplente", colaborador: "Colaborador(a)", mediador: "Mediador(a)", outro: "Outro" };

export const etqRes = (r, curto = false) => { const i = resInfo(r); return `<span class="etq forte"><span class="p" style="background:${i.cor}"></span>${esc(curto ? i.curto : i.rot)}</span>`; };
export const etq = (t, cls = "") => (t ? `<span class="etq ${cls}">${esc(t)}</span>` : "");

export const ICONES = {
  busca: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  marcador: (cheio) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="${cheio ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>`,
  mais: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

/* destaque sem acento/caixa, preservando o texto original */
const semAc = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const termosBusca = (q) => (q || "").match(/"[^"]+"|\S+/g)?.map((t) => t.replace(/^"|"$/g, "").replace(/\*$/, "").trim()).filter((t) => t.length > 1) || [];
export function destacar(texto, q) {
  texto = texto || "";
  const termos = termosBusca(q).map(semAc);
  if (!termos.length) return esc(texto);
  let base = "";
  const mapa = [];
  for (let i = 0; i < texto.length; i++) for (const c of semAc(texto[i])) { base += c; mapa.push(i); }
  const faixas = [];
  for (const t of termos) { let p = 0; while ((p = base.indexOf(t, p)) !== -1) { faixas.push([mapa[p], mapa[p + t.length - 1] + 1]); p += t.length; } }
  if (!faixas.length) return esc(texto);
  faixas.sort((a, b) => a[0] - b[0]);
  let out = "", ult = 0;
  for (const [a, b] of faixas) { if (a < ult) continue; out += esc(texto.slice(ult, a)) + "<mark>" + esc(texto.slice(a, b)) + "</mark>"; ult = b; }
  return out + esc(texto.slice(ult));
}
export const marcarSnippet = (s) => esc(s).replace(/\u0001/g, "<mark>").replace(/\u0002/g, "</mark>");

/* ------------------------------------------------------------------ dica */
const dica = () => $("#dica");
export function mostrarDica(ev, html) {
  const d = dica(); d.innerHTML = html; d.style.display = "block";
  const w = d.offsetWidth, h = d.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  d.style.left = Math.max(8, x) + "px"; d.style.top = Math.max(8, y) + "px";
}
export const esconderDica = () => { dica().style.display = "none"; };

/* ------------------------------------------------ barras empilhadas (SVG) */
const NS = "http://www.w3.org/2000/svg";
const el = (tag, a = {}, pai) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); pai?.appendChild(e); return e; };
const escala = (max) => { const p = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => max / s <= 4) || 1000; return { passo: p, topo: Math.max(p, Math.ceil(max / p) * p) }; };
const topoArredondado = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

export function barrasEmpilhadas(cont, dados, series, aoClicar, altura = 230) {
  const desenhar = () => {
    cont.innerHTML = "";
    const W = Math.max(260, cont.clientWidth || 600), H = altura, m = { t: 8, r: 4, b: 24, l: 30 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": "Gráfico de barras empilhadas; a tabela tem os mesmos números" }, cont);
    const tot = dados.map((d) => series.reduce((s, x) => s + (d.valores[x.id] || 0), 0));
    const { passo, topo } = escala(Math.max(1, ...tot));
    const y = (v) => m.t + (H - m.t - m.b) * (1 - v / topo);
    for (let v = 0; v <= topo; v += passo) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v ? "grade" : "eixo" }, svg);
      el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = v;
    }
    const banda = (W - m.l - m.r) / dados.length, bw = Math.min(40, banda * 0.6);
    dados.forEach((d, i) => {
      const x = m.l + banda * i + (banda - bw) / 2;
      const vis = series.filter((s) => d.valores[s.id]);
      let acc = 0;
      vis.forEach((s, j) => {
        const v = d.valores[s.id], y0 = y(acc + v), h = y(acc) - y0, ultimo = j === vis.length - 1, gap = ultimo ? 0 : 2;
        if (ultimo) el("path", { d: topoArredondado(x, y0, bw, Math.max(h, 1), 4), fill: s.cor }, svg);
        else el("rect", { x, y: y0 + gap, width: bw, height: Math.max(h - gap, 0.5), fill: s.cor }, svg);
        acc += v;
      });
      el("text", { x: x + bw / 2, y: H - 6, "text-anchor": "middle" }, svg).textContent = d.rotulo;
      const alvo = el("rect", { x: m.l + banda * i, y: m.t, width: banda, height: H - m.t - m.b, fill: "transparent", tabindex: 0, role: "button",
        "aria-label": `${d.rotulo}: ${tot[i]} deliberações` }, svg);
      const html = `<div class="t">${esc(d.rotulo)} · ${fmtN(tot[i])}</div>` + [...vis].reverse().map((s) =>
        `<div class="l"><span><i style="background:${s.cor}"></i>${esc(s.rot)}</span><b>${d.valores[s.id]}</b></div>`).join("");
      alvo.addEventListener("pointermove", (ev) => mostrarDica(ev, html));
      alvo.addEventListener("pointerleave", esconderDica);
      if (aoClicar) {
        alvo.style.cursor = "pointer";
        alvo.addEventListener("click", (ev) => {
          esconderDica();
          const r = svg.getBoundingClientRect(), py = (ev.clientY - r.top) * (H / r.height);
          let a = 0;
          for (const s of vis) { a += d.valores[s.id]; if (py >= y(a)) return aoClicar(d, s); }
          aoClicar(d, null);
        });
        alvo.addEventListener("keydown", (ev) => { if (ev.key === "Enter") aoClicar(d, null); });
      }
    });
  };
  desenhar();
  let largura = cont.clientWidth;
  new ResizeObserver(() => { if (cont.clientWidth !== largura) { largura = cont.clientWidth; clearTimeout(cont._t); cont._t = setTimeout(desenhar, 80); } }).observe(cont);
}

/* ---------------------------------------------------------------- paginação */
export function paginacao(atual, total, aoIr) {
  if (total <= 1) return "";
  const nums = new Set([1, total, atual - 1, atual, atual + 1].filter((n) => n >= 1 && n <= total));
  let html = `<nav class="paginacao" aria-label="Páginas"><button type="button" data-ir="${atual - 1}" ${atual <= 1 ? "disabled" : ""} aria-label="Página anterior">‹</button>`;
  let ant = 0;
  for (const n of [...nums].sort((a, b) => a - b)) {
    if (n - ant > 1) html += `<span class="reticencias">…</span>`;
    html += `<button type="button" data-ir="${n}" ${n === atual ? 'aria-current="page"' : ""}>${n}</button>`;
    ant = n;
  }
  html += `<button type="button" data-ir="${atual + 1}" ${atual >= total ? "disabled" : ""} aria-label="Próxima página">›</button></nav>`;
  queueMicrotask(() => $$("[data-ir]").forEach((b) => b.addEventListener("click", () => aoIr(+b.dataset.ir))));
  return html;
}

/* ------------------------------------------ celular: páginas na horizontal
   O conteúdo vira colunas da altura do visor; passa-se de "tela" com os botões,
   deslizando o dedo ou com as setas do teclado. Nada rola na vertical. */
let pag = null;
export function montarPaginador(visor, trilho, barra) {
  pag?.destruir();
  if (!celular()) { trilho.style.cssText = ""; barra.hidden = true; return; }
  let atual = 0, total = 1, passo = 0;
  const GAP = 28;
  const medir = () => {
    const W = visor.clientWidth, P = 16;
    trilho.style.columnWidth = `${W - 2 * P}px`;
    trilho.style.columnGap = `${GAP + 2 * P}px`;
    trilho.style.padding = `14px ${P}px`;
    trilho.style.width = `${W}px`;
    passo = W + GAP;
    total = Math.max(1, Math.round((trilho.scrollWidth + GAP) / passo));
    if (atual > total - 1) atual = total - 1;
    aplicar(false);
  };
  const aplicar = (anim = true) => {
    trilho.style.transition = anim ? "" : "none";
    trilho.style.transform = `translateX(${-atual * passo}px)`;
    barra.hidden = total <= 1;
    const pontos = total <= 9 ? Array.from({ length: total }, (_, i) => `<i class="${i === atual ? "at" : ""}"></i>`).join("") : `${atual + 1} de ${total}`;
    barra.innerHTML = `<button type="button" data-p="-1" ${atual === 0 ? "disabled" : ""} aria-label="Tela anterior">‹</button>
      <span class="pontos" aria-live="polite" aria-label="Tela ${atual + 1} de ${total}">${pontos}</span>
      <button type="button" data-p="1" ${atual >= total - 1 ? "disabled" : ""} aria-label="Próxima tela">›</button>`;
    barra.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => ir(atual + +b.dataset.p)));
  };
  const ir = (n) => { atual = Math.max(0, Math.min(total - 1, n)); aplicar(); };
  // leva à tela que contém um elemento (ex.: depois de abrir um trecho)
  const mostrarElemento = (e) => { const x = e.getBoundingClientRect().left - trilho.getBoundingClientRect().left; ir(Math.floor((x + 4) / passo)); };
  let x0 = null, y0 = null, t0 = 0;
  const ini = (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); };
  const fim = (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2 && Date.now() - t0 < 800) ir(atual + (dx < 0 ? 1 : -1));
    x0 = null;
  };
  const tecla = (e) => { if (e.target.closest("input, textarea, select")) return; if (e.key === "ArrowRight") ir(atual + 1); if (e.key === "ArrowLeft") ir(atual - 1); };
  visor.addEventListener("touchstart", ini, { passive: true });
  visor.addEventListener("touchend", fim, { passive: true });
  document.addEventListener("keydown", tecla);
  const ro = new ResizeObserver(() => { clearTimeout(ro._t); ro._t = setTimeout(medir, 60); });
  ro.observe(visor); ro.observe(trilho);
  const aoAbrir = (e) => { setTimeout(() => { medir(); if (e.target.open) mostrarElemento(e.target); }, 30); };
  trilho.addEventListener("toggle", aoAbrir, true);
  medir();
  pag = {
    medir, ir, mostrarElemento,
    destruir() { ro.disconnect(); document.removeEventListener("keydown", tecla); visor.removeEventListener("touchstart", ini); visor.removeEventListener("touchend", fim); trilho.removeEventListener("toggle", aoAbrir, true); pag = null; },
  };
}
export const paginador = () => pag;
