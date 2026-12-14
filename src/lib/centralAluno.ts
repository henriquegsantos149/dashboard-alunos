import { allPosRows, daysSince, getCol, parseDateBR, type SheetsData } from "@/lib/sheets";

export const stripAccents = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const looseKey = (s: string) => stripAccents(s).replace(/[^a-z0-9]/g, "");
const normEmail = (s: string) => (s || "").toLowerCase().trim();
export const onlyDigits = (s: string) => (s || "").replace(/\D/g, "");

export type CursoItem = {
  tipo: "Pós-Graduação" | "Extensão";
  nome: string;
  status?: string;
  dataInicio?: string;
  ultimoAcessoDias?: number | null;
};

export type Perfil = {
  key: string;
  nome: string;
  email: string;
  telefone: string;
  formacao: string;
  atuacao: string;
  renda: string;
  empresa: string;
  ehSomenteExtensao: boolean;
  cursos: CursoItem[];
  ultimoAcessoDias: number | null;
  observacao: string;
};

export const EMPRESA_COLS = [
  "Empresa que trabalha",
  "Você trabalha em alguma empresa? Se sim, qual?",
  "Voc? trabalha em alguma empresa? Se sim, qual?",
  "Empresa/Órgão/Instituição",
  "Empresa / Órgão / Instituição",
  "Instituição/Empresa",
  "Empresa",
  "Instituição",
  "Órgão",
  "Orgao",
];

const MOJIBAKE: [RegExp, string][] = [
  [/Ã£/g, "ã"], [/Ãµ/g, "õ"], [/Ã§/g, "ç"], [/Ã¡/g, "á"], [/Ã©/g, "é"], [/Ã­/g, "í"],
  [/Ã³/g, "ó"], [/Ãº/g, "ú"], [/Ã¢/g, "â"], [/Ãª/g, "ê"], [/Ã´/g, "ô"], [/Ã /g, "à"],
  [/Ã‡/g, "Ç"], [/Ãƒ/g, "Ã"], [/Ã•/g, "Õ"], [/Â/g, ""],
  [/&aacute;/gi, "á"], [/&eacute;/gi, "é"], [/&iacute;/gi, "í"], [/&oacute;/gi, "ó"],
  [/&uacute;/gi, "ú"], [/&atilde;/gi, "ã"], [/&otilde;/gi, "õ"], [/&ccedil;/gi, "ç"],
  [/&amp;/gi, "&"], [/&nbsp;/gi, " "],
];

const PALAVRAS_ACENTO: [RegExp, string][] = [
  [/\bN\?o\b/gi, "Não"],
  [/\bS\?o\b/gi, "São"],
  [/\bP\?blic([oa]s?)\b/gi, "Públic$1"],
  [/\bA\?\?o\b/gi, "Ação"],
  [/\bA\?\?es\b/gi, "Ações"],
  [/\bSa\?de\b/gi, "Saúde"],
  [/\bEduca\?\?o\b/gi, "Educação"],
  [/\bGest\?o\b/gi, "Gestão"],
  [/\bFundac\?o\b/gi, "Fundação"],
  [/\bFunda\?\?o\b/gi, "Fundação"],
  [/\bAssoc\?o\b/gi, "Associação"],
  [/\bAssocia\?\?o\b/gi, "Associação"],
  [/\bAmbient\?l\b/gi, "Ambiental"],
  [/\bTecnol\?gic([oa]s?)\b/gi, "Tecnológic$1"],
  [/\bAgr\?cola\b/gi, "Agrícola"],
  [/\bT\?cnic([oa]s?)\b/gi, "Técnic$1"],
  [/\bP\?s[- ]?Gradua\?\?o\b/gi, "Pós-Graduação"],
  [/\bP\?s\b/gi, "Pós"],
  [/\bAgncia\b/gi, "Agência"],
  [/\bAg\?ncia\b/gi, "Agência"],
  [/\bSanitria\b/gi, "Sanitária"],
  [/\bSanit\?ria\b/gi, "Sanitária"],
  [/(^|[^\p{L}])\?rg[aã\?]o(s?)(?=[^\p{L}]|$)/giu, "$1Órgão$2"],
  [/\bInstitui\?\?o\b/gi, "Instituição"],
  [/\bH\?dric([oa]s?)\b/gi, "Hídric$1"],
  [/\bServi\?os\b/gi, "Serviços"],
  [/\bServi\?o\b/gi, "Serviço"],
  [/\bCom\?rcio\b/gi, "Comércio"],
  [/\bInd\?stria\b/gi, "Indústria"],
  [/\bMinera\?\?o\b/gi, "Mineração"],
  [/\bConsult\?ria\b/gi, "Consultoria"],
  [/\bUni\?o\b/gi, "União"],
  [/\bPatrim\?nio\b/gi, "Patrimônio"],
  [/\bHist\?ric([oa]s?)\b/gi, "Históric$1"],
  [/\bArt\?stic([oa]s?)\b/gi, "Artístic$1"],
  [/\bCons\?rcio\b/gi, "Consórcio"],
  [/\bPol\?cia\b/gi, "Polícia"],
  [/\bBioinova\?\?o\b/gi, "Bioinovação"],
];

function fixTextEncoding(raw: string): string {
  let t = raw ?? "";
  for (const [re, rep] of MOJIBAKE) t = t.replace(re, rep);
  for (const [re, rep] of PALAVRAS_ACENTO) t = t.replace(re, rep);
  t = t.replace(/\uFFFD/g, "");
  return t.replace(/\s+/g, " ").trim();
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "em", "para", "a", "o", "no", "na", "por"]);
const SIGLAS_CURTAS = /^[A-Z0-9&./-]{2,6}$/;

function formatEmpresaCase(t: string): string {
  const letters = t.replace(/[^\p{L}]/gu, "");
  if (!letters) return t;
  const isAllUpper = letters === letters.toUpperCase();
  const isAllLower = letters === letters.toLowerCase();
  if (!isAllUpper && !isAllLower) return t;

  if (isAllUpper && t.length <= 6 && !t.includes(" ")) return t;

  return t
    .split(" ")
    .map((w, idx) => {
      if (!w) return w;
      const wLow = w.toLowerCase();
      if (idx > 0 && MINUSCULAS.has(wLow)) return wLow;
      if (isAllUpper && SIGLAS_CURTAS.test(w) && !MINUSCULAS.has(wLow)) {
        // Preserva siglas conhecidas (ex.: IPHAN, IBAMA, LTDA, MT, PR), mas normaliza palavras comuns como SIM/EMPRESA
        if (/^(LTDA|S\/A|S\.A\.?|EIRELI|ME|EPP|IBAMA|ICMBIO|IPHAN|CETESB|INCRA|CBTU|CDHU|DNIT|UF[A-Z]{1,3}|IF[A-Z]{2,3}|[A-Z]{2})$/.test(w)) {
          return w;
        }
      }
      return wLow.charAt(0).toUpperCase() + wLow.slice(1);
    })
    .join(" ");
}

const INVALID_EXACT = new Set([
  "nao", "n", "sim", "s", "nenhum", "nenhuma", "n/a", "na", "nd", "-", "--", "---", ".",
  "nao trabalho", "nao possuo", "nao tenho", "nao se aplica", "nao informado", "nao pretendo informar",
  "prefiro nao informar", "ainda nao", "por enquanto nao", "no momento nao", "momento nao",
  "nao no momento", "nao atualmente", "desempregado", "desempregada", "aposentado", "aposentada",
  "sem vinculo", "sem emprego", "sem empresa", "autonomo", "autonoma", "freelancer", "freela",
  "profissional liberal", "conta propria", "estudante", "clt", "pj", "mei", "sou mei", "sou pj",
  "0", "xxx", "teste", "confidencial", "sigilo", "nada", "sem", "empresa", "trabalho", "outro", "outros",
  "varias", "diversas", "atualmente", "em casa", "home office", "eu mesmo", "eu mesma",
  "minha empresa", "propria", "empresa propria", "particular",
]);

function isNonEmpresaAnswer(raw: string): boolean {
  const s = stripAccents(raw);
  if (!s) return true;
  if (INVALID_EXACT.has(s)) return true;

  // Respostas que começam com "não ..." sem indicar órgão/prefeitura/instituição
  if (/^nao\b/.test(s) && !/(prefeitura|orgao|secretaria|servico publico|instituicao|universidade|faculdade)/.test(s)) {
    return true;
  }

  return (
    /^(ainda\s+nao|por\s+enquanto\s+nao|no\s+momento\s+nao)\b/.test(s) ||
    /^(nao\s+(trabalho|possuo|tenho|pretendo|se\s+aplica))\b/.test(s) ||
    /^(prefiro\s+nao|sem\s+(vinculo|emprego|empresa)|em\s+busca\s+de)\b/.test(s) ||
    /^(sou\s+(autonom|freelanc|estudante|mei\b|pj\b|aposentad|desempregad))/.test(s) ||
    /^(desempregad|aposentad|freelanc|autonom)/.test(s)
  );
}

/**
 * Limpa e normaliza o nome da empresa/órgão/instituição informado pelo aluno,
 * descartando respostas negativas ou genéricas de ausência de vínculo.
 */
export function cleanEmpresaCentral(raw: string): string {
  let t = fixTextEncoding(raw || "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();
  if (!t) return "";
  if (/https?:\/\/|www\.|@/i.test(t)) return "";
  if (isNonEmpresaAnswer(t)) return "";

  // Caso especial: "Não. Órgão público. Prefeitura" -> remove apenas o "Não." inicial
  t = t.replace(/^(n[aã]o)[.,;:\s]+(?=(órgão|orgao|prefeitura|secretaria|serviço|servico|instituição|instituicao|universidade|faculdade))/i, "");
  t = t.replace(/^(sim[,.;:\-–]?\s*)+/i, "");
  t = t.replace(
    /^(trabalho|atuo|sou atualmente|atuo como|trabalho como|faço estágio|faco estagio|estágio|estagio)\s+(na|no|em|para|pela|pelo)\s+/i,
    "",
  );
  t = t.replace(/^(empresa|órgão|orgao|instituição|instituicao)\s*[:\-–]\s*/i, "");
  t = t.replace(/^(na|no|em)\s+/i, "");
  t = t.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}).\]]+$/u, "").trim();
  t = t.replace(/\s{2,}/g, " ").trim();

  if (!t || !/\p{L}/u.test(t) || t.replace(/[^\p{L}]/gu, "").length < 2) return "";
  if (isNonEmpresaAnswer(t)) return "";

  return formatEmpresaCase(t);
}

function sanitize(s: string): string {
  const t = (s || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  return t
    .toLowerCase()
    .replace(/(^|[\s\-/(])([a-zà-ÿ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function formatPhone(raw: string): string {
  const d = onlyDigits(raw);
  if (!d) return "";
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    const rest = d.slice(2);
    const ddd = rest.slice(0, 2);
    const num = rest.slice(2);
    const mid = num.length === 9 ? num.slice(0, 5) : num.slice(0, 4);
    const end = num.length === 9 ? num.slice(5) : num.slice(4);
    return `+55 (${ddd}) ${mid}-${end}`;
  }
  if (d.length === 11) return `+55 (${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `+55 (${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw;
}

function matchStatus(raw: string): string {
  const v = stripAccents(raw);
  if (!v) return "";
  if (v.includes("pre-confirm") || v.includes("preconfirm")) return "Pré-confirmada";
  if (v.includes("ativa")) return "Ativa";
  if (v.includes("cancel")) return "Cancelada";
  if (v.includes("nao conclu")) return "Não concluída";
  if (v.includes("conclu")) return "Concluída";
  if (v.includes("formando")) return "Formando";
  if (v.includes("indefer")) return "Indeferida";
  return raw || "";
}

export function buildPerfisCentral(
  data?: SheetsData,
  oldFormData: Record<string, string>[] = [],
): Perfil[] {
  if (!data) return [];

  const byKey = new Map<string, Perfil>();
  const emailIndex = new Map<string, string>(); // email -> key
  const nameIndex = new Map<string, string>(); // nameKey -> key

  function resolveKey(email: string, nome: string): string {
    const ek = email ? normEmail(email) : "";
    const nk = nome ? looseKey(nome) : "";
    if (ek && emailIndex.has(ek)) return emailIndex.get(ek)!;
    if (!ek && nk && nameIndex.has(nk)) return nameIndex.get(nk)!;
    const key = ek ? "e:" + ek : "n:" + nk;
    if (ek) emailIndex.set(ek, key);
    if (nk) nameIndex.set(nk, key);
    return key;
  }

  function ensure(email: string, nome: string): Perfil {
    const key = resolveKey(email, nome);
    let p = byKey.get(key);
    if (!p) {
      p = {
        key,
        nome: sanitize(nome) || "(sem nome)",
        email: normEmail(email),
        telefone: "",
        formacao: "",
        atuacao: "",
        renda: "",
        empresa: "",
        ehSomenteExtensao: true,
        cursos: [],
        ultimoAcessoDias: null,
        observacao: "",
      };
      byKey.set(key, p);
    } else {
      if (!p.nome || p.nome === "(sem nome)") p.nome = sanitize(nome) || p.nome;
      if (!p.email && email) p.email = normEmail(email);
    }
    return p;
  }

  function findExisting(email: string, nome: string): Perfil | undefined {
    const ek = email ? normEmail(email) : "";
    const nk = nome ? looseKey(nome) : "";
    const key = (ek && emailIndex.get(ek)) || (nk && nameIndex.get(nk)) || "";
    return key ? byKey.get(key) : undefined;
  }

  // 1) Pós/MBA — fonte primária dos cursos de pós
  for (const r of allPosRows(data)) {
    const curso = (r as any)._curso as string;
    const nome = getCol(r, ["Aluno(a)", "Nome do Aluno", "Aluno", "Nome"]).trim();
    const email = getCol(r, ["E-mail", "Email"]).trim();
    const tel = getCol(r, ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"]).trim();
    const status = matchStatus(getCol(r, ["Status de Matrícula"]));
    const inicioRaw = getCol(r, ["Data de Início", "Data de início", "Início", "Data de Matrícula"]).trim();
    const ultAcessoDate = parseDateBR(getCol(r, ["Último Acesso", "Último acesso"]));
    const ultDias = daysSince(ultAcessoDate);
    const formacao = getCol(r, ["Formação", "Formação Acadêmica"]);
    const empresa = cleanEmpresaCentral(getCol(r, EMPRESA_COLS));
    const observacao = getCol(r, ["Observação", "Observacao", "Observações"]).trim();
    if (!nome && !email) continue;
    const p = ensure(email, nome);
    if (!p.telefone) p.telefone = formatPhone(tel);
    if (!p.formacao && formacao) p.formacao = sanitize(formacao);
    if (!p.empresa && empresa) p.empresa = empresa;
    if (observacao && observacao.length > (p.observacao?.length ?? 0)) p.observacao = observacao;
    p.ehSomenteExtensao = false;
    p.cursos.push({
      tipo: "Pós-Graduação",
      nome: curso,
      status,
      dataInicio: inicioRaw,
      ultimoAcessoDias: ultDias,
    });
    if (ultDias !== null && (p.ultimoAcessoDias === null || ultDias < p.ultimoAcessoDias)) {
      p.ultimoAcessoDias = ultDias;
    }
  }

  // 2) Ficha de Matrícula (Pós + Extensão) + Formados + Histórico antigo
  const fichas = [
    ...(data.fichaMatricula ?? []),
    ...(data.formados ?? []),
    ...oldFormData,
  ];
  for (const r of fichas) {
    const email = getCol(r, [
      "Qual o e-mail que você utilizou na sua matrícula?",
      "Qual o e-mail que você utilizou em sua matrícula?",
      "E-mail",
      "Email",
    ]).trim();
    const nome = getCol(r, ["Qual o seu nome?", "Nome"]).trim();
    if (!email && !nome) continue;
    const tel = getCol(r, [
      "Qual o seu Whatsapp (com DDD)?",
      "Qual é o seu Whatsapp (com DDD)?",
      "Whatsapp",
      "WhatsApp",
      "Telefone",
      "Celular",
      "Contato",
    ]);
    const renda = getCol(r, [
      "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?",
      "faixa de renda",
    ]);
    const atuacao = getCol(r, [
      "Qual alternativa melhor descreve a sua principal atuação e momento profissional hoje?",
      "principal atuação",
      "Atuação",
    ]);
    const formacao = getCol(r, [
      "Qual a sua formação acadêmica?",
      "Qual sua formação acadêmica?",
      "Qual a sua principal formação?",
      "Formação acadêmica",
      "Formação Acadêmica",
      "Formação",
    ]);
    const empresa = cleanEmpresaCentral(getCol(r, EMPRESA_COLS));
    const formacaoMatricula = getCol(r, [
      "Você se matriculou em qual das nossas formações?",
      "Você se matriculou em qual das nossas formações",
      "qual das nossas formações",
    ]);

    const p = ensure(email, nome);
    if (!p.telefone) p.telefone = formatPhone(tel);
    if (!p.formacao && formacao) p.formacao = sanitize(formacao);
    if (!p.atuacao && atuacao) p.atuacao = sanitize(atuacao);
    if (!p.renda && renda) p.renda = renda.trim();
    if (!p.empresa && empresa) p.empresa = empresa;

    if (formacaoMatricula) {
      const nLower = stripAccents(formacaoMatricula);
      const isPos =
        nLower.includes("pos-grad") ||
        nLower.includes("pos grad") ||
        nLower.includes("mba");
      const tipo: "Pós-Graduação" | "Extensão" = isPos ? "Pós-Graduação" : "Extensão";
      // Dedup: não adicionar pós duplicada que já veio das planilhas oficiais
      const exists = p.cursos.some(
        (c) => stripAccents(c.nome) === nLower || (tipo === "Pós-Graduação" && c.tipo === "Pós-Graduação"),
      );
      if (!exists) {
        p.cursos.push({ tipo, nome: formacaoMatricula.trim() });
        if (tipo === "Pós-Graduação") p.ehSomenteExtensao = false;
      } else if (tipo === "Extensão") {
        // ainda assim, garantir presença da extensão única
        const extExists = p.cursos.some(
          (c) => c.tipo === "Extensão" && stripAccents(c.nome) === nLower,
        );
        if (!extExists) p.cursos.push({ tipo, nome: formacaoMatricula.trim() });
      }
    }
  }

  // 3) Enriquecimento a partir da Ficha Alunos 10K e abas 10K/Diamante (sem duplicar perfis)
  const extraRows = [
    ...(data.fichaAlunos10k ?? []),
    ...(data.alunos10k ?? []),
    ...(data.alunosDiamante ?? []),
  ];
  for (const r of extraRows) {
    const email = getCol(r, ["Qual o seu e-mail?", "E-mail", "Email"]).trim();
    const nome = getCol(r, ["Qual o seu nome?", "Nome"]).trim();
    if (!email && !nome) continue;
    const p = findExisting(email, nome);
    if (!p) continue;

    const tel = getCol(r, ["Qual o seu Whatsapp (com DDD)?", "Whatsapp", "WhatsApp", "Telefone", "Celular"]);
    const formacao = getCol(r, ["Qual a sua principal formação?", "Formação", "Formação Acadêmica"]);
    const atuacao = getCol(r, ["Qual a sua atuação profissional atualmente?", "Atuação profissional", "Atuação"]);
    const empresa = cleanEmpresaCentral(getCol(r, EMPRESA_COLS));

    if (!p.telefone && tel) p.telefone = formatPhone(tel);
    if (!p.formacao && formacao) p.formacao = sanitize(formacao);
    if (!p.atuacao && atuacao) p.atuacao = sanitize(atuacao);
    if (!p.empresa && empresa) p.empresa = empresa;
  }

  return Array.from(byKey.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
