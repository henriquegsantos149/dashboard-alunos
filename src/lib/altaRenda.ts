import { allPosRows, getCol, isWorkshopIACourse, parseDateBR, type SheetsData } from "@/lib/sheets";

export const stripAccents = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Chave "frouxa" — só letras/números, sem espaços/pontuação,
// para casar variações como "João  da Silva" vs "joao da silva."
export const looseKey = (s: string) => stripAccents(s).replace(/[^a-z0-9]/g, "");

export const norm = (s: string) => (s || "").toLowerCase().trim();

export function isAcima10k(raw: string) {
  const v = stripAccents(raw);
  return !!v && v.includes("acima");
}

export function normalizePhone(raw: string) {
  if (!raw) return "";
  return raw.replace(/\D/g, "");
}

export function formatPhone(raw: string) {
  const d = normalizePhone(raw);
  if (!d) return raw;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    const rest = d.slice(2);
    const ddd = rest.slice(0, 2);
    const num = rest.slice(2);
    const mid = num.length === 9 ? num.slice(0, 5) : num.slice(0, 4);
    const end = num.length === 9 ? num.slice(5) : num.slice(4);
    return `+55 (${ddd}) ${mid}-${end}`;
  }
  const isBrMobile = d.length === 11 && d[2] === "9";
  const isBrLandline = d.length === 10 && /[2-5]/.test(d[2]);
  if (isBrMobile || isBrLandline) {
    const ddd = d.slice(0, 2);
    const num = d.slice(2);
    const mid = num.length === 9 ? num.slice(0, 5) : num.slice(0, 4);
    const end = num.length === 9 ? num.slice(5) : num.slice(4);
    return `+55 (${ddd}) ${mid}-${end}`;
  }
  return `+${d}`;
}

export const CURSO_OPTIONS = [
  "Pós GGSR",
  "Pós ALPA",
  "Pós GRAC",
  "MBA IDA",
  "Pós IA.MA",
  "PAP",
  "Python GeoDev",
  "R GeoDev",
  "F2W",
  "Workshop WebGIS na Prática",
  "Workshop IA Aplicada ao Meio Ambiente",
] as const;

export const ORIGEM_OPTIONS = [
  "Ficha de Matrícula",
  "Ficha de Formados",
  "Ficha Alunos 10K",
  "Planilha Diamante",
  "Planilha 10K/mês",
] as const;

export type OrigemFilter = "all" | (typeof ORIGEM_OPTIONS)[number];

export function extractCursos(raw: string): string[] {
  const v = stripAccents(raw);
  if (!v) return [];
  const out: string[] = [];
  const add = (c: string) => {
    if (!out.includes(c)) out.push(c);
  };
  if (v.includes("ggsr") || v.includes("georreferenciamento")) add("Pós GGSR");
  if (v.includes("alpa") || (v.includes("auditoria") && v.includes("licenciamento")))
    add("Pós ALPA");
  if (v.includes("grac") || v.includes("remediacao") || v.includes("contaminadas"))
    add("Pós GRAC");
  if (v.includes("mba") || v.includes("inteligencia de dados") || v.includes("ida ambient"))
    add("MBA IDA");
  const workshopIA = isWorkshopIACourse(raw);
  if (workshopIA) add("Workshop IA Aplicada ao Meio Ambiente");
  if (
    v.includes("ia.ma") ||
    v.includes("iama") ||
    (!workshopIA && !v.includes("workshop") && v.includes("inteligencia artificial") && v.includes("meio ambiente"))
  ) {
    add("Pós IA.MA");
  }
  if (/\bpap\b/.test(v) || v.includes("programa ambiental pro")) add("PAP");
  if (v.includes("python") && (v.includes("geodev") || v.includes("geo dev") || v.includes("geo-dev")))
    add("Python GeoDev");
  else if (v.includes("python")) add("Python GeoDev");
  if (/(^|[^a-z])r\s*geo\s*dev/.test(v)) add("R GeoDev");
  else if (/(^|[ ,])r([ ,]|$)/.test(v) && (v.includes("geodev") || v.includes("python"))) add("R GeoDev");

  if (
    (!workshopIA && v.includes("workshop")) ||
    v.includes("geoportal") ||
    v.includes("qgis ao geoportal") ||
    (v.includes("webgis") && v.includes("pratica"))
  ) {
    add("Workshop WebGIS na Prática");
  }

  if (v.includes("f2w") || (!v.includes("workshop") && (v.includes("webgis") || v.includes("webapps")))) {
    add("F2W");
  }

  return out;
}

export function normalizeCurso(raw: string): string {
  return extractCursos(raw).join(", ");
}

const CURSO_MATRICULA_COLS = [
  "Você se matriculou em qual das nossas formações?",
  "qual das nossas formações",
  "qual das nossas formacoes",
  "formações",
  "formacoes",
  "curso",
];

const CURSO_FORMADOS_COLS = [
  "Você concluiu qual das nossas formações?",
  "qual das nossas formações",
  "qual das nossas formacoes",
  "formações",
  "formacoes",
  "curso",
];

const RENDA_COLS = [
  "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?",
  "qual faixa de renda mensal mais se aproxima da sua realidade atualmente",
  "faixa de renda",
  "renda mensal",
  "renda",
];

const EMAIL_COLS = [
  "Qual o e-mail que você utilizou na sua matrícula?",
  "Qual o e-mail que você utilizou em sua matrícula?",
  "Qual o seu e-mail?",
  "E-mail",
  "Email",
];

const NOME_COLS = ["Qual o seu nome?", "Nome", "Aluno(a)", "Aluno"];

const PHONE_COLS = [
  "Qual o seu Whatsapp (com DDD)?",
  "Qual é o seu Whatsapp (com DDD)?",
  "Whatsapp",
  "WhatsApp",
  "Telefone",
  "Celular",
  "Contato",
];

const SUBMISSION_DATE_COLS = [
  "Submitted at",
  "Submitted At",
  "Submitted_at",
  "Submitted",
  "Submission Date",
  "Carimbo de data/hora",
  "Carimbo de data / hora",
  "Carimbo de data",
  "Timestamp",
  "Data de envio",
  "Data de preenchimento",
  "Data do preenchimento",
  "Data de Preenchimento",
  "Data do Preenchimento",
  "Data da resposta",
  "Data/Hora",
  "Data / Hora",
  "Data da Matrícula",
  "Data de Matrícula",
  "Data Matricula",
];

const CONTATO_10K_COLS = [
  "Contato para ação 10K/mês",
  "Contato para acao 10K/mes",
  "Contato para ação 10K",
  "Contato para acao 10K",
  "ação 10K/mês",
  "acao 10K",
  "Contato 10K",
];

export function matchMatriculaStatus(raw: string): string {
  const v = stripAccents(raw);
  if (!v) return "";
  if (v.includes("pre-confirm") || v.includes("preconfirm")) return "Pré-confirmada";
  if (v.includes("ativa")) return "Ativa";
  if (v.includes("cancel")) return "Cancelada";
  if (v.includes("nao conclu")) return "Não concluída";
  if (v.includes("conclu")) return "Concluída";
  if (v.includes("formando")) return "Formando";
  if (v.includes("indefer")) return "Indeferida";
  return "Outro";
}

const ELIGIBLE_MATRICULA_STATUSES = new Set([
  "Ativa",
  "Pré-confirmada",
  "Concluída",
  "Formando",
]);

const INELIGIBLE_MATRICULA_STATUSES = new Set([
  "Cancelada",
  "Indeferida",
  "Não concluída",
]);

/**
 * Reconhece caixinhas de seleção do Google Sheets ("TRUE"/"FALSE"), emojis ("✅", "✔", "✓")
 * e textos afirmativos ("Sim", "OK").
 */
export function isCheckedValue(raw: string): boolean {
  const v = stripAccents(raw);
  if (!v) return false;
  if (v === "false" || v === "nao" || v === "0") return false;
  return (
    v === "true" ||
    v === "sim" ||
    v === "ok" ||
    v === "x" ||
    v === "1" ||
    v.includes("check") ||
    v.includes("contactad") ||
    v.includes("enviad") ||
    raw.includes("✅") ||
    raw.includes("✔") ||
    raw.includes("✓")
  );
}

function isRowContato10kChecked(r: Record<string, string>): boolean {
  const direct = getCol(r, CONTATO_10K_COLS);
  if (direct && isCheckedValue(direct)) return true;

  for (const [k, v] of Object.entries(r)) {
    if (!v || typeof v !== "string") continue;
    const nk = stripAccents(k);
    if (nk.includes("contato") && (nk.includes("10k") || nk.includes("acao"))) {
      if (isCheckedValue(v)) return true;
    }
  }
  return false;
}

function parseSubmissionDate(value: string): Date | null {
  if (!value) return null;
  const s = value.trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (iso) {
    const hour = iso[4] ? +iso[4] : 0;
    const min = iso[5] ? +iso[5] : 0;
    const sec = iso[6] ? +iso[6] : 0;
    return new Date(+iso[1], +iso[2] - 1, +iso[3], hour, min, sec);
  }
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    const hour = m[4] ? +m[4] : 0;
    const min = m[5] ? +m[5] : 0;
    const sec = m[6] ? +m[6] : 0;
    return new Date(+m[3], +m[2] - 1, +m[1], hour, min, sec);
  }
  return parseDateBR(s);
}

function extractSubmissionDate(r: Record<string, string>): Date | null {
  const rawSpecific = getCol(r, SUBMISSION_DATE_COLS);
  if (rawSpecific) {
    const d = parseSubmissionDate(rawSpecific);
    if (d) return d;
  }

  for (const [k, v] of Object.entries(r)) {
    if (!v || typeof v !== "string") continue;
    const nk = norm(k);
    if (
      nk.includes("nasciment") ||
      nk.includes("inicio") ||
      nk.includes("início") ||
      nk.includes("final") ||
      nk.includes("acesso") ||
      nk.includes("disparo")
    ) {
      continue;
    }
    if (
      nk.includes("submitted") ||
      nk.includes("carimbo") ||
      nk.includes("timestamp") ||
      nk === "data de envio" ||
      nk === "data de preenchimento" ||
      nk === "data do preenchimento" ||
      nk === "data da resposta" ||
      nk === "data de matrícula" ||
      nk === "data da matrícula" ||
      nk === "data matricula"
    ) {
      const d = parseSubmissionDate(v);
      if (d) return d;
    }
  }

  return null;
}

export function formatDateDisplay(d: Date | null): string {
  if (!d || isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function formatDaysAgo(d: Date | null): string {
  if (!d || isNaN(d.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "recente";
  if (diffDays === 0) return "hoje";
  if (diffDays === 1) return "ontem";
  if (diffDays < 30) return `há ${diffDays} dias`;
  const months = Math.floor(diffDays / 30);
  if (months === 1) return "há 1 mês";
  if (months < 12) return `há ${months} meses`;
  const years = Math.floor(diffDays / 365);
  const remMonths = Math.floor((diffDays % 365) / 30);
  if (years === 1) {
    return remMonths > 0 ? `há 1 ano e ${remMonths}m` : "há 1 ano";
  }
  return remMonths > 0 ? `há ${years} anos e ${remMonths}m` : `há ${years} anos`;
}

export type AltaRendaStatus = "diamante" | "10k" | "potencial";

export interface AltaRendaAluno {
  nome: string;
  email: string;
  telefone: string;
  curso: string;
  status: AltaRendaStatus;
  origem: string;
  dataPreenchimento: Date | null;
  dataMatricula: Date | null;
  dataFormados: Date | null;
  contatoPlanilha: boolean;
  contactKey: string;
  allKeys: string[];
}

export function getEffectiveDate(a: AltaRendaAluno, origemFilter: OrigemFilter): Date | null {
  if (origemFilter === "Ficha de Formados" && a.dataFormados) {
    return a.dataFormados;
  }
  if (origemFilter === "Ficha de Matrícula" && a.dataMatricula) {
    return a.dataMatricula;
  }
  return a.dataPreenchimento || a.dataMatricula || a.dataFormados;
}

const STATUS_RANK: Record<AltaRendaStatus, number> = { "10k": 3, diamante: 2, potencial: 1 };

export function buildAltaRendaAlunos(data?: SheetsData): AltaRendaAluno[] {
  if (!data) return [];

  const phoneByKey = new Map<string, string>();
  const cursoByKey = new Map<string, string>();
  const dateByKey = new Map<string, Date>();
  const contatoPlanilhaKeys = new Set<string>();
  const posStatusByKey = new Map<string, { hasEligible: boolean; hasIneligible: boolean }>();

  const setFromRow = (
    r: Record<string, string>,
    emailCols: string[],
    nameCols: string[],
    phoneCols: string[],
    cursoCols: string[],
  ) => {
    const e = norm(getCol(r, emailCols));
    const n = looseKey(getCol(r, nameCols));
    const phone = getCol(r, phoneCols);
    const curso = normalizeCurso(getCol(r, cursoCols));
    const keys = [e && "e:" + e, n && "n:" + n].filter(Boolean) as string[];
    for (const k of keys) {
      if (phone && !phoneByKey.has(k)) phoneByKey.set(k, phone);
      if (curso && !cursoByKey.has(k)) cursoByKey.set(k, curso);
    }
  };

  const setDateFromRow = (r: Record<string, string>) => {
    const date = extractSubmissionDate(r);
    if (!date) return;
    const e = norm(getCol(r, EMAIL_COLS));
    const n = looseKey(getCol(r, NOME_COLS));
    const keys = [e && "e:" + e, n && "n:" + n].filter(Boolean) as string[];
    for (const k of keys) {
      if (!dateByKey.has(k)) {
        dateByKey.set(k, date);
      } else {
        const prev = dateByKey.get(k)!;
        if (date < prev) dateByKey.set(k, date);
      }
    }
  };

  // 0. Planilha de Alunos (Pós / MBA): avalia elegibilidade e lê coluna "Contato para ação 10K/mês"
  const posRows = allPosRows(data);
  const posParsed = posRows.map((r) => {
    const e = norm(getCol(r, ["E-mail", "Email"]));
    const n = looseKey(getCol(r, ["Aluno(a)", "Nome"]));
    const phone = getCol(r, ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"]);
    const curso = normalizeCurso((r as any)._curso as string);
    const statusMat = matchMatriculaStatus(getCol(r, ["Status de Matrícula", "Status"]));
    const isEligible = ELIGIBLE_MATRICULA_STATUSES.has(statusMat);
    const isIneligible = INELIGIBLE_MATRICULA_STATUSES.has(statusMat);
    const contatoChecked = isRowContato10kChecked(r);
    const keys = [e && "e:" + e, n && "n:" + n].filter(Boolean) as string[];
    return { keys, phone, curso, isEligible, isIneligible, contatoChecked };
  });

  // Prioriza cursos/telefones de matrículas elegíveis antes de matrículas canceladas/indeferidas
  for (const passEligibleFirst of [true, false]) {
    for (const item of posParsed) {
      if (passEligibleFirst && !item.isEligible) continue;
      for (const k of item.keys) {
        if (passEligibleFirst) {
          if (item.phone && !phoneByKey.has(k)) phoneByKey.set(k, item.phone);
          if (item.curso && !cursoByKey.has(k)) cursoByKey.set(k, item.curso);
        } else if (!item.isIneligible) {
          if (item.phone && !phoneByKey.has(k)) phoneByKey.set(k, item.phone);
          if (item.curso && !cursoByKey.has(k)) cursoByKey.set(k, item.curso);
        }
      }
    }
  }

  for (const item of posParsed) {
    for (const k of item.keys) {
      if (item.contatoChecked) contatoPlanilhaKeys.add(k);
      const cur = posStatusByKey.get(k) ?? { hasEligible: false, hasIneligible: false };
      if (item.isEligible) cur.hasEligible = true;
      if (item.isIneligible) cur.hasIneligible = true;
      posStatusByKey.set(k, cur);
    }
  }

  // 1. Extração de datas e dados das fichas oficiais de formulário
  for (const r of data.fichaMatricula) {
    setFromRow(r, EMAIL_COLS, NOME_COLS, PHONE_COLS, CURSO_MATRICULA_COLS);
    setDateFromRow(r);
  }
  for (const r of data.formados) {
    setFromRow(r, EMAIL_COLS, NOME_COLS, PHONE_COLS, CURSO_FORMADOS_COLS);
    setDateFromRow(r);
  }
  for (const r of data.fichaAlunos10k) {
    setFromRow(
      r,
      EMAIL_COLS,
      NOME_COLS,
      PHONE_COLS,
      ["Você foi (é) aluno de qual (quais) dos nossos cursos?", "Cursos", "Curso"],
    );
    setDateFromRow(r);
  }
  for (const r of data.alunosDiamante ?? [])
    setFromRow(
      r,
      ["Email", "E-mail"],
      ["Nome"],
      ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"],
      ["Cursos que fez", "Curso"],
    );
  for (const r of data.alunos10k ?? [])
    setFromRow(
      r,
      ["Email", "E-mail"],
      ["Nome"],
      ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"],
      ["Cursos que fez", "Curso"],
    );

  // Fallback para telefone/curso caso o aluno só tenha dados em linhas antigas da Pós
  for (const item of posParsed) {
    for (const k of item.keys) {
      if (item.phone && !phoneByKey.has(k)) phoneByKey.set(k, item.phone);
      if (item.curso && !cursoByKey.has(k)) cursoByKey.set(k, item.curso);
    }
  }

  const diamanteKeys = new Set<string>();
  const tenKKeys = new Set<string>();
  const addList = (rs: Record<string, string>[], target: Set<string>) => {
    for (const r of rs) {
      const e = norm(getCol(r, ["Email", "E-mail"]));
      const n = looseKey(getCol(r, ["Nome"]));
      if (e) target.add("e:" + e);
      if (n) target.add("n:" + n);
    }
  };
  addList(data.alunosDiamante ?? [], diamanteKeys);
  addList(data.alunos10k ?? [], tenKKeys);

  const keysFor = (email: string, nome: string) =>
    [email && "e:" + norm(email), nome && "n:" + looseKey(nome)].filter(Boolean) as string[];

  const statusFor = (keys: string[]): AltaRendaStatus => {
    if (keys.some((k) => tenKKeys.has(k))) return "10k";
    if (keys.some((k) => diamanteKeys.has(k))) return "diamante";
    return "potencial";
  };

  const lookupPhone = (keys: string[], fallback: string) => {
    for (const k of keys) {
      const p = phoneByKey.get(k);
      if (p) return p;
    }
    return fallback;
  };
  const lookupCurso = (keys: string[], fallback: string) => {
    for (const k of keys) {
      const c = cursoByKey.get(k);
      if (c) return c;
    }
    return fallback;
  };
  const lookupDate = (keys: string[]): Date | null => {
    for (const k of keys) {
      const d = dateByKey.get(k);
      if (d) return d;
    }
    return null;
  };

  const list: AltaRendaAluno[] = [];
  const byEmail = new Map<string, number>();
  const byName = new Map<string, number>();

  const push = (a: Omit<AltaRendaAluno, "contatoPlanilha" | "contactKey" | "allKeys">) => {
    const ek = norm(a.email);
    const nk = looseKey(a.nome);
    if (!ek && !nk) return;
    const keys = keysFor(a.email, a.nome);
    let idx = -1;
    if (ek && byEmail.has(ek)) idx = byEmail.get(ek)!;
    else if (nk && byName.has(nk)) idx = byName.get(nk)!;
    if (idx >= 0) {
      const cur = list[idx];
      if (!cur.telefone && a.telefone) cur.telefone = a.telefone;
      if (!cur.curso && a.curso) cur.curso = a.curso;
      if (!cur.email && a.email) cur.email = a.email;
      if (!cur.nome && a.nome) cur.nome = a.nome;
      if (STATUS_RANK[a.status] > STATUS_RANK[cur.status]) cur.status = a.status;
      if (a.origem && !cur.origem.split(", ").includes(a.origem))
        cur.origem = cur.origem ? cur.origem + ", " + a.origem : a.origem;

      if (a.dataMatricula && !cur.dataMatricula) cur.dataMatricula = a.dataMatricula;
      if (a.dataFormados && !cur.dataFormados) cur.dataFormados = a.dataFormados;

      if (!cur.dataPreenchimento && a.dataPreenchimento) {
        cur.dataPreenchimento = a.dataPreenchimento;
      } else if (cur.dataPreenchimento && a.dataPreenchimento) {
        if (a.dataPreenchimento < cur.dataPreenchimento) {
          cur.dataPreenchimento = a.dataPreenchimento;
        }
      }

      for (const k of keys) {
        if (!cur.allKeys.includes(k)) cur.allKeys.push(k);
      }
      const curEk = norm(cur.email);
      const curNk = looseKey(cur.nome);
      cur.contactKey = curEk ? "e:" + curEk : "n:" + curNk;
      if (curEk && !byEmail.has(curEk)) byEmail.set(curEk, idx);
      if (curNk && !byName.has(curNk)) byName.set(curNk, idx);
      return;
    }

    const newIdx = list.length;
    list.push({
      ...a,
      contatoPlanilha: false,
      contactKey: ek ? "e:" + ek : "n:" + nk,
      allKeys: keys,
    });
    if (ek) byEmail.set(ek, newIdx);
    if (nk) byName.set(nk, newIdx);
  };

  for (const r of data.fichaMatricula) {
    const renda = getCol(r, RENDA_COLS);
    if (!isAcima10k(renda)) continue;
    const nome = getCol(r, NOME_COLS);
    const email = getCol(r, EMAIL_COLS);
    const phone = getCol(r, PHONE_COLS);
    const curso = normalizeCurso(getCol(r, CURSO_MATRICULA_COLS));
    const date = extractSubmissionDate(r);
    const keys = keysFor(email, nome);
    push({
      nome,
      email,
      telefone: phone || lookupPhone(keys, ""),
      curso: curso || lookupCurso(keys, ""),
      status: statusFor(keys),
      origem: "Ficha de Matrícula",
      dataPreenchimento: date || lookupDate(keys),
      dataMatricula: date,
      dataFormados: null,
    });
  }

  for (const r of data.formados) {
    const renda = getCol(r, RENDA_COLS);
    if (!isAcima10k(renda)) continue;
    const nome = getCol(r, NOME_COLS);
    const email = getCol(r, EMAIL_COLS);
    const phone = getCol(r, PHONE_COLS);
    const curso = normalizeCurso(getCol(r, CURSO_FORMADOS_COLS));
    const date = extractSubmissionDate(r);
    const keys = keysFor(email, nome);
    push({
      nome,
      email,
      telefone: phone || lookupPhone(keys, ""),
      curso: curso || lookupCurso(keys, ""),
      status: statusFor(keys),
      origem: "Ficha de Formados",
      dataPreenchimento: date || lookupDate(keys),
      dataMatricula: null,
      dataFormados: date,
    });
  }

  for (const r of data.fichaAlunos10k) {
    const nome = getCol(r, NOME_COLS);
    const email = getCol(r, EMAIL_COLS);
    const phone = getCol(r, PHONE_COLS);
    if (!nome && !email) continue;
    const date = extractSubmissionDate(r);
    const keys = keysFor(email, nome);
    push({
      nome,
      email,
      telefone: phone || lookupPhone(keys, ""),
      curso: lookupCurso(keys, ""),
      status: statusFor(keys),
      origem: "Ficha Alunos 10K",
      dataPreenchimento: date || lookupDate(keys),
      dataMatricula: null,
      dataFormados: null,
    });
  }

  for (const r of data.alunosDiamante ?? []) {
    const nome = getCol(r, ["Nome"]);
    const email = getCol(r, ["Email", "E-mail"]);
    if (!nome && !email) continue;
    const keys = keysFor(email, nome);
    const effectiveDate = lookupDate(keys);
    push({
      nome,
      email,
      telefone: lookupPhone(keys, ""),
      curso: lookupCurso(keys, normalizeCurso(getCol(r, ["Cursos que fez", "Curso"]))),
      status: "diamante",
      origem: "Planilha Diamante",
      dataPreenchimento: effectiveDate,
      dataMatricula: null,
      dataFormados: null,
    });
  }

  for (const r of data.alunos10k ?? []) {
    const nome = getCol(r, ["Nome"]);
    const email = getCol(r, ["Email", "E-mail"]);
    if (!nome && !email) continue;
    const keys = keysFor(email, nome);
    const effectiveDate = lookupDate(keys);
    push({
      nome,
      email,
      telefone: lookupPhone(keys, ""),
      curso: lookupCurso(keys, normalizeCurso(getCol(r, ["Cursos que fez", "Curso"]))),
      status: "10k",
      origem: "Planilha 10K/mês",
      dataPreenchimento: effectiveDate,
      dataMatricula: null,
      dataFormados: null,
    });
  }

  // Enriquecimento de check da planilha + filtragem de elegibilidade (Opção 1):
  // Exclui apenas alunos que aparecem na Planilha de Alunos (Pós/MBA) com matrícula
  // Cancelada, Indeferida ou Não concluída e NENHUMA matrícula elegível.
  // Mantém quem possui outra matrícula válida e quem é exclusivamente de cursos livres/extensão.
  const finalResult: AltaRendaAluno[] = [];
  for (const a of list) {
    let anyEligible = false;
    let anyIneligible = false;
    let checkedInSheet = false;

    for (const k of a.allKeys) {
      if (contatoPlanilhaKeys.has(k)) checkedInSheet = true;
      const st = posStatusByKey.get(k);
      if (st?.hasEligible) anyEligible = true;
      if (st?.hasIneligible) anyIneligible = true;
    }

    if (anyIneligible && !anyEligible) {
      continue;
    }

    finalResult.push({
      ...a,
      contatoPlanilha: checkedInSheet || a.status === "10k" || a.status === "diamante",
    });
  }

  return finalResult;
}
