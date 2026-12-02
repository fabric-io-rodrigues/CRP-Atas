// Acesso à base (atas.db) no navegador, com o SQLite oficial em WebAssembly.
// Todas as consultas rodam localmente; nada é enviado a servidor algum.
import sqlite3InitModule from "../vendor/sqlite-wasm/sqlite3.mjs";

let db = null;
let metaBase = null;
const cache = new Map();

/* ------------------------------------------------------------ normalização */
export const chave = (t) =>
  !t ? "" : String(t).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[–—\-_/]+/g, " ").replace(/[^\p{L}\p{N}_\s]/gu, "").replace(/\s+/g, " ").trim();

export const semAcento = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function numNorm(n) {
  if (!n) return null;
  const m = /\D*0*(\d+)\s*\/\s*(\d{2,4})/.exec(n);
  if (!m) return n.replace(/\s+/g, "").replace(/^0+/, "") || n;
  let ano = m[2];
  if (ano.length === 2) ano = (+ano < 70 ? "20" : "19") + ano;
  return `${m[1]}/${ano}`;
}

export function familia(rotulo) {
  const r = chave(rotulo);
  if (r.includes("represent")) return "repr";
  if (r.includes("investig")) return "inv";
  return "proc";
}
export const ROTULO_FAMILIA = { repr: "Representação", inv: "Processo Investigativo", proc: "Processo ético/disciplinar" };

const artigoNorm = (a) => { if (!a) return null; const m = /\d+/.exec(a); return m ? m[0] + "º" : a.trim(); };
const alineaNorm = (a) => (a ? a.replace(/["'“”‘’\s]/g, "").toLowerCase() || null : null);
function normaGrupo(n) {
  const k = chave(n);
  if (!k || k.includes("etica") || k.includes("cepp") || k.includes("codigo")) return "Código de Ética";
  const m = /(\d{1,2})\s*(?:de\s*)?(\d{2,4})\b/.exec(k);
  if ((k.includes("resolucao") || k.split(" ").includes("res")) && m) {
    const ano = m[2].length === 4 ? m[2] : "20" + m[2];
    return `Res. CFP ${m[1].padStart(2, "0")}/${ano}`;
  }
  return n.trim();
}
function rotuloDispositivo(d) {
  const art = artigoNorm(d.artigo), ali = alineaNorm(d.alinea);
  let s = art ? `art. ${art}` : "(sem artigo)";
  if (d.paragrafo) s += " " + d.paragrafo.trim();
  if (ali) s += ` "${ali}"`;
  return s;
}
export const chaveDispositivo = (d) => `${d.norma_grupo}|${artigoNorm(d.artigo) || ""}|${alineaNorm(d.alinea) || ""}`;
const prefixoNorma = (d) => (d.norma_grupo !== "Código de Ética" ? d.norma_grupo + ", " : "");
export const refDispositivo = (d) => prefixoNorma(d) + d.rotulo;
export const nomeDispositivo = (d) => d.titulo || refDispositivo(d);

/* --------------------------------------------------------------- abertura */
export async function lerMeta() {
  if (metaBase) return metaBase;
  try {
    const r = await fetch("dados/meta.json", { cache: "no-cache" });
    if (r.ok) metaBase = await r.json();
  } catch (e) { /* offline: o service worker devolve a última cópia */ }
  return metaBase;
}

export async function abrirBase(aoProgredir = () => {}) {
  if (db) return db;
  const meta = await lerMeta();
  if (!meta || !meta.versao) throw new Error("A base ainda não foi publicada (dados/meta.json ausente).");
  const [sqlite3, bytes] = await Promise.all([
    sqlite3InitModule({ print: () => {}, printErr: () => {} }),
    baixar(`dados/atas.db.gz?v=${encodeURIComponent(meta.versao)}`, meta.bytes_gz, aoProgredir),
  ]);
  sqlite3.capi.sqlite3_js_posix_create_file("/atas.db", bytes);
  db = new sqlite3.oo1.DB("/atas.db", "r");
  db.createFunction({ name: "chave", xFunc: (_ctx, s) => chave(s), deterministic: true });
  return db;
}

async function baixar(url, totalEsperado, aoProgredir) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não foi possível baixar a base (${r.status}).`);
  const total = +r.headers.get("content-length") || totalEsperado || 0;
  const leitor = r.body.getReader();
  const partes = [];
  let recebido = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    recebido += value.length;
    aoProgredir(recebido, total);
  }
  let dados = new Uint8Array(recebido);
  let p = 0;
  for (const x of partes) { dados.set(x, p); p += x.length; }
  guardarNoCache(url, dados, r.headers.get("content-type"));
  if (dados[0] === 0x1f && dados[1] === 0x8b) { // gzip: descompacta no navegador
    const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream("gzip"));
    dados = new Uint8Array(await new Response(fluxo).arrayBuffer());
  }
  return dados;
}

/* Guarda a base baixada no mesmo cache do service worker: a 2ª visita não baixa de novo. */
async function guardarNoCache(url, bytes, tipo) {
  try {
    if (!("caches" in window) || r_guardado.has(url)) return;
    const c = await caches.open("atas-base");
    const abs = new URL(url, location.href).href;
    if (await c.match(abs)) return;
    for (const k of await c.keys()) if (k.url.includes("atas.db.gz") && k.url !== abs) await c.delete(k);
    await c.put(abs, new Response(bytes, { headers: { "content-type": tipo || "application/gzip" } }));
    r_guardado.add(url);
  } catch (e) { /* sem cache: tudo bem */ }
}
const r_guardado = new Set();

export const linhas = (sql, bind = []) => db.exec({ sql, ...(bind.length ? { bind } : {}), rowMode: "object", returnValue: "resultRows" });
const um = (sql, bind = []) => linhas(sql, bind)[0] || null;
const valor = (sql, bind = []) => (bind.length ? db.selectValue(sql, bind) : db.selectValue(sql));
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const hoje = () => new Date().toISOString().slice(0, 10);

/* --------------------------------------------------------------- eventos */
export function eventos() {
  return memo("eventos", () => {
    const evs = linhas(`SELECT e.*, a.titulo AS ata_titulo, a.tipo_reuniao AS ata_tipo
                        FROM evento e JOIN ata a ON a.id = e.ata_id ORDER BY e.data, e.id`);
    const porId = new Map(evs.map((e) => { e.dispositivos = []; e.penalidades = []; e.presentes = []; e.impedidos = []; return [e.id, e]; }));
    for (const d of linhas("SELECT d.*, nd.titulo, nd.resumo FROM evento_dispositivo d LEFT JOIN norma_dispositivo nd ON nd.id = d.dispositivo_id")) {
      d.norma_grupo = normaGrupo(d.norma); d.rotulo = rotuloDispositivo(d); d.chave = chaveDispositivo(d);
      d.ref = refDispositivo(d); d.nome = nomeDispositivo(d);
      porId.get(d.evento_id)?.dispositivos.push(d);
    }
    for (const p of linhas("SELECT * FROM penalidade")) porId.get(p.evento_id)?.penalidades.push(p);
    for (const p of linhas("SELECT * FROM evento_presenca")) {
      p.chave = chave(p.nome);
      const e = porId.get(p.evento_id); if (!e) continue;
      (p.papel === "impedido" ? e.impedidos : e.presentes).push(p);
    }
    agrupar(evs);
    return evs;
  });
}

/* Liga eventos ao mesmo processo: SEI; senão família+número; e números que
   aparecem junto de um SEI (inclusive como numeração anterior). */
function agrupar(evs) {
  const porNum = new Map(), porAnterior = new Map();
  for (const e of evs) {
    if (!e.sei) continue;
    if (e.numero_interno) { const k = `${familia(e.rotulo_processo)}:${numNorm(e.numero_interno)}`; if (!porNum.has(k)) porNum.set(k, e.sei); }
    if (e.numeracao_anterior) { const k = numNorm(e.numeracao_anterior); if (!porAnterior.has(k)) porAnterior.set(k, e.sei); }
  }
  const grupos = new Map();
  for (const e of evs) {
    e.vinculo = null;
    let k;
    if (e.sei) k = "sei:" + e.sei;
    else if (e.numero_interno) {
      const fk = `${familia(e.rotulo_processo)}:${numNorm(e.numero_interno)}`;
      if (porNum.has(fk)) { k = "sei:" + porNum.get(fk); e.vinculo = "mesmo número"; }
      else if (porAnterior.has(numNorm(e.numero_interno))) { k = "sei:" + porAnterior.get(numNorm(e.numero_interno)); e.vinculo = "numeração anterior"; }
      else k = "num:" + fk;
    } else k = "ev:" + e.id;
    e.processo = k;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(e);
  }
  cache.set("grupos", grupos);
}
export const grupos = () => { eventos(); return cache.get("grupos"); };

export const RESULTADOS = ["abertura_processo_etico", "arquivamento", "condenacao", "absolvicao", "acordo_homologado"];

function resumoProcesso(k, evs) {
  evs = [...evs].sort((a, b) => (a.data || "").localeCompare(b.data || "") || a.id - b.id);
  const ult = evs[evs.length - 1];
  const vistos = new Set(), numeros = [];
  for (const e of evs) {
    if (!e.numero_interno) continue;
    const kk = familia(e.rotulo_processo) + numNorm(e.numero_interno);
    if (vistos.has(kk)) continue;
    vistos.add(kk);
    numeros.push(`${e.rotulo_processo || ""} ${e.numero_interno}`.trim());
  }
  const nums = new Set(evs.filter((e) => e.numero_interno).map((e) => numNorm(e.numero_interno)));
  const disp = [], dispVistos = new Set();
  for (const e of evs) for (const d of e.dispositivos) if (!dispVistos.has(d.chave)) { dispVistos.add(d.chave); disp.push(d); }
  const primeiro = evs.find((e) => e.rotulo_processo) || evs[0];
  return {
    chave: k, sei: evs.find((e) => e.sei)?.sei || null, numeros,
    anteriores: [...new Set(evs.map((e) => e.numeracao_anterior).filter((n) => n && !nums.has(numNorm(n))))],
    familia: primeiro.rotulo_processo ? ROTULO_FAMILIA[familia(primeiro.rotulo_processo)] : null,
    familiaId: familia(primeiro.rotulo_processo),
    n_eventos: evs.length, primeira: evs[0].data, ultima: ult.data,
    ultimo_tipo: ult.tipo_evento, ultimo_resultado: ult.resultado, ultimo_parecer: ult.parecer, ultima_decisao: ult.decisao,
    resultados: evs.map((e) => e.resultado),
    penalidades: [...new Set(evs.flatMap((e) => e.penalidades.map((p) => p.tipo)).filter(Boolean))].sort(),
    dispositivos: disp, eventos: evs,
  };
}

/* ---------------------------------------------------------------- início */
export function resumo() {
  return memo("resumo", () => {
    const evs = eventos();
    const porAno = new Map();
    for (const e of evs) {
      const a = (e.data || "????").slice(0, 4);
      if (!porAno.has(a)) porAno.set(a, Object.fromEntries([...RESULTADOS, "outros"].map((r) => [r, 0])));
      porAno.get(a)[RESULTADOS.includes(e.resultado) ? e.resultado : "outros"]++;
    }
    const disp = new Map();
    for (const e of evs) {
      const vistos = new Set();
      for (const d of e.dispositivos) {
        if (vistos.has(d.chave)) continue;
        vistos.add(d.chave);
        const x = disp.get(d.chave) || { chave: d.chave, norma: d.norma_grupo, artigo: artigoNorm(d.artigo), alinea: alineaNorm(d.alinea),
          rotulo: d.rotulo, ref: d.ref, titulo: d.titulo, nome: d.nome, resumo: d.resumo, condenacoes: 0, citacoes: 0 };
        if (!x.titulo && d.titulo) Object.assign(x, { titulo: d.titulo, nome: d.nome, resumo: d.resumo });
        x.citacoes++;
        if (e.resultado === "condenacao") x.condenacoes++;
        disp.set(d.chave, x);
      }
    }
    const pens = new Map();
    for (const e of evs) for (const t of new Set(e.penalidades.map((p) => p.tipo))) pens.set(t, (pens.get(t) || 0) + 1);
    const fila = new Map();
    for (const e of evs) {
      if (e.tipo_evento !== "leitura_parecer" || !e.numero_interno || familia(e.rotulo_processo) === "proc") continue;
      const n = numNorm(e.numero_interno);
      if (!n || !n.includes("/")) continue;
      const lin = (e.data || "").slice(0, 4), col = n.split("/")[1];
      if (!fila.has(lin)) fila.set(lin, {});
      fila.get(lin)[col] = (fila.get(lin)[col] || 0) + 1;
    }
    const t = (sql) => valor(sql);
    return {
      totais: {
        atas: t("SELECT COUNT(*) FROM ata"), atas_2019: t("SELECT COUNT(*) FROM ata WHERE ano >= 2019"),
        documentos: t("SELECT COUNT(*) FROM documento"),
        docs_pdf: t("SELECT COUNT(*) FROM documento WHERE texto_origem='pdf'"),
        docs_agente: t("SELECT COUNT(*) FROM documento WHERE texto_origem='agente'"),
        eventos: evs.length, processos: grupos().size,
        com_penalidade: evs.filter((e) => e.penalidades.length).length,
        movimentos: t("SELECT COUNT(*) FROM comissao_movimento"),
        comissoes: comissoes().length,
      },
      eventos_ano: [...porAno.entries()].sort().map(([ano, v]) => ({ ano, ...v })),
      dispositivos: [...disp.values()].filter((d) => d.condenacoes).sort((a, b) => b.condenacoes - a.condenacoes || b.citacoes - a.citacoes).slice(0, 12),
      penalidades: [...pens.entries()].sort((a, b) => b[1] - a[1]).map(([tipo, n]) => ({ tipo, n })),
      fila: [...fila.entries()].sort().map(([ano, anos]) => ({ ano, anos })),
      ultimas: [...evs].sort((a, b) => (b.data || "").localeCompare(a.data || "") || b.id - a.id).slice(0, 8),
    };
  });
}

export function ultimaAta() {
  return um("SELECT id, data, titulo FROM ata WHERE data <= ? ORDER BY data DESC, id DESC LIMIT 1", [hoje()]);
}
export const metaLocal = (k) => valor("SELECT valor FROM meta WHERE chave=?", [k]);

/* ---------------------------------------------------------------- atas */
export function filtrosAtas() {
  return memo("filtrosAtas", () => ({
    anos: linhas("SELECT ano, COUNT(*) AS n FROM ata WHERE ano IS NOT NULL GROUP BY ano ORDER BY ano DESC"),
  }));
}
export function mesesDoAno(ano) {
  const r = linhas("SELECT CAST(substr(data,6,2) AS INTEGER) AS mes, COUNT(*) AS n FROM ata WHERE ano=? GROUP BY mes", [+ano]);
  const v = Array(12).fill(0); r.forEach((x) => { if (x.mes >= 1 && x.mes <= 12) v[x.mes - 1] = x.n; });
  return v;
}
export function tiposReuniao(ano) {
  return linhas(`SELECT coalesce(tipo_reuniao,'(sem tipo)') AS tipo, COUNT(*) AS n FROM ata ${ano ? "WHERE ano=?" : ""}
                 GROUP BY 1 ORDER BY n DESC`, ano ? [+ano] : []);
}

function seisContendo(trecho, limite = 20) {
  const dig = (trecho || "").replace(/\D/g, "");
  if (dig.length < 8 || /[^\d.\/-]/.test(trecho)) return [];
  return linhas(`SELECT sei FROM processo WHERE replace(replace(replace(sei, '.', ''), '/', ''), '-', '') LIKE ? AND sei <> ? LIMIT ?`,
    [`%${dig}%`, trecho, limite]).map((r) => r.sei);
}

export function consultaFts(texto) {
  const partes = [];
  for (let tok of (texto || "").match(/"[^"]+"|\S+/g) || []) {
    const prefixo = tok.endsWith("*") && !tok.startsWith('"');
    tok = tok.replace(/^"|"$/g, "").replace(/\*$/, "").replace(/"/g, '""').trim();
    if (!tok) continue;
    const seis = seisContendo(tok);
    partes.push(seis.length ? `(${[tok, ...seis].map((s) => `"${s}"`).join(" OR ")})` : `"${tok}"${prefixo ? "*" : ""}`);
  }
  return partes.join(" ");
}

export function atas({ q = "", ano = "", mes = "", tipos = [], comDel = false, comMov = false, comTransc = false, ordem = "relevancia", pag = 1, porPag = 25 } = {}) {
  const f = ["1=1"], p = [];
  if (ano) { f.push("a.ano = ?"); p.push(+ano); }
  if (mes) { f.push("CAST(substr(a.data,6,2) AS INTEGER) = ?"); p.push(+mes); }
  if (tipos.length) { f.push(`coalesce(a.tipo_reuniao,'(sem tipo)') IN (${tipos.map(() => "?").join(",")})`); p.push(...tipos); }
  if (comDel) f.push("EXISTS(SELECT 1 FROM evento e WHERE e.ata_id=a.id)");
  if (comMov) f.push("EXISTS(SELECT 1 FROM comissao_movimento m WHERE m.ata_id=a.id)");
  if (comTransc) f.push("EXISTS(SELECT 1 FROM documento_origem o JOIN documento d ON d.sha256=o.sha256 WHERE o.ata_id=a.id AND d.texto_origem='agente')");
  const colunas = `a.id, a.data, a.titulo, a.tipo_reuniao, a.carater, a.ano,
      (SELECT COUNT(*) FROM evento e WHERE e.ata_id=a.id) AS n_eventos,
      (SELECT COUNT(*) FROM comissao_movimento m WHERE m.ata_id=a.id) AS n_movimentos,
      (SELECT COUNT(DISTINCT sha256) FROM documento_origem o WHERE o.ata_id=a.id) AS n_docs,
      EXISTS(SELECT 1 FROM documento_origem o JOIN documento d ON d.sha256=o.sha256 WHERE o.ata_id=a.id AND d.texto_origem='agente') AS transcrita`;
  const where = f.join(" AND ");
  if (!q.trim()) {
    const total = valor(`SELECT COUNT(*) FROM ata a WHERE ${where}`, p);
    const itens = linhas(`SELECT ${colunas} FROM ata a WHERE ${where} ORDER BY a.data DESC, a.id DESC LIMIT ? OFFSET ?`, [...p, porPag, (pag - 1) * porPag]);
    return { total, itens, pag, paginas: Math.ceil(total / porPag) };
  }
  const consulta = consultaFts(q);
  if (!consulta) return { total: 0, itens: [], pag: 1, paginas: 0 };
  const rank = new Map(), trechos = new Map();
  const add = (id, s, t) => { rank.set(id, Math.min(rank.get(id) ?? 0, s)); if (!trechos.has(id)) trechos.set(id, []); trechos.get(id).push(t); };
  try {
    for (const r of linhas(`SELECT rowid, bm25(ata_fts) AS s, snippet(ata_fts, -1, char(1), char(2), '…', 18) AS sn
                            FROM ata_fts WHERE ata_fts MATCH ? ORDER BY s LIMIT 800`, [consulta]))
      add(r.rowid, r.s, { fonte: "página da ata", trecho: r.sn });
    for (const r of linhas(`SELECT d.sha256, d.texto_origem, bm25(documento_fts) AS s, snippet(documento_fts, 0, char(1), char(2), '…', 18) AS sn
                            FROM documento_fts JOIN documento d ON d.rowid = documento_fts.rowid
                            WHERE documento_fts MATCH ? ORDER BY s LIMIT 800`, [consulta]))
      for (const o of linhas("SELECT DISTINCT ata_id FROM documento_origem WHERE sha256=?", [r.sha256]))
        add(o.ata_id, r.s, { fonte: r.texto_origem === "agente" ? "PDF transcrito" : "PDF", trecho: r.sn });
  } catch (e) {
    return { erro: "Não entendi a busca: " + e.message, total: 0, itens: [], pag: 1, paginas: 0 };
  }
  if (!rank.size) return { total: 0, itens: [], pag: 1, paginas: 0 };
  const ids = [...rank.keys()];
  let todas = linhas(`SELECT ${colunas} FROM ata a WHERE ${where} AND a.id IN (${ids.map(() => "?").join(",")})`, [...p, ...ids]);
  if (ordem === "data") todas.sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  else todas.sort((a, b) => rank.get(a.id) - rank.get(b.id));
  const total = todas.length;
  const itens = todas.slice((pag - 1) * porPag, pag * porPag);
  itens.forEach((a) => { a.trechos = (trechos.get(a.id) || []).slice(0, 3); });
  return { total, itens, pag, paginas: Math.ceil(total / porPag) };
}

export function ata(id) {
  const a = um("SELECT * FROM ata WHERE id=?", [+id]);
  if (!a) return null;
  a.participantes = linhas(`SELECT p.id, p.nome, chave(p.nome) AS chave FROM ata_participante ap JOIN pessoa p ON p.id=ap.pessoa_id
                            WHERE ap.ata_id=? ORDER BY p.nome`, [a.id]);
  a.documentos = linhas(`SELECT d.sha256, d.paginas, d.texto_origem, d.bytes, MIN(o.caminho) AS caminho, MIN(o.url) AS url, MIN(o.dia_data) AS dia
                         FROM documento_origem o JOIN documento d ON d.sha256=o.sha256 WHERE o.ata_id=? GROUP BY d.sha256 ORDER BY dia`, [a.id]);
  a.eventos = eventos().filter((e) => e.ata_id === a.id);
  a.movimentos = linhas(`SELECT m.*, c.nome AS comissao, chave(c.nome) AS comissao_chave, chave(m.pessoa) AS pessoa_chave
                         FROM comissao_movimento m JOIN comissao c ON c.id=m.comissao_id WHERE m.ata_id=? ORDER BY m.id`, [a.id]);
  a.seis = linhas(`SELECT pm.sei, pm.fonte FROM processo_mencao pm JOIN processo p ON p.sei=pm.sei
                   WHERE pm.ata_id=? AND p.prefixo='570500152' ORDER BY pm.sei`, [a.id]);
  a.anterior = valor("SELECT id FROM ata WHERE (data, id) < (?, ?) ORDER BY data DESC, id DESC LIMIT 1", [a.data, a.id]) ?? null;
  a.proxima = valor("SELECT id FROM ata WHERE (data, id) > (?, ?) AND data <= ? ORDER BY data, id LIMIT 1", [a.data, a.id, hoje()]) ?? null;
  return a;
}
export const documento = (sha) => um("SELECT sha256, paginas, texto_origem, texto FROM documento WHERE sha256=?", [sha]);

/* ------------------------------------------------------------- processos */
export function processos(f = {}) {
  const g = grupos();
  let lista = memo("listaProcessos", () => [...g.entries()].map(([k, v]) => resumoProcesso(k, v)));
  const texto = chave(f.q);
  if (texto) {
    const dig = (f.q || "").replace(/\D/g, "");
    lista = lista.filter((p) => {
      const alvo = chave([p.sei || "", ...p.numeros, ...p.anteriores, p.ultimo_parecer || "", p.ultima_decisao || ""].join(" "));
      if (alvo.includes(texto)) return true;
      return dig.length >= 4 && [p.sei || "", ...p.numeros, ...p.anteriores].join(" ").replace(/\D/g, "").includes(dig);
    });
  }
  if (f.resultado) lista = lista.filter((p) => p.resultados.includes(f.resultado) || (f.resultado === "outros" && p.resultados.some((r) => !RESULTADOS.includes(r))));
  if (f.ano) lista = lista.filter((p) => p.eventos.some((e) => (e.data || "").startsWith(f.ano)));
  if (f.familia) lista = lista.filter((p) => p.familiaId === f.familia);
  if (f.pen) lista = lista.filter((p) => p.penalidades.includes(f.pen));
  if (f.disp) lista = lista.filter((p) => p.eventos.some((e) => e.dispositivos.some((d) => d.chave === f.disp)));
  return [...lista].sort((a, b) => (b.ultima || "").localeCompare(a.ultima || ""));
}
export function anosEventos() {
  return memo("anosEv", () => [...new Set(eventos().map((e) => (e.data || "").slice(0, 4)).filter(Boolean))].sort().reverse());
}
export function processo(k) {
  const g = grupos().get(k);
  if (!g) return null;
  const r = resumoProcesso(k, g);
  r.mencoes = r.sei ? linhas(`SELECT pm.ata_id, pm.fonte, a.data, a.titulo FROM processo_mencao pm JOIN ata a ON a.id=pm.ata_id
                              WHERE pm.sei=? ORDER BY a.data`, [r.sei]) : [];
  r.etapas = etapas(r);
  return r;
}

/* Etapas do Código de Processamento Disciplinar que aparecem em deliberações. */
function etapas(p) {
  const evs = p.eventos;
  const fmt = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
  const med = evs.filter((e) => e.tipo_evento === "acordo_mediacao");
  const par = evs.filter((e) => e.tipo_evento === "leitura_parecer");
  const jul = evs.filter((e) => e.tipo_evento === "julgamento");
  const rec = evs.filter((e) => e.tipo_evento === "recurso");
  const arquivado = evs.some((e) => e.resultado === "arquivamento") && !evs.some((e) => e.resultado === "abertura_processo_etico" && e.data >= (evs.find((x) => x.resultado === "arquivamento").data || ""));
  const acordo = med.some((e) => e.resultado === "acordo_homologado");
  const aberto = evs.some((e) => e.resultado === "abertura_processo_etico") || p.familiaId === "proc" || jul.length > 0;
  const lista = [];
  lista.push({ titulo: p.familiaId === "inv" ? "Processo investigativo" : p.familiaId === "proc" ? "Origem" : "Representação",
               det: p.numeros[0] || p.sei || "", estado: "feito" });
  lista.push(med.length
    ? { titulo: "Mediação", det: med.map((e) => `${fmt(e.data)} ${e.resultado === "acordo_homologado" ? "acordo homologado" : "não homologado"}`).join(" · "), estado: "feito" }
    : { titulo: "Mediação", det: "sem registro em ata", estado: "pulado" });
  if (par.length) {
    const u = par[par.length - 1];
    lista.push({ titulo: "Parecer em plenária", det: `${fmt(u.data)}: ${u.parecer || u.decisao || ""}`.trim(), estado: "feito" });
  } else lista.push({ titulo: "Parecer em plenária", det: p.familiaId === "proc" ? "anterior às atas da base" : "aguardando leitura", estado: p.familiaId === "proc" ? "pulado" : "atual" });
  const fim = arquivado && !aberto ? "arquivado" : acordo && !aberto ? "acordo" : null;
  if (fim) {
    lista.push({ titulo: "Processo ético", det: fim === "arquivado" ? "não se aplica (arquivado)" : "não se aplica (acordo)", estado: "nao" });
    lista.push({ titulo: "Julgamento", det: "não se aplica", estado: "nao" });
  } else {
    lista.push({ titulo: "Processo ético", det: aberto ? (jul.length ? "instruído" : "instrução: sem registro em ata") : "depende do parecer", estado: aberto ? (jul.length ? "feito" : "atual") : "futuro" });
    const uj = jul[jul.length - 1];
    lista.push(uj ? { titulo: "Julgamento", det: `${fmt(uj.data)}: ${uj.decisao || uj.resultado || ""}`, estado: "feito" }
                  : { titulo: "Julgamento", det: "sem data", estado: "futuro" });
  }
  if (rec.length) lista.push({ titulo: "Recurso", det: rec.map((e) => fmt(e.data)).join(" · "), estado: "feito" });
  return lista;
}

/* ------------------------------------------------------------ acompanhar */
export const RX_SEI = /\b\d{9}\.\d{6}\/\d{4}-\d{2}\b/;
export function statusSeguido(s) {
  const achados = new Map();
  const g = grupos();
  if (s.sei && g.has("sei:" + s.sei)) achados.set("sei:" + s.sei, g.get("sei:" + s.sei));
  if (s.numero) {
    const n = numNorm(s.numero);
    for (const [k, evs] of g)
      if (evs.some((e) => e.numero_interno && numNorm(e.numero_interno) === n && (!s.tipo || familia(e.rotulo_processo) === s.tipo))) achados.set(k, evs);
  }
  const evs = [...achados.values()].flat().sort((a, b) => (a.data || "").localeCompare(b.data || ""));
  const mencoes = s.sei ? linhas(`SELECT pm.ata_id, a.data, a.titulo, pm.fonte FROM processo_mencao pm JOIN ata a ON a.id=pm.ata_id
                                  WHERE pm.sei=? ORDER BY a.data`, [s.sei]) : [];
  const ult = evs[evs.length - 1];
  return { processos: [...achados.keys()], n_eventos: evs.length, n_mencoes: mencoes.length, ultimo: ult || null, mencoes };
}

/* -------------------------------------------------------------- comissões */
function movimentosTodos() {
  return memo("movs", () => linhas(`SELECT m.*, c.nome AS comissao, chave(c.nome) AS comissao_chave, chave(m.pessoa) AS pessoa_chave,
                                           a.titulo AS ata_titulo
                                    FROM comissao_movimento m JOIN comissao c ON c.id=m.comissao_id JOIN ata a ON a.id=m.ata_id
                                    ORDER BY m.data, m.id`));
}
function categoriaComissao(k) {
  if (k.includes("instrucao")) return "Instrução";
  if (k.includes("etica") || k.includes("disciplin")) return "Ética";
  if (k.includes("fiscaliza")) return "Orientação e fiscalização";
  if (k.includes("media") || k.includes("consensual") || k.includes("comscc")) return "Mediação";
  if (["mostra", "evento", "organizadora", "cientifica", "congresso", "seminario"].some((x) => k.includes(x))) return "Eventos";
  if (["politicas publicas", "controle social", "conselho", "intergestora", "forum"].some((x) => k.includes(x))) return "Políticas públicas";
  return "Outras";
}
function composicao(movs) {
  const estado = new Map();
  for (const m of [...movs].sort((a, b) => (a.data || "").localeCompare(b.data || "") || a.id - b.id)) {
    if (m.pessoa_chave) {
      estado.set(m.pessoa_chave, { nome: m.pessoa, chave: m.pessoa_chave, crp: m.crp, papel: m.papel,
        ativo: !["destituicao", "extincao"].includes(m.acao), desde: m.data, acao: m.acao, ata_id: m.ata_id });
    } else if (["destituicao", "extincao"].includes(m.acao)) {
      for (const v of estado.values()) if (v.ativo) Object.assign(v, { ativo: false, desde: m.data, acao: m.acao + "_geral", ata_id: m.ata_id });
    }
  }
  return [...estado.values()].sort((a, b) => (b.ativo - a.ativo) || (a.nome || "").localeCompare(b.nome || ""));
}
function gruposComissoes() {
  return memo("gruposCom", () => {
    const g = new Map();
    for (const m of movimentosTodos()) { if (!g.has(m.comissao_chave)) g.set(m.comissao_chave, []); g.get(m.comissao_chave).push(m); }
    return g;
  });
}
const nomeMaisComum = (lst) => { const c = new Map(); lst.forEach((n) => c.set(n, (c.get(n) || 0) + 1)); return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0]; };
export function comissoes() {
  return memo("comissoes", () => [...gruposComissoes().entries()].map(([k, movs]) => {
    const comp = composicao(movs);
    return { chave: k, nome: nomeMaisComum(movs.map((m) => m.comissao)), variantes: new Set(movs.map((m) => m.comissao)).size,
             categoria: categoriaComissao(k), movimentos: movs.length, pessoas: new Set(movs.map((m) => m.pessoa_chave).filter(Boolean)).size,
             ativos: comp.filter((c) => c.ativo).length, primeira: movs[0].data, ultima: movs[movs.length - 1].data };
  }).sort((a, b) => (b.ultima || "").localeCompare(a.ultima || "")));
}
export function comissao(k) {
  const movs = gruposComissoes().get(k);
  if (!movs) return null;
  return { chave: k, nome: nomeMaisComum(movs.map((m) => m.comissao)), variantes: [...new Set(movs.map((m) => m.comissao))],
           categoria: categoriaComissao(k), movimentos: [...movs].reverse(), composicao: composicao(movs) };
}

/* ---------------------------------------------------------------- pessoas */
function indicePessoas() {
  return memo("pessoas", () => {
    const p = new Map();
    const get = (k) => { if (!p.has(k)) p.set(k, { chave: k, nomes: [], crps: new Set(), movimentos: 0, comissoes: new Set(), presencas: 0, impedimentos: 0, atas: 0, ultima: "" }); return p.get(k); };
    for (const m of movimentosTodos()) {
      if (!m.pessoa_chave) continue;
      const x = get(m.pessoa_chave);
      x.nomes.push(m.pessoa.trim()); if (m.crp) x.crps.add(m.crp); x.movimentos++; x.comissoes.add(m.comissao_chave);
      if ((m.data || "") > x.ultima) x.ultima = m.data;
    }
    for (const e of eventos()) for (const pr of [...e.presentes, ...e.impedidos]) {
      if (!pr.chave) continue;
      const x = get(pr.chave); x.nomes.push(pr.nome.trim());
      pr.papel === "presente" ? x.presencas++ : x.impedimentos++;
      if ((e.data || "") > x.ultima) x.ultima = e.data;
    }
    for (const r of linhas(`SELECT p.nome, COUNT(*) AS n, MAX(a.data) AS u FROM ata_participante ap JOIN pessoa p ON p.id=ap.pessoa_id
                            JOIN ata a ON a.id=ap.ata_id GROUP BY p.id`)) {
      const x = get(chave(r.nome)); x.nomes.push(r.nome.trim()); x.atas += r.n; if ((r.u || "") > x.ultima) x.ultima = r.u;
    }
    return p;
  });
}
export function pessoas() {
  return memo("listaPessoas", () => [...indicePessoas().values()].map((x) => ({
    chave: x.chave, nome: nomeMaisComum(x.nomes), crps: [...x.crps].sort(), movimentos: x.movimentos, comissoes: x.comissoes.size,
    presencas: x.presencas, impedimentos: x.impedimentos, atas: x.atas, ultima: x.ultima,
  })).sort((a, b) => (b.movimentos + b.presencas + b.atas) - (a.movimentos + a.presencas + a.atas) || a.nome.localeCompare(b.nome)));
}
export function pessoa(k) {
  const x = indicePessoas().get(k);
  if (!x) return null;
  const movs = movimentosTodos().filter((m) => m.pessoa_chave === k).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  const part = [];
  for (const e of eventos()) {
    if (e.presentes.some((p) => p.chave === k)) part.push({ papel: "presente", e });
    if (e.impedidos.some((p) => p.chave === k)) part.push({ papel: "impedido", e });
  }
  part.sort((a, b) => (b.e.data || "").localeCompare(a.e.data || ""));
  const atasP = linhas(`SELECT a.id, a.data, a.titulo FROM ata_participante ap JOIN pessoa p ON p.id=ap.pessoa_id
                        JOIN ata a ON a.id=ap.ata_id WHERE chave(p.nome)=? ORDER BY a.data DESC`, [k]);
  const variantes = [...new Set(x.nomes)];
  return { chave: k, nome: nomeMaisComum(x.nomes), variantes, crps: [...x.crps].sort(), movimentos: movs, participacoes: part, atas: atasP };
}
