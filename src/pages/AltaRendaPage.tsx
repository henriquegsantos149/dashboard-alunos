import { useEffect, useMemo, useState } from "react";
import { useSheetsData } from "@/lib/sheets";
import {
  buildAltaRendaAlunos,
  CURSO_OPTIONS,
  formatDateDisplay,
  formatDaysAgo,
  formatPhone,
  getEffectiveDate,
  normalizePhone,
  ORIGEM_OPTIONS,
  stripAccents,
  type AltaRendaAluno,
  type AltaRendaStatus,
  type OrigemFilter,
} from "@/lib/altaRenda";
import {
  Wallet,
  Search,
  Download,
  Phone,
  Trophy,
  Gem,
  AlertCircle,
  Calendar,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Circle,
  CheckSquare,
  History,
  Undo2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatCard } from "@/components/StatCard";
import { toast } from "sonner";

const STATUS_META: Record<AltaRendaStatus, { label: string; className: string; icon: any }> = {
  diamante: {
    label: "Aluno Diamante",
    className:
      "bg-cyan-500/15 text-cyan-300 border-cyan-400/30 dark:bg-cyan-400/10 dark:text-cyan-200",
    icon: Gem,
  },
  "10k": {
    label: "Aluno 10K/mês",
    className: "bg-primary/15 text-primary border-primary/30",
    icon: Trophy,
  },
  potencial: {
    label: "Potencial (fora da ação)",
    className: "bg-warning/15 text-warning border-warning/30",
    icon: AlertCircle,
  },
};

type PeriodoFilter =
  | "all"
  | "30d"
  | "60d"
  | "90d"
  | "180d"
  | "365d"
  | "mais1ano"
  | "mais2anos"
  | "sem_data";

const PERIODO_OPTIONS = [
  { value: "all", label: "Todos os períodos" },
  { value: "30d", label: "Últimos 30 dias (muito recentes)" },
  { value: "60d", label: "Últimos 60 dias" },
  { value: "90d", label: "Últimos 90 dias (3 meses)" },
  { value: "180d", label: "Últimos 6 meses" },
  { value: "365d", label: "Último 1 ano" },
  { value: "mais1ano", label: "Mais de 1 ano (veteranos)" },
  { value: "mais2anos", label: "Mais de 2 anos" },
  { value: "sem_data", label: "Sem data registrada" },
] as const;

type ContatoFilter = "all" | "contactado" | "pendente" | "manual";

const CONTATO_FILTER_OPTIONS: { value: ContatoFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "contactado", label: "Contactados" },
  { value: "pendente", label: "Não contactados" },
  { value: "manual", label: "Marcados neste navegador" },
];

type SortOption = "recente" | "antigo" | "nome-asc" | "nome-desc";

const SORT_OPTIONS = [
  { value: "recente", label: "Mais recentes primeiro" },
  { value: "antigo", label: "Mais antigos primeiro" },
  { value: "nome-asc", label: "Nome (A a Z)" },
  { value: "nome-desc", label: "Nome (Z a A)" },
] as const;

const CONTATO_STORAGE_KEY = "dash_alta_renda_contatos_v1";

type LocalContatoEntry = {
  checked: boolean;
  checkedAt: string;
};

function loadLocalContatos(): Record<string, LocalContatoEntry> {
  try {
    const raw = localStorage.getItem(CONTATO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function formatCheckedAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AltaRendaPage() {
  const { data, isLoading } = useSheetsData();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AltaRendaStatus>("all");
  const [cursoFilter, setCursoFilter] = useState<string>("all");
  const [origemFilter, setOrigemFilter] = useState<OrigemFilter>("all");
  const [periodoFilter, setPeriodoFilter] = useState<PeriodoFilter>("all");
  const [contatoFilter, setContatoFilter] = useState<ContatoFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("recente");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [localContatos, setLocalContatos] = useState<Record<string, LocalContatoEntry>>(() =>
    loadLocalContatos(),
  );

  useEffect(() => {
    try {
      localStorage.setItem(CONTATO_STORAGE_KEY, JSON.stringify(localContatos));
    } catch {
      // Ignora erro de armazenamento em modo privado/bloqueado
    }
  }, [localContatos]);

  const alunos = useMemo<AltaRendaAluno[]>(() => buildAltaRendaAlunos(data), [data]);

  const getLocalContato = (a: AltaRendaAluno): LocalContatoEntry | null => {
    const direct = localContatos[a.contactKey];
    if (direct?.checked) return direct;
    for (const k of a.allKeys) {
      const hit = localContatos[k];
      if (hit?.checked) return hit;
    }
    return null;
  };

  const applyLocalContato = (
    a: AltaRendaAluno,
    checked: boolean,
    checkedAt?: string,
  ) => {
    if (a.contatoPlanilha) return;
    setLocalContatos((prev) => {
      const next = { ...prev };
      if (!checked) {
        delete next[a.contactKey];
        for (const k of a.allKeys) delete next[k];
      } else {
        next[a.contactKey] = {
          checked: true,
          checkedAt: checkedAt || new Date().toISOString(),
        };
      }
      return next;
    });
  };

  const toggleContatoDash = (a: AltaRendaAluno) => {
    if (a.contatoPlanilha) return;
    const existing = getLocalContato(a);
    const nextChecked = !existing?.checked;
    applyLocalContato(a, nextChecked);

    if (nextChecked) {
      toast.success(`Contato marcado: ${a.nome || "Aluno"}`, {
        description: "Salvo neste navegador.",
        duration: 7000,
        action: {
          label: "Desfazer",
          onClick: () => applyLocalContato(a, false),
        },
      });
    } else {
      toast(`Contato desmarcado: ${a.nome || "Aluno"}`, {
        duration: 5000,
        action: {
          label: "Desfazer",
          onClick: () => applyLocalContato(a, true, existing?.checkedAt),
        },
      });
    }
  };

  const manualContatos = useMemo(() => {
    return alunos
      .map((a) => {
        if (a.contatoPlanilha) return null;
        const entry = getLocalContato(a);
        if (!entry?.checked) return null;
        return { aluno: a, checkedAt: entry.checkedAt };
      })
      .filter((x): x is { aluno: AltaRendaAluno; checkedAt: string } => x !== null)
      .sort((x, y) => new Date(y.checkedAt).getTime() - new Date(x.checkedAt).getTime());
  }, [alunos, localContatos]);

  const filtered = useMemo(() => {
    const q = stripAccents(query);
    const now = Date.now();

    return alunos.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (cursoFilter !== "all") {
        const cursosAluno = a.curso.split(", ").map((c) => c.trim());
        if (!cursosAluno.includes(cursoFilter) && !a.curso.includes(cursoFilter)) return false;
      }
      if (origemFilter !== "all") {
        const origens = a.origem.split(", ").map((o) => o.trim());
        const match = origens.some((o) => {
          if (o === origemFilter) return true;
          if (origemFilter === "Ficha de Formados" && (o === "Formados" || o === "Ficha de Formados")) return true;
          if (origemFilter === "Ficha de Matrícula" && (o === "Matrícula" || o === "Ficha de Matrícula")) return true;
          return false;
        });
        if (!match) return false;
      }

      const localEntry = getLocalContato(a);
      const isLocalChecked = !!localEntry?.checked;
      const isContacted = a.contatoPlanilha || isLocalChecked;

      if (contatoFilter === "pendente" && isContacted) return false;
      if (contatoFilter === "contactado" && !isContacted) return false;
      if (contatoFilter === "manual" && (a.contatoPlanilha || !isLocalChecked)) return false;

      const effectiveDate = getEffectiveDate(a, origemFilter);

      if (periodoFilter !== "all") {
        if (periodoFilter === "sem_data") {
          if (effectiveDate !== null) return false;
        } else {
          if (!effectiveDate) return false;
          const diffDays = Math.floor((now - effectiveDate.getTime()) / (1000 * 60 * 60 * 24));
          if (periodoFilter === "30d" && diffDays > 30) return false;
          if (periodoFilter === "60d" && diffDays > 60) return false;
          if (periodoFilter === "90d" && diffDays > 90) return false;
          if (periodoFilter === "180d" && diffDays > 180) return false;
          if (periodoFilter === "365d" && diffDays > 365) return false;
          if (periodoFilter === "mais1ano" && diffDays <= 365) return false;
          if (periodoFilter === "mais2anos" && diffDays <= 730) return false;
        }
      }

      if (!q) return true;

      const qDigits = q.replace(/\D/g, "");
      const matchesPhone =
        qDigits.length >= 3 && !/[a-z/]/.test(q) && normalizePhone(a.telefone).includes(qDigits);
      const dateStr = effectiveDate ? formatDateDisplay(effectiveDate) : "";
      return (
        stripAccents(a.nome).includes(q) ||
        stripAccents(a.email).includes(q) ||
        matchesPhone ||
        stripAccents(a.curso).includes(q) ||
        stripAccents(a.origem).includes(q) ||
        dateStr.includes(q)
      );
    });
  }, [alunos, query, statusFilter, cursoFilter, origemFilter, periodoFilter, contatoFilter, localContatos]);

  const sortedAndFiltered = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === "recente") {
        const da = getEffectiveDate(a, origemFilter)?.getTime() ?? 0;
        const db = getEffectiveDate(b, origemFilter)?.getTime() ?? 0;
        if (db !== da) return db - da;
        return a.nome.localeCompare(b.nome, "pt-BR");
      }
      if (sortBy === "antigo") {
        const da = getEffectiveDate(a, origemFilter)?.getTime() ?? Infinity;
        const db = getEffectiveDate(b, origemFilter)?.getTime() ?? Infinity;
        if (da !== db) return da - db;
        return a.nome.localeCompare(b.nome, "pt-BR");
      }
      if (sortBy === "nome-desc") {
        return b.nome.localeCompare(a.nome, "pt-BR");
      }
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [filtered, sortBy, origemFilter]);

  const stats = useMemo(() => {
    const total = alunos.length;
    const diamante = alunos.filter((a) => a.status === "diamante").length;
    const tenK = alunos.filter((a) => a.status === "10k").length;
    const potenciais = alunos.filter((a) => a.status === "potencial");
    const potencial = potenciais.length;
    const potenciaisPendentes = potenciais.filter(
      (a) => !a.contatoPlanilha && !getLocalContato(a)?.checked,
    ).length;
    return { total, diamante, tenK, potencial, potenciaisPendentes };
  }, [alunos, localContatos]);

  const exportCSV = () => {
    const header = [
      "Nome",
      "Data de Preenchimento",
      "Telefone",
      "E-mail",
      "Curso",
      "Status",
      "Contato 10K",
      "Origem",
    ];
    const rows = sortedAndFiltered.map((a) => {
      const d = getEffectiveDate(a, origemFilter);
      const localEntry = getLocalContato(a);
      const contatoLabel =
        a.contatoPlanilha || localEntry?.checked ? "Contactado" : "Não contactado";
      return [
        a.nome,
        d ? formatDateDisplay(d) : "",
        formatPhone(a.telefone),
        a.email,
        a.curso,
        STATUS_META[a.status].label,
        contatoLabel,
        a.origem,
      ];
    });
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alunos-alta-renda-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setCursoFilter("all");
    setOrigemFilter("all");
    setPeriodoFilter("all");
    setContatoFilter("all");
    setSortBy("recente");
  };

  const toggleNameSort = () => {
    setSortBy((prev) => (prev === "nome-asc" ? "nome-desc" : "nome-asc"));
  };

  const toggleDateSort = () => {
    setSortBy((prev) => (prev === "recente" ? "antigo" : "recente"));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight flex items-center gap-3">
          <Wallet className="h-8 w-8 text-primary" />
          Alunos <span className="text-gradient-brand">Alta Renda</span>
        </h1>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard color="pink" icon={Wallet} label="Total Alta Renda" value={stats.total} loading={isLoading} />
        <StatCard
          color="primary"
          icon={Trophy}
          label="Alunos 10K/mês"
          value={stats.tenK}
          hint="Faturaram 10K em um único mês"
          loading={isLoading}
        />
        <StatCard
          color="info"
          icon={Gem}
          label="Alunos Diamante"
          value={stats.diamante}
          hint="Faturaram 10K em mais de um mês"
          loading={isLoading}
        />
        <StatCard
          color="warning"
          icon={AlertCircle}
          label="Potenciais (fora da ação)"
          value={stats.potencial}
          hint={
            stats.potencial > 0
              ? `${stats.potenciaisPendentes} ainda não contactados`
              : "Declararam ≥ 10K e ainda não estão na ação"
          }
          loading={isLoading}
        />
      </section>

      <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar nome, telefone, e-mail, data…"
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
            <SelectTrigger className="w-full sm:w-auto min-w-[185px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="diamante">Aluno Diamante</SelectItem>
              <SelectItem value="10k">Aluno 10K/mês</SelectItem>
              <SelectItem value="potencial">Potenciais (fora da ação)</SelectItem>
            </SelectContent>
          </Select>
          <Select value={contatoFilter} onValueChange={(v) => setContatoFilter(v as ContatoFilter)}>
            <SelectTrigger className="w-full sm:w-auto min-w-[165px]">
              <CheckSquare className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
              <SelectValue placeholder="Contato 10K" />
            </SelectTrigger>
            <SelectContent>
              {CONTATO_FILTER_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={cursoFilter} onValueChange={setCursoFilter}>
            <SelectTrigger className="w-full sm:w-auto min-w-[155px]">
              <SelectValue placeholder="Curso" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os cursos</SelectItem>
              {CURSO_OPTIONS.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={origemFilter} onValueChange={(v) => setOrigemFilter(v as OrigemFilter)}>
            <SelectTrigger className="w-full sm:w-auto min-w-[165px]">
              <SelectValue placeholder="Origem" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as origens</SelectItem>
              {ORIGEM_OPTIONS.map((origem) => (
                <SelectItem key={origem} value={origem}>
                  {origem}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {sortedAndFiltered.length} de {alunos.length} alunos
            </span>
            {manualContatos.length > 0 && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                title="Ver e desfazer marcações manuais feitas neste navegador"
              >
                <History className="h-3 w-3" />
                Marcações manuais ({manualContatos.length})
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={periodoFilter} onValueChange={(v) => setPeriodoFilter(v as PeriodoFilter)}>
              <SelectTrigger className="w-auto min-w-[175px] h-9 text-xs">
                <Calendar className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Período" />
              </SelectTrigger>
              <SelectContent>
                {PERIODO_OPTIONS.map((p) => (
                  <SelectItem key={p.value} value={p.value} className="text-xs">
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger className="w-auto min-w-[185px] h-9 text-xs">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value} className="text-xs">
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={clearFilters} variant="ghost" size="sm" className="h-9 text-xs">
              Limpar filtros
            </Button>
            <Button onClick={exportCSV} variant="outline" size="sm" className="h-9 text-xs" disabled={!sortedAndFiltered.length}>
              <Download className="h-3.5 w-3.5 mr-1.5" /> Exportar CSV
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th
                  onClick={toggleNameSort}
                  className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap cursor-pointer select-none hover:text-foreground transition-colors group"
                  title="Clique para ordenar por nome"
                >
                  <div className="flex items-center gap-1.5">
                    Nome
                    {sortBy === "nome-asc" && <ArrowUp className="h-3.5 w-3.5 text-primary" />}
                    {sortBy === "nome-desc" && <ArrowDown className="h-3.5 w-3.5 text-primary" />}
                    {sortBy !== "nome-asc" && sortBy !== "nome-desc" && (
                      <ArrowUpDown className="h-3.5 w-3.5 opacity-30 group-hover:opacity-70 transition-opacity" />
                    )}
                  </div>
                </th>
                <th
                  onClick={toggleDateSort}
                  className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap cursor-pointer select-none hover:text-foreground transition-colors group"
                  title="Clique para alternar entre mais recentes e mais antigos"
                >
                  <div className="flex items-center gap-1.5">
                    Data Preenchimento
                    {sortBy === "recente" && <ArrowDown className="h-3.5 w-3.5 text-primary" />}
                    {sortBy === "antigo" && <ArrowUp className="h-3.5 w-3.5 text-primary" />}
                    {sortBy !== "recente" && sortBy !== "antigo" && (
                      <ArrowUpDown className="h-3.5 w-3.5 opacity-30 group-hover:opacity-70 transition-opacity" />
                    )}
                  </div>
                </th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap">Telefone</th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap hidden md:table-cell">E-mail</th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap hidden lg:table-cell">Curso</th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap">Status</th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap">Contato 10K</th>
                <th className="text-left px-2.5 py-2.5 font-semibold whitespace-nowrap hidden md:table-cell">Origem</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground text-sm">
                    Carregando…
                  </td>
                </tr>
              )}
              {!isLoading && sortedAndFiltered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground text-sm">
                    Nenhum aluno encontrado.
                  </td>
                </tr>
              )}
              {sortedAndFiltered.map((a, i) => {
                const phoneDigits = normalizePhone(a.telefone);
                const meta = STATUS_META[a.status];
                const Icon = meta.icon;
                const d = getEffectiveDate(a, origemFilter);
                const localEntry = getLocalContato(a);
                const dashChecked = !!localEntry?.checked;

                return (
                  <tr
                    key={a.contactKey || i}
                    className="border-t border-border/60 hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-2.5 py-2.5 font-medium text-sm min-w-[175px] max-w-[230px]">
                      {a.nome || "—"}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {d ? (
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground/90 text-xs tabular-nums inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                            {formatDateDisplay(d)}
                          </span>
                          <span className="text-[10px] text-muted-foreground pl-5">
                            {formatDaysAgo(d)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {phoneDigits ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-foreground/90 tabular-nums">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0 select-none" />
                          <span className="select-text">{formatPhone(a.telefone)}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td
                      className="px-2.5 py-2.5 text-muted-foreground hidden md:table-cell truncate max-w-[180px] xl:max-w-[230px] text-xs"
                      title={a.email || undefined}
                    >
                      {a.email || "—"}
                    </td>
                    <td
                      className="px-2.5 py-2.5 text-muted-foreground hidden lg:table-cell truncate max-w-[125px] xl:max-w-[165px] text-xs whitespace-nowrap"
                      title={a.curso || undefined}
                    >
                      {a.curso || "—"}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] px-2.5 py-0.5 rounded-full border ${meta.className}`}
                      >
                        {Icon && <Icon className="h-3 w-3 shrink-0" />}
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {a.contatoPlanilha ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                          title={
                            a.status === "10k" || a.status === "diamante"
                              ? "Contactado (aluno já participa da ação 10K/Diamante)"
                              : "Contactado (registrado na Planilha de Alunos)"
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Contactado
                        </span>
                      ) : dashChecked ? (
                        <button
                          type="button"
                          onClick={() => toggleContatoDash(a)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-destructive/15 hover:text-destructive hover:border-destructive/40 transition-colors"
                          title={
                            localEntry?.checkedAt
                              ? `Marcado em ${formatCheckedAt(localEntry.checkedAt)} — clique para desmarcar`
                              : "Contactado (clique para desmarcar)"
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Contactado
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleContatoDash(a)}
                          className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border border-border/80 bg-background/50 text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-primary/10 transition-colors"
                          title="Marcar manualmente como contactado"
                        >
                          <Circle className="h-3 w-3 shrink-0" />
                          Marcar contato
                        </button>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-muted-foreground hidden md:table-cell text-xs whitespace-nowrap">
                      {a.origem || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/80">Elegibilidade & Contato:</span>{" "}
          exibe alunos de Pós/MBA com matrícula{" "}
          <span className="text-foreground/80">Ativa, Pré-confirmada, Concluída ou Formando</span>{" "}
          (além de alunos de extensão/cursos livres). Alunos{" "}
          <span className="text-foreground/80">10K/mês, Diamante</span> e marcados na coluna{" "}
          <span className="text-foreground/80">Contato para ação 10K/mês</span> da Planilha de Alunos
          já entram como Contactado para toda a equipe; marcações manuais feitas no Dash ficam salvas
          neste navegador.
        </p>
      </div>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              Contatos marcados neste navegador
            </DialogTitle>
            <DialogDescription>
              Ordenados do clique mais recente ao mais antigo. Você pode conferir data/hora e desmarcar qualquer contato feito por engano.
            </DialogDescription>
          </DialogHeader>

          {manualContatos.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum contato marcado manualmente neste navegador.
            </p>
          ) : (
            <ul className="max-h-[55vh] overflow-y-auto divide-y divide-border rounded-lg border border-border">
              {manualContatos.map(({ aluno: item, checkedAt }) => (
                <li
                  key={item.contactKey}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.nome || "—"}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {item.telefone ? formatPhone(item.telefone) : "sem telefone"}
                      {item.curso && ` · ${item.curso}`}
                    </div>
                    <div className="text-[11px] text-emerald-400/90 mt-0.5">
                      Marcado em {formatCheckedAt(checkedAt) || "data não registrada"}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toggleContatoDash(item)}
                    className="shrink-0 h-8 text-xs text-muted-foreground hover:text-destructive hover:border-destructive/40"
                  >
                    <Undo2 className="h-3.5 w-3.5 mr-1.5" />
                    Desmarcar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
