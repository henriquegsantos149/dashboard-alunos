import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Download,
  Search,
  Phone,
  Mail,
  Calendar,
  GraduationCap,
  CheckCircle2,
  Clock,
  ExternalLink,
  UserCheck,
  Sparkles,
  FilterX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getCol } from "@/lib/sheets";

type Row = Record<string, string> & { _curso?: string };

export type PosElegivelStatus = "Ativa" | "Pré-confirmada" | "Formando" | "Concluída";

export const POS_ELEGIVEL_STATUSES: PosElegivelStatus[] = [
  "Ativa",
  "Pré-confirmada",
  "Formando",
  "Concluída",
];

export interface PosAlunoItem {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  cursos: string[];
  cursoLabel: string;
  status: PosElegivelStatus;
  statuses: PosElegivelStatus[];
  statusLabel: string;
  dataInicio: string;
  dataFinal: string;
}

const stripAccents = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const STATUS_PRIORITY: Record<PosElegivelStatus, number> = {
  Ativa: 4,
  "Pré-confirmada": 3,
  Formando: 2,
  Concluída: 1,
};

export function matchPosElegivelStatus(raw: string): PosElegivelStatus | null {
  const v = stripAccents(raw);
  if (!v) return null;
  if (v.includes("nao conclu")) return null;
  if (v.includes("cancel") || v.includes("indefer")) return null;
  if (v.includes("pre-confirm") || v.includes("preconfirm")) return "Pré-confirmada";
  if (v.includes("ativa")) return "Ativa";
  if (v.includes("formando")) return "Formando";
  if (v.includes("conclu")) return "Concluída";
  return null;
}

function formatDateSimple(raw: string): string {
  if (!raw) return "—";
  const s = raw.trim();
  const m = s.match(/^(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (m) return m[1];
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[3].padStart(2, "0")}/${iso[2].padStart(2, "0")}/${iso[1]}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }
  return s;
}

function normalizePhone(raw: string) {
  return (raw || "").replace(/\D/g, "");
}

function formatPhone(raw: string) {
  const d = normalizePhone(raw);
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
  return `+${d}`;
}

function csvCell(v: string) {
  const s = (v ?? "").toString().replace(/"/g, '""');
  return `"${s}"`;
}

function csvPhone(raw: string) {
  const formatted = formatPhone(raw);
  if (!formatted) return `""`;
  return csvCell(formatted);
}

/**
 * Consolida os alunos únicos de todas as pós-graduações considerando
 * exclusivamente os status elegíveis: Ativa, Pré-confirmada, Formando e Concluída.
 */
export function computePosAlunosElegiveis(rows: Row[]): PosAlunoItem[] {
  type Accum = {
    id: string;
    nome: string;
    email: string;
    telefone: string;
    cursos: string[];
    statuses: PosElegivelStatus[];
    primaryStatus: PosElegivelStatus;
    dataInicio: string;
    dataFinal: string;
  };

  const list: Accum[] = [];
  const byEmail = new Map<string, number>();
  const byMat = new Map<string, number>();
  const byName = new Map<string, number>();

  for (const r of rows) {
    const status = matchPosElegivelStatus(getCol(r, ["Status de Matrícula", "Status"]));
    if (!status) continue;

    const nome = getCol(r, ["Aluno(a)", "Nome do Aluno", "Aluno", "Nome"]).trim();
    const email = getCol(r, ["E-mail", "Email"]).trim();
    const matricula = getCol(r, ["Matrícula / ID", "Matrícula", "CPF"]).trim();
    const telefone = getCol(r, ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"]).trim();
    const curso = (r._curso as string) || getCol(r, ["Nome do Curso", "Curso"]).trim() || "—";
    const dataInicio = formatDateSimple(
      getCol(r, ["Data de Início", "Data de Inicio", "Início", "Inicio"]).trim(),
    );
    const dataFinal = formatDateSimple(
      getCol(r, ["Data Final", "Data Término", "Data Termino", "Término", "Termino", "Fim"]).trim(),
    );

    if (!nome && !email && !matricula) continue;

    const ek = email.toLowerCase();
    const mk = matricula.replace(/\D/g, "") || matricula.toLowerCase();
    const nk = stripAccents(nome).replace(/[^a-z0-9]/g, "");

    let idx = -1;
    if (ek && byEmail.has(ek)) idx = byEmail.get(ek)!;
    else if (mk && byMat.has(mk)) idx = byMat.get(mk)!;
    else if (nk && byName.has(nk)) idx = byName.get(nk)!;

    if (idx >= 0) {
      const cur = list[idx];
      if (!cur.nome && nome) cur.nome = nome;
      if (!cur.email && email) cur.email = email;
      if (!cur.telefone && telefone) cur.telefone = telefone;
      if (curso && curso !== "—" && !cur.cursos.includes(curso)) cur.cursos.push(curso);
      if (!cur.statuses.includes(status)) cur.statuses.push(status);
      if (STATUS_PRIORITY[status] > STATUS_PRIORITY[cur.primaryStatus]) {
        cur.primaryStatus = status;
        if (dataInicio !== "—") cur.dataInicio = dataInicio;
        if (dataFinal !== "—") cur.dataFinal = dataFinal;
      } else {
        if (cur.dataInicio === "—" && dataInicio !== "—") cur.dataInicio = dataInicio;
        if (cur.dataFinal === "—" && dataFinal !== "—") cur.dataFinal = dataFinal;
      }
      if (ek && !byEmail.has(ek)) byEmail.set(ek, idx);
      if (mk && !byMat.has(mk)) byMat.set(mk, idx);
      if (nk && !byName.has(nk)) byName.set(nk, idx);
    } else {
      const newIdx = list.length;
      list.push({
        id: ek || mk || nk || `row-${newIdx}`,
        nome: nome || "(sem nome)",
        email,
        telefone,
        cursos: curso && curso !== "—" ? [curso] : [],
        statuses: [status],
        primaryStatus: status,
        dataInicio,
        dataFinal,
      });
      if (ek) byEmail.set(ek, newIdx);
      if (mk) byMat.set(mk, newIdx);
      if (nk) byName.set(nk, newIdx);
    }
  }

  return list
    .map((item) => {
      const sortedStatuses = [...item.statuses].sort(
        (a, b) => STATUS_PRIORITY[b] - STATUS_PRIORITY[a],
      );
      return {
        id: item.id,
        nome: item.nome,
        email: item.email,
        telefone: item.telefone,
        cursos: item.cursos,
        cursoLabel: item.cursos.length ? item.cursos.join(", ") : "—",
        status: item.primaryStatus,
        statuses: sortedStatuses,
        statusLabel: sortedStatuses.join(", "),
        dataInicio: item.dataInicio,
        dataFinal: item.dataFinal,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function exportPosAlunosCSV(alunos: PosAlunoItem[], filename?: string) {
  const header = [
    "Nome",
    "E-mail",
    "Telefone",
    "Pós-Graduação",
    "Status",
    "Data de Início",
    "Data Final",
  ]
    .map(csvCell)
    .join(",");

  const lines = alunos.map((a) =>
    [
      csvCell(a.nome),
      csvCell(a.email),
      csvPhone(a.telefone),
      csvCell(a.cursoLabel),
      csvCell(a.statusLabel),
      csvCell(a.dataInicio !== "—" ? a.dataInicio : ""),
      csvCell(a.dataFinal !== "—" ? a.dataFinal : ""),
    ].join(","),
  );

  const csv = "\uFEFF" + [header, ...lines].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    filename || `alunos-todas-pos-graduacoes-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const PAGE_SIZE = 12;

export type ExcludeMultiPosMode = "strict" | "keep-others";

export function filterPosAlunos(
  alunos: PosAlunoItem[],
  opts: {
    query?: string;
    statusFilter?: "all" | PosElegivelStatus;
    cursoFilter?: string;
    excludedCursos?: string[];
    excludeMode?: ExcludeMultiPosMode;
  },
): PosAlunoItem[] {
  const {
    query = "",
    statusFilter = "all",
    cursoFilter = "all",
    excludedCursos = [],
    excludeMode = "strict",
  } = opts;
  const q = stripAccents(query);

  return alunos.filter((a) => {
    if (statusFilter !== "all" && !a.statuses.includes(statusFilter)) return false;
    if (cursoFilter !== "all" && !a.cursos.includes(cursoFilter)) return false;

    if (excludedCursos.length > 0) {
      if (excludeMode === "strict") {
        // Exclui o aluno se ele fizer QUALQUER uma das pós excluídas, mesmo que tenha outra pós
        if (a.cursos.some((c) => excludedCursos.includes(c))) return false;
      } else {
        // Mantém o aluno se ele tiver pelo menos uma pós que NÃO está na lista de excluídas
        if (!a.cursos.some((c) => !excludedCursos.includes(c))) return false;
      }
    }

    if (!q) return true;
    const qDigits = q.replace(/\D/g, "");
    const matchesPhone =
      qDigits.length >= 3 && !/[a-z/]/.test(q) && normalizePhone(a.telefone).includes(qDigits);
    return (
      stripAccents(a.nome).includes(q) ||
      stripAccents(a.email).includes(q) ||
      matchesPhone ||
      stripAccents(a.cursoLabel).includes(q) ||
      stripAccents(a.statusLabel).includes(q)
    );
  });
}

export function PosAlunosList({ rows }: { rows: Row[] }) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PosElegivelStatus>("all");
  const [cursoFilter, setCursoFilter] = useState<string>("all");
  const [excludedCursos, setExcludedCursos] = useState<string[]>([]);
  const [excludeMode, setExcludeMode] = useState<ExcludeMultiPosMode>("strict");

  const allAlunos = useMemo(() => computePosAlunosElegiveis(rows), [rows]);

  const cursosDisponiveis = useMemo(() => {
    const set = new Set<string>();
    for (const item of allAlunos) {
      for (const c of item.cursos) set.add(c);
    }
    return Array.from(set).sort();
  }, [allAlunos]);

  const counts = useMemo(() => {
    return {
      total: allAlunos.length,
      Ativa: allAlunos.filter((a) => a.statuses.includes("Ativa")).length,
      "Pré-confirmada": allAlunos.filter((a) => a.statuses.includes("Pré-confirmada")).length,
      Formando: allAlunos.filter((a) => a.statuses.includes("Formando")).length,
      Concluída: allAlunos.filter((a) => a.statuses.includes("Concluída")).length,
    };
  }, [allAlunos]);

  const toggleExcludedCurso = (curso: string) => {
    setExcludedCursos((prev) =>
      prev.includes(curso) ? prev.filter((c) => c !== curso) : [...prev, curso],
    );
    setPage(1);
  };

  const filtered = useMemo(
    () =>
      filterPosAlunos(allAlunos, {
        query,
        statusFilter,
        cursoFilter,
        excludedCursos,
        excludeMode,
      }),
    [allAlunos, query, statusFilter, cursoFilter, excludedCursos, excludeMode],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleExportFiltered = () => {
    const statusSlug = statusFilter === "all" ? "todos-status" : stripAccents(statusFilter);
    const cursoSlug =
      cursoFilter === "all"
        ? "todas-pos"
        : stripAccents(cursoFilter).replace(/[^a-z0-9]+/g, "-");
    const exclSlug =
      excludedCursos.length > 0
        ? `-sem-${excludedCursos.map((c) => stripAccents(c).replace(/[^a-z0-9]+/g, "-")).join("-")}`
        : "";
    exportPosAlunosCSV(
      filtered,
      `alunos-${cursoSlug}${exclSlug}-${statusSlug}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  const statusBadgeClass = (s: PosElegivelStatus) =>
    s === "Ativa"
      ? "bg-primary/15 text-primary border-primary/30"
      : s === "Pré-confirmada"
      ? "bg-warning/15 text-warning border-warning/30"
      : s === "Formando"
      ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
      : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nome, e-mail, telefone..."
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | PosElegivelStatus);
              setPage(1);
            }}
            className="h-9 px-2.5 py-1 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">Todos os status ({counts.total})</option>
            <option value="Ativa">Ativa ({counts.Ativa})</option>
            <option value="Pré-confirmada">Pré-confirmada ({counts["Pré-confirmada"]})</option>
            <option value="Formando">Formando ({counts.Formando})</option>
            <option value="Concluída">Concluída ({counts.Concluída})</option>
          </select>

          {cursosDisponiveis.length > 1 && (
            <select
              value={cursoFilter}
              onChange={(e) => {
                setCursoFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 py-1 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="all">Todas as Pós ({cursosDisponiveis.length})</option>
              {cursosDisponiveis.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          {cursosDisponiveis.length > 1 && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={`h-9 gap-1.5 text-xs font-normal ${
                    excludedCursos.length > 0
                      ? "border-destructive/50 bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive"
                      : "bg-background"
                  }`}
                >
                  <FilterX className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {excludedCursos.length === 0
                      ? "Excluir Pós"
                      : excludedCursos.length === 1
                      ? `Sem ${excludedCursos[0]}`
                      : `Excluindo ${excludedCursos.length} Pós`}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[320px] max-h-[65vh] overflow-y-auto p-3 bg-popover border border-border shadow-xl z-50 text-xs space-y-3"
                align="end"
              >
                <div>
                  <div className="font-semibold text-foreground mb-1">
                    Excluir alunos de pós específica
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Marque as pós-graduações que deseja remover da lista antes de baixar.
                  </p>
                </div>

                <div className="space-y-1">
                  {cursosDisponiveis.map((c) => {
                    const checked = excludedCursos.includes(c);
                    return (
                      <div
                        key={c}
                        onClick={() => toggleExcludedCurso(c)}
                        className={`flex items-center justify-between px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
                          checked
                            ? "bg-destructive/15 text-foreground font-medium"
                            : "hover:bg-muted/60 text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox checked={checked} className="pointer-events-none" />
                          <span>{c}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Se o aluno tiver mais de uma pós:
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setExcludeMode("strict");
                      setPage(1);
                    }}
                    className={`w-full text-left p-2 rounded-md border transition-colors flex items-start gap-2 ${
                      excludeMode === "strict"
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "border-border/60 text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <span
                      className={`mt-0.5 h-3 w-3 rounded-full border shrink-0 grid place-items-center ${
                        excludeMode === "strict" ? "border-primary" : "border-muted-foreground/50"
                      }`}
                    >
                      {excludeMode === "strict" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </span>
                    <div>
                      <div className="font-medium text-[11px]">
                        Excluir mesmo que tenha outra pós
                      </div>
                      <div className="text-[10px] opacity-80 mt-0.5 leading-snug">
                        Ex.: quem faz GGSR + MBA também sai se MBA for excluído.
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExcludeMode("keep-others");
                      setPage(1);
                    }}
                    className={`w-full text-left p-2 rounded-md border transition-colors flex items-start gap-2 ${
                      excludeMode === "keep-others"
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "border-border/60 text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <span
                      className={`mt-0.5 h-3 w-3 rounded-full border shrink-0 grid place-items-center ${
                        excludeMode === "keep-others" ? "border-primary" : "border-muted-foreground/50"
                      }`}
                    >
                      {excludeMode === "keep-others" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </span>
                    <div>
                      <div className="font-medium text-[11px]">
                        Manter se também fizer outra pós
                      </div>
                      <div className="text-[10px] opacity-80 mt-0.5 leading-snug">
                        Ex.: sai quem faz só MBA; quem faz GGSR + MBA permanece.
                      </div>
                    </div>
                  </button>
                </div>

                {excludedCursos.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setExcludedCursos([]);
                      setPage(1);
                    }}
                    className="w-full h-7 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Limpar exclusões
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          )}

          <Button
            size="sm"
            onClick={handleExportFiltered}
            disabled={filtered.length === 0}
            className="h-9 gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV ({filtered.length})</span>
          </Button>
        </div>
      </div>

      {/* Chips de exclusão ativa */}
      {excludedCursos.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-destructive/5 border border-destructive/20 rounded-lg px-3 py-2">
          <span className="font-medium text-destructive mr-1">Excluindo:</span>
          {excludedCursos.map((c) => (
            <Badge
              key={c}
              variant="outline"
              className="border-destructive/30 bg-destructive/10 text-destructive gap-1 pl-2 pr-1 py-0.5 text-[11px]"
            >
              <span>{c}</span>
              <button
                type="button"
                onClick={() => toggleExcludedCurso(c)}
                className="hover:bg-destructive/20 rounded-full p-0.5"
                title="Remover exclusão"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <div className="flex flex-wrap items-center gap-1.5 ml-1">
            <span className="text-muted-foreground">Quem também faz outra pós:</span>
            <div className="inline-flex rounded-md border border-border bg-background/90 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setExcludeMode("strict");
                  setPage(1);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  excludeMode === "strict"
                    ? "bg-destructive/20 text-destructive"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Excluir também
              </button>
              <button
                type="button"
                onClick={() => {
                  setExcludeMode("keep-others");
                  setPage(1);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  excludeMode === "keep-others"
                    ? "bg-primary/20 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Manter na lista
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setExcludedCursos([]);
              setPage(1);
            }}
            className="ml-auto text-muted-foreground hover:text-foreground underline"
          >
            Limpar
          </button>
        </div>
      )}

      {/* Chips de resumo dos 4 status */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
          <UserCheck className="h-3 w-3" /> Ativa: {counts.Ativa}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/20">
          <Sparkles className="h-3 w-3" /> Pré-confirmada: {counts["Pré-confirmada"]}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
          <Clock className="h-3 w-3" /> Formando: {counts.Formando}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="h-3 w-3" /> Concluída: {counts.Concluída}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/40">
            <tr className="text-muted-foreground uppercase tracking-wider text-[11px]">
              <th className="text-left font-medium py-2.5 px-3">Aluno(a)</th>
              <th className="text-left font-medium py-2.5 px-3">Pós-Graduação</th>
              <th className="text-left font-medium py-2.5 px-3">Status</th>
              <th className="text-left font-medium py-2.5 px-3">Data de Início</th>
              <th className="text-left font-medium py-2.5 px-3">Data Final</th>
              <th className="text-left font-medium py-2.5 px-3">Contato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {pageItems.length > 0 ? (
              pageItems.map((a) => {
                const rawDigits = normalizePhone(a.telefone);
                const waNumber = rawDigits.length <= 11 ? `55${rawDigits}` : rawDigits;
                const waLink = rawDigits ? `https://wa.me/${waNumber}` : "";

                return (
                  <tr key={a.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-foreground max-w-[200px] truncate" title={a.nome}>
                        {a.nome}
                      </div>
                      {a.email && (
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1 max-w-[220px] truncate">
                          <Mail className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{a.email}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-secondary text-secondary-foreground">
                        <GraduationCap className="h-3 w-3 opacity-70" />
                        {a.cursoLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1">
                        {a.statuses.map((st) => (
                          <Badge key={st} variant="outline" className={`gap-1 ${statusBadgeClass(st)}`}>
                            {st}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 opacity-60" />
                        {a.dataInicio}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 opacity-60" />
                        {a.dataFinal}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {rawDigits ? (
                        <a
                          href={waLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                          title="Abrir conversa no WhatsApp"
                        >
                          <Phone className="h-3 w-3 shrink-0" />
                          <span className="tabular-nums">{formatPhone(a.telefone)}</span>
                          <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="py-8 text-center text-muted-foreground">
                  Nenhum aluno encontrado com os filtros aplicados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 0 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
          <span>
            Mostrando{" "}
            <span className="font-medium text-foreground">
              {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)}
            </span>{" "}
            de <span className="font-medium text-foreground">{filtered.length}</span> alunos
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="px-2 tabular-nums">
              Página {currentPage} de {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
