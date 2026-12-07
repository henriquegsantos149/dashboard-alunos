import { useMemo, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  CalendarRange,
  Users,
  Sparkles,
  Download,
  BarChart3,
} from "lucide-react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getCol, getMatriculaId, parseDateBR, POS_LABELS } from "@/lib/sheets";
import { CURSO_COLORS } from "@/lib/chartColors";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Row = Record<string, string> & { _curso?: string };

export const MIN_MATRICULA_YEAR = 2024;

const VALID_STATUSES = new Set([
  "Ativa",
  "Pré-confirmada",
  "Formando",
  "Concluída",
  "Não concluída",
]);

const STATUS_RANK: Record<string, number> = {
  Ativa: 5,
  "Pré-confirmada": 4,
  Formando: 3,
  Concluída: 2,
  "Não concluída": 1,
};

const MESES_CURTOS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const stripAccents = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const looseKey = (s: string) => stripAccents(s).replace(/[^a-z0-9]/g, "");

export function matchMatriculaStatusAnual(raw: string): string {
  const v = stripAccents(raw);
  if (!v) return "";
  if (v.includes("cancel")) return "Cancelada";
  if (v.includes("indefer")) return "Indeferida";
  if (v.includes("nao conclu")) return "Não concluída";
  if (v.includes("pre-confirm") || v.includes("preconfirm")) return "Pré-confirmada";
  if (v.includes("ativa")) return "Ativa";
  if (v.includes("formando")) return "Formando";
  if (v.includes("conclu")) return "Concluída";
  return "";
}

export interface MatriculaUnicaPos {
  studentKey: string;
  curso: string;
  status: string;
  dataInicio: Date;
  year: number;
  month: number; // 0..11
  day: number; // 1..31
  isNovoNaCasa: boolean;
}

/**
 * Deduplica matrículas por (aluno + pós-graduação), ignorando Cancelada/Indeferida
 * e considerando anos a partir de 2023 até o ano de referência.
 */
export function computeMatriculasElegiveisPorPos(
  posRows: Row[],
  referenceDate: Date = new Date(),
): MatriculaUnicaPos[] {
  const maxYear = referenceDate.getFullYear();

  type RawEntry = {
    email: string;
    matricula: string;
    nomeKey: string;
    curso: string;
    status: string;
    rank: number;
    dataInicio: Date;
  };

  const candidates: RawEntry[] = [];
  for (const r of posRows) {
    const status = matchMatriculaStatusAnual(getCol(r, ["Status de Matrícula", "Status"]));
    if (!VALID_STATUSES.has(status)) continue;

    const dataInicio = parseDateBR(
      getCol(r, ["Data de Início", "Data de Inicio", "Início", "Inicio"]),
    );
    if (!dataInicio || isNaN(dataInicio.getTime())) continue;

    const year = dataInicio.getFullYear();
    if (year < MIN_MATRICULA_YEAR || year > maxYear) continue;

    const curso = ((r._curso as string) || getCol(r, ["Nome do Curso", "Curso"])).trim();
    if (!curso) continue;

    const email = getCol(r, ["E-mail", "Email"]).trim().toLowerCase();
    const matricula = getMatriculaId(r).toLowerCase();
    const nome = getCol(r, ["Aluno(a)", "Nome do Aluno", "Aluno", "Nome"]).trim();
    const nomeKey = looseKey(nome);
    if (!email && !matricula && !nomeKey) continue;

    candidates.push({
      email,
      matricula,
      nomeKey,
      curso,
      status,
      rank: STATUS_RANK[status] ?? 0,
      dataInicio,
    });
  }

  // Union-Find global para identificar o mesmo aluno em qualquer curso/aba
  const parent = candidates.map((_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byEmail = new Map<string, number>();
  const byMat = new Map<string, number>();
  const byName = new Map<string, number>();

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.email) {
      const prev = byEmail.get(c.email);
      if (prev !== undefined) union(prev, i);
      else byEmail.set(c.email, i);
    }
    if (c.matricula) {
      const prev = byMat.get(c.matricula);
      if (prev !== undefined) union(prev, i);
      else byMat.set(c.matricula, i);
    }
    if (c.nomeKey) {
      const prev = byName.get(c.nomeKey);
      if (prev !== undefined) union(prev, i);
      else byName.set(c.nomeKey, i);
    }
  }

  // Deduplica por (studentRoot + curso)
  const byStudentCourse = new Map<string, { root: number; entry: RawEntry }>();
  for (let i = 0; i < candidates.length; i++) {
    const root = find(i);
    const entry = candidates[i];
    const key = `${root}::${entry.curso}`;
    const cur = byStudentCourse.get(key);
    if (!cur) {
      byStudentCourse.set(key, { root, entry });
    } else {
      const betterRank = entry.rank > cur.entry.rank;
      const sameRankEarlier =
        entry.rank === cur.entry.rank &&
        entry.dataInicio.getTime() < cur.entry.dataInicio.getTime();
      if (betterRank || sameRankEarlier) {
        byStudentCourse.set(key, { root, entry });
      }
    }
  }

  // Descobre qual foi a 1ª pós de cada aluno (para separar aluno novo na casa vs upgrade/2ª pós)
  const earliestByRoot = new Map<number, { time: number; curso: string }>();
  for (const { root, entry } of byStudentCourse.values()) {
    const t = entry.dataInicio.getTime();
    const prev = earliestByRoot.get(root);
    if (!prev || t < prev.time || (t === prev.time && entry.curso.localeCompare(prev.curso) < 0)) {
      earliestByRoot.set(root, { time: t, curso: entry.curso });
    }
  }

  const out: MatriculaUnicaPos[] = [];
  for (const { root, entry } of byStudentCourse.values()) {
    const first = earliestByRoot.get(root)!;
    const isNovoNaCasa =
      entry.dataInicio.getTime() === first.time && entry.curso === first.curso;
    out.push({
      studentKey: String(root),
      curso: entry.curso,
      status: entry.status,
      dataInicio: entry.dataInicio,
      year: entry.dataInicio.getFullYear(),
      month: entry.dataInicio.getMonth(),
      day: entry.dataInicio.getDate(),
      isNovoNaCasa,
    });
  }

  return out;
}

export type ComparisonScope = "full" | "ytd";

export interface AnnualMatrixRow {
  curso: string;
  countsByYear: Record<number, number>;
  novosByYear: Record<number, number>;
  total: number;
}

export interface AnnualAnalysisResult {
  years: number[];
  rows: AnnualMatrixRow[];
  totalsByYear: Record<number, number>;
  novosTotalsByYear: Record<number, number>;
  upgradesTotalsByYear: Record<number, number>;
}

export function buildAnnualAnalysis(
  entries: MatriculaUnicaPos[],
  scope: ComparisonScope,
  referenceDate: Date = new Date(),
): AnnualAnalysisResult {
  const currentYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refDay = referenceDate.getDate();

  const filtered = entries.filter((e) => {
    if (scope === "full") return true;
    return e.month < refMonth || (e.month === refMonth && e.day <= refDay);
  });

  const yearsSet = new Set<number>();
  for (let y = MIN_MATRICULA_YEAR; y <= currentYear; y++) yearsSet.add(y);
  for (const e of filtered) yearsSet.add(e.year);
  const years = Array.from(yearsSet).sort((a, b) => a - b);

  const cursosList = Object.values(POS_LABELS);
  const extras = Array.from(new Set(filtered.map((e) => e.curso))).filter(
    (c) => !cursosList.includes(c),
  );
  const allCursos = [...cursosList, ...extras];

  const rows: AnnualMatrixRow[] = allCursos.map((curso) => {
    const countsByYear: Record<number, number> = {};
    const novosByYear: Record<number, number> = {};
    for (const y of years) {
      countsByYear[y] = 0;
      novosByYear[y] = 0;
    }
    return { curso, countsByYear, novosByYear, total: 0 };
  });

  const rowMap = new Map(rows.map((r) => [r.curso, r]));
  const totalsByYear: Record<number, number> = {};
  const novosTotalsByYear: Record<number, number> = {};
  const upgradesTotalsByYear: Record<number, number> = {};
  for (const y of years) {
    totalsByYear[y] = 0;
    novosTotalsByYear[y] = 0;
    upgradesTotalsByYear[y] = 0;
  }

  for (const e of filtered) {
    const row = rowMap.get(e.curso);
    if (!row) continue;
    row.countsByYear[e.year] = (row.countsByYear[e.year] ?? 0) + 1;
    row.total += 1;
    totalsByYear[e.year] = (totalsByYear[e.year] ?? 0) + 1;
    if (e.isNovoNaCasa) {
      row.novosByYear[e.year] = (row.novosByYear[e.year] ?? 0) + 1;
      novosTotalsByYear[e.year] = (novosTotalsByYear[e.year] ?? 0) + 1;
    } else {
      upgradesTotalsByYear[e.year] = (upgradesTotalsByYear[e.year] ?? 0) + 1;
    }
  }

  return {
    years,
    rows: rows.filter((r) => r.total > 0 || cursosList.includes(r.curso)),
    totalsByYear,
    novosTotalsByYear,
    upgradesTotalsByYear,
  };
}

function formatDeltaPct(curr: number, prev: number): {
  diff: number;
  pct: number | null;
  label: string;
  direction: "up" | "down" | "flat";
} {
  const diff = curr - prev;
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  if (prev === 0) {
    if (curr === 0) return { diff: 0, pct: 0, label: "0%", direction: "flat" };
    return { diff, pct: null, label: `+${diff}`, direction: "up" };
  }
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct > 0 ? "+" : "";
  return {
    diff,
    pct,
    label: `${sign}${pct.toFixed(1).replace(".", ",")}%`,
    direction,
  };
}

export type RecentPeriod = "14d" | "30d" | "6m";

export const RECENT_PERIOD_LABELS: Record<RecentPeriod, string> = {
  "14d": "Últimas 2 semanas",
  "30d": "Último mês",
  "6m": "Últimos 6 meses",
};

export function buildRecentTimeline(
  entries: MatriculaUnicaPos[],
  selectedCurso: string,
  period: RecentPeriod,
  referenceDate: Date = new Date(),
): {
  points: Array<{ key: string; label: string; total: number } & Record<string, string | number>>;
  cursosPresentes: string[];
  total: number;
} {
  const endDay = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const cursosSet = new Set<string>();
  const buckets = new Map<string, { key: string; label: string; total: number } & Record<string, string | number>>();

  const dayKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dayLabel = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  const monthKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const monthLabel = (d: Date) =>
    `${MESES_CURTOS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;

  if (period === "14d" || period === "30d") {
    const days = period === "14d" ? 14 : 30;
    for (let offset = days - 1; offset >= 0; offset--) {
      const d = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() - offset);
      const k = dayKey(d);
      buckets.set(k, { key: k, label: dayLabel(d), total: 0 });
    }
  } else {
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(endDay.getFullYear(), endDay.getMonth() - offset, 1);
      const k = monthKey(d);
      buckets.set(k, { key: k, label: monthLabel(d), total: 0 });
    }
  }

  let total = 0;
  for (const e of entries) {
    if (selectedCurso !== "all" && e.curso !== selectedCurso) continue;
    const entryDay = new Date(e.year, e.month, e.day);
    if (entryDay > endDay) continue;
    const k = period === "6m" ? monthKey(entryDay) : dayKey(entryDay);
    const bucket = buckets.get(k);
    if (!bucket) continue;
    bucket[e.curso] = ((bucket[e.curso] as number) ?? 0) + 1;
    bucket.total += 1;
    total += 1;
    cursosSet.add(e.curso);
  }

  const orderedCursos = Object.values(POS_LABELS).filter((c) => cursosSet.has(c));
  const extraCursos = Array.from(cursosSet).filter((c) => !orderedCursos.includes(c));

  return {
    points: Array.from(buckets.values()),
    cursosPresentes: [...orderedCursos, ...extraCursos],
    total,
  };
}

export function MatriculasAnuaisSection({
  posRows,
  loading,
}: {
  posRows: Row[];
  loading: boolean;
}) {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const [selectedCurso, setSelectedCurso] = useState<string>("all");
  const [baseYear, setBaseYear] = useState<number>(currentYear);
  const [scope, setScope] = useState<ComparisonScope>("full");
  const [chartMode, setChartMode] = useState<"yoy" | "recent">("yoy");
  const [recentPeriod, setRecentPeriod] = useState<RecentPeriod>("30d");

  const entries = useMemo(() => computeMatriculasElegiveisPorPos(posRows, now), [posRows, now]);

  const analysis = useMemo(
    () => buildAnnualAnalysis(entries, scope, now),
    [entries, scope, now],
  );

  const comparableYears = useMemo(
    () => analysis.years.filter((y) => y > MIN_MATRICULA_YEAR),
    [analysis.years],
  );

  const effectiveBaseYear = analysis.years.includes(baseYear)
    ? baseYear
    : analysis.years[analysis.years.length - 1] ?? currentYear;
  const prevYear = effectiveBaseYear - 1;

  // Totais para o curso selecionado (ou Todas as Pós)
  const kpi = useMemo(() => {
    const scopeEntries = entries.filter((e) => {
      if (selectedCurso !== "all" && e.curso !== selectedCurso) return false;
      if (scope === "ytd") {
        const refM = now.getMonth();
        const refD = now.getDate();
        if (e.month > refM || (e.month === refM && e.day > refD)) return false;
      }
      return true;
    });

    const inBase = scopeEntries.filter((e) => e.year === effectiveBaseYear);
    const inPrev = scopeEntries.filter((e) => e.year === prevYear);
    const currCount = inBase.length;
    const prevCount = inPrev.length;
    const novosCurr = inBase.filter((e) => e.isNovoNaCasa).length;
    const upgradesCurr = currCount - novosCurr;
    const delta = formatDeltaPct(currCount, prevCount);

    return { currCount, prevCount, novosCurr, upgradesCurr, delta };
  }, [entries, selectedCurso, scope, effectiveBaseYear, prevYear, now]);

  // Dados mensais lado a lado (prevYear vs effectiveBaseYear)
  const monthlyComparison = useMemo(() => {
    const refM = now.getMonth();
    const refD = now.getDate();

    const buckets = MESES_CURTOS.map((mes, idx) => ({
      mes,
      monthIdx: idx,
      prev: 0,
      curr: 0,
    }));

    for (const e of entries) {
      if (selectedCurso !== "all" && e.curso !== selectedCurso) continue;
      if (scope === "ytd" && (e.month > refM || (e.month === refM && e.day > refD))) {
        continue;
      }
      if (e.year === prevYear) buckets[e.month].prev += 1;
      else if (e.year === effectiveBaseYear) buckets[e.month].curr += 1;
    }

    return buckets.map((b) => ({
      mes: b.mes,
      [String(prevYear)]: b.prev,
      [String(effectiveBaseYear)]: b.curr,
      diff: b.curr - b.prev,
    }));
  }, [entries, selectedCurso, scope, prevYear, effectiveBaseYear, now]);

  const recentTimeline = useMemo(
    () => buildRecentTimeline(entries, selectedCurso, recentPeriod, now),
    [entries, selectedCurso, recentPeriod, now],
  );

  const refDateLabel = `${String(now.getDate()).padStart(2, "0")}/${String(
    now.getMonth() + 1,
  ).padStart(2, "0")}`;

  const exportAnnualCSV = () => {
    const esc = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const years = analysis.years;
    const header = [
      "Pós-Graduação",
      ...years.map((y) => String(y)),
      `Variação ${prevYear}→${effectiveBaseYear} (Qtd)`,
      `Variação ${prevYear}→${effectiveBaseYear} (%)`,
      "Total Acumulado",
    ];

    const lines = [header.map(esc).join(",")];
    for (const row of analysis.rows) {
      const curr = row.countsByYear[effectiveBaseYear] ?? 0;
      const prev = row.countsByYear[prevYear] ?? 0;
      const d = formatDeltaPct(curr, prev);
      lines.push(
        [
          row.curso,
          ...years.map((y) => row.countsByYear[y] ?? 0),
          d.diff > 0 ? `+${d.diff}` : d.diff,
          d.label,
          row.total,
        ]
          .map(esc)
          .join(","),
      );
    }

    const totCurr = analysis.totalsByYear[effectiveBaseYear] ?? 0;
    const totPrev = analysis.totalsByYear[prevYear] ?? 0;
    const totD = formatDeltaPct(totCurr, totPrev);
    const grandTotal = years.reduce((s, y) => s + (analysis.totalsByYear[y] ?? 0), 0);
    lines.push(
      [
        "TOTAL GERAL",
        ...years.map((y) => analysis.totalsByYear[y] ?? 0),
        totD.diff > 0 ? `+${totD.diff}` : totD.diff,
        totD.label,
        grandTotal,
      ]
        .map(esc)
        .join(","),
    );

    const blob = new Blob(["\ufeff" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `comparativo-anual-matriculas-pos-${scope}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const courseBarColor =
    selectedCurso === "all"
      ? "hsl(var(--primary))"
      : CURSO_COLORS[selectedCurso] ?? "hsl(var(--primary))";

  return (
    <section className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-6 space-y-6">
      {/* Cabeçalho & Controles */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 text-foreground tracking-tight">
            <BarChart3 className="h-5 w-5 text-primary" />
            Comparativo Anual de Novas Matrículas (Pós-Graduações)
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Evolução ano a ano a partir de 2024 pela <span className="text-foreground font-medium">Data de Início</span>,
            deduplicada por aluno em cada pós (exclui Canceladas e Indeferidas; inclui Ativa, Pré-confirmada,
            Formando, Concluída e Não concluída).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Select value={selectedCurso} onValueChange={setSelectedCurso}>
            <SelectTrigger className="h-9 w-[170px] text-xs bg-background/60">
              <SelectValue placeholder="Curso" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Todas as Pós
              </SelectItem>
              {analysis.rows.map((r) => (
                <SelectItem key={r.curso} value={r.curso} className="text-xs">
                  {r.curso}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(effectiveBaseYear)}
            onValueChange={(v) => setBaseYear(Number(v))}
          >
            <SelectTrigger className="h-9 w-[150px] text-xs bg-background/60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {comparableYears
                .slice()
                .reverse()
                .map((y) => (
                  <SelectItem key={y} value={String(y)} className="text-xs">
                    {y} vs {y - 1}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope("full")}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                scope === "full"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Considera o ano inteiro (Jan a Dez)"
            >
              Ano completo
            </button>
            <button
              type="button"
              onClick={() => setScope("ytd")}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                scope === "ytd"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title={`Compara de 01/01 até ${refDateLabel} em cada ano`}
            >
              Até {refDateLabel}
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            onClick={exportAnnualCSV}
            disabled={loading || entries.length === 0}
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </Button>
        </div>
      </div>

      {/* KPIs de Comparação Direta */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          color="primary"
          icon={CalendarRange}
          label={`Matrículas ${effectiveBaseYear}`}
          value={kpi.currCount}
          hint={`${selectedCurso === "all" ? "Todas as Pós" : selectedCurso}${
            scope === "ytd" ? ` · até ${refDateLabel}` : ""
          }`}
          loading={loading}
        />
        <StatCard
          color="info"
          icon={Users}
          label={`Matrículas ${prevYear}`}
          value={kpi.prevCount}
          hint={`${selectedCurso === "all" ? "Todas as Pós" : selectedCurso}${
            scope === "ytd" ? ` · até ${refDateLabel}` : ""
          }`}
          loading={loading}
        />
        <StatCard
          color={
            kpi.delta.direction === "up"
              ? "primary"
              : kpi.delta.direction === "down"
              ? "destructive"
              : "warning"
          }
          icon={
            kpi.delta.direction === "up"
              ? TrendingUp
              : kpi.delta.direction === "down"
              ? TrendingDown
              : Minus
          }
          label={`Variação (${prevYear} → ${effectiveBaseYear})`}
          value={`${kpi.delta.diff > 0 ? "+" : ""}${kpi.delta.diff} (${kpi.delta.label})`}
          hint={
            kpi.delta.direction === "up"
              ? "Crescimento de novas matrículas"
              : kpi.delta.direction === "down"
              ? "Queda de novas matrículas"
              : "Mesmo volume do ano anterior"
          }
          loading={loading}
        />
        <StatCard
          color="pink"
          icon={Sparkles}
          label={`Novos vs Recompra (${effectiveBaseYear})`}
          value={`${kpi.novosCurr} novos`}
          hint={`${kpi.upgradesCurr} já eram alunos (2ª+ pós)`}
          info={`Das ${kpi.currCount} matrículas de ${effectiveBaseYear}, ${kpi.novosCurr} são de pessoas fazendo sua 1ª pós na Ambiental Pro e ${kpi.upgradesCurr} são de alunos que já tinham matrícula em outra pós antes.`}
          loading={loading}
        />
      </div>

      {/* Tabela Matriz Ano a Ano por Pós-Graduação */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Visão por Pós-Graduação ({analysis.years[0]}–{analysis.years[analysis.years.length - 1]})
          </span>
          <span className="hidden sm:inline">
            Clique em uma pós para visualizar o comparativo mensal abaixo
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-card/40">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 border-b border-border text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-4 py-3">Pós-Graduação</th>
                {analysis.years.map((y) => (
                  <th
                    key={y}
                    className={`text-right font-semibold px-4 py-3 tabular-nums ${
                      y === effectiveBaseYear ? "text-primary" : ""
                    }`}
                  >
                    {y}
                  </th>
                ))}
                <th className="text-right font-semibold px-4 py-3">
                  Var. {prevYear}→{effectiveBaseYear}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {analysis.rows.map((row) => {
                const isSelected = selectedCurso === row.curso;
                const currVal = row.countsByYear[effectiveBaseYear] ?? 0;
                const prevVal = row.countsByYear[prevYear] ?? 0;
                const delta = formatDeltaPct(currVal, prevVal);

                return (
                  <tr
                    key={row.curso}
                    onClick={() =>
                      setSelectedCurso((prev) => (prev === row.curso ? "all" : row.curso))
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected ? "bg-primary/10" : "hover:bg-muted/30"
                    }`}
                    title={
                      isSelected
                        ? "Clique para voltar a Todas as Pós"
                        : `Clique para filtrar o gráfico mensal em ${row.curso}`
                    }
                  >
                    <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ background: CURSO_COLORS[row.curso] ?? "hsl(var(--primary))" }}
                        />
                        <span>{row.curso}</span>
                        {isSelected && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-semibold">
                            Selecionada
                          </span>
                        )}
                      </div>
                    </td>

                    {analysis.years.map((y, idx) => {
                      const val = row.countsByYear[y] ?? 0;
                      const prevYVal = idx > 0 ? row.countsByYear[analysis.years[idx - 1]] ?? 0 : null;
                      const yoy = prevYVal !== null ? formatDeltaPct(val, prevYVal) : null;

                      return (
                        <td key={y} className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-foreground">{val}</div>
                          {yoy && (prevYVal > 0 || val > 0) && (
                            <div
                              className={`text-[10px] ${
                                yoy.direction === "up"
                                  ? "text-emerald-400"
                                  : yoy.direction === "down"
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {yoy.label}
                            </div>
                          )}
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          delta.direction === "up"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : delta.direction === "down"
                            ? "bg-destructive/15 text-destructive border-destructive/30"
                            : "bg-muted/60 text-muted-foreground border-border"
                        }`}
                      >
                        {delta.diff > 0 ? "+" : ""}
                        {delta.diff} ({delta.label})
                      </span>
                    </td>
                  </tr>
                );
              })}

              {/* Linha de Total Geral */}
              {(() => {
                const totCurr = analysis.totalsByYear[effectiveBaseYear] ?? 0;
                const totPrev = analysis.totalsByYear[prevYear] ?? 0;
                const totDelta = formatDeltaPct(totCurr, totPrev);
                return (
                  <tr
                    onClick={() => setSelectedCurso("all")}
                    className={`bg-muted/30 font-semibold cursor-pointer hover:bg-muted/50 transition-colors ${
                      selectedCurso === "all" ? "ring-1 ring-inset ring-primary/30" : ""
                    }`}
                    title="Clique para visualizar Todas as Pós no gráfico mensal"
                  >
                    <td className="px-4 py-3 text-foreground">Total Geral (Todas as Pós)</td>
                    {analysis.years.map((y, idx) => {
                      const val = analysis.totalsByYear[y] ?? 0;
                      const prevYVal =
                        idx > 0 ? analysis.totalsByYear[analysis.years[idx - 1]] ?? 0 : null;
                      const yoy = prevYVal !== null ? formatDeltaPct(val, prevYVal) : null;
                      return (
                        <td key={y} className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          <div className="text-foreground">{val}</div>
                          {yoy && (prevYVal > 0 || val > 0) && (
                            <div
                              className={`text-[10px] font-normal ${
                                yoy.direction === "up"
                                  ? "text-emerald-400"
                                  : yoy.direction === "down"
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {yoy.label}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          totDelta.direction === "up"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : totDelta.direction === "down"
                            ? "bg-destructive/15 text-destructive border-destructive/30"
                            : "bg-muted/60 text-muted-foreground border-border"
                        }`}
                      >
                        {totDelta.diff > 0 ? "+" : ""}
                        {totDelta.diff} ({totDelta.label})
                      </span>
                    </td>
                  </tr>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {/* Gráfico: Comparativo Mês a Mês OU Ritmo Recente */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {chartMode === "yoy"
                ? `Comparativo Mês a Mês: ${prevYear} vs ${effectiveBaseYear}`
                : `Ritmo Recente (${RECENT_PERIOD_LABELS[recentPeriod].toLowerCase()} · ${recentTimeline.total} matrículas)`}{" "}
              —{" "}
              <span className="text-primary">
                {selectedCurso === "all" ? "Todas as Pós" : selectedCurso}
              </span>
            </h3>
            <p className="text-xs text-muted-foreground">
              {chartMode === "yoy"
                ? "Identifique em quais meses do ano houve crescimento ou queda de novas matrículas."
                : "Acompanhamento de curto prazo com a mesma contagem limpa (sem canceladas/indeferidas e sem duplicidade)."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartMode("yoy")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  chartMode === "yoy"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Mês a Mês ({prevYear} vs {effectiveBaseYear})
              </button>
              <button
                type="button"
                onClick={() => setChartMode("recent")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  chartMode === "recent"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Ritmo Recente
              </button>
            </div>

            {chartMode === "recent" && (
              <Select value={recentPeriod} onValueChange={(v) => setRecentPeriod(v as RecentPeriod)}>
                <SelectTrigger className="h-8 w-[170px] text-xs bg-background/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(RECENT_PERIOD_LABELS) as RecentPeriod[]).map((p) => (
                    <SelectItem key={p} value={p} className="text-xs">
                      {RECENT_PERIOD_LABELS[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {selectedCurso !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedCurso("all")}
                className="text-xs text-primary hover:underline ml-1"
              >
                Ver todas as pós
              </button>
            )}
          </div>
        </div>

        <div className="h-[300px] w-full pt-2">
          {loading ? (
            <div className="h-full grid place-items-center text-xs text-muted-foreground">
              Carregando…
            </div>
          ) : chartMode === "yoy" ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyComparison}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  opacity={0.4}
                />
                <XAxis
                  dataKey="mes"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey={String(prevYear)}
                  name={`${prevYear}`}
                  fill="hsl(var(--muted-foreground))"
                  fillOpacity={0.45}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey={String(effectiveBaseYear)}
                  name={`${effectiveBaseYear}`}
                  fill={courseBarColor}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : recentTimeline.total === 0 ? (
            <div className="h-full grid place-items-center text-xs text-muted-foreground">
              Nenhuma nova matrícula registrada neste recorte recente.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={recentTimeline.points}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  opacity={0.4}
                />
                <XAxis
                  dataKey="label"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  interval={recentPeriod === "30d" ? 2 : 0}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {selectedCurso === "all" ? (
                  recentTimeline.cursosPresentes.map((curso) => (
                    <Bar
                      key={curso}
                      dataKey={curso}
                      stackId="recent"
                      fill={CURSO_COLORS[curso] ?? "hsl(var(--primary))"}
                      radius={[2, 2, 0, 0]}
                    />
                  ))
                ) : (
                  <Bar
                    dataKey="total"
                    name={selectedCurso}
                    fill={courseBarColor}
                    radius={[4, 4, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}
