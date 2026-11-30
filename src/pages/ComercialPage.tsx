import { useMemo, useState } from "react";
import {
  Calendar,
  Download,
  Flame,
  Target,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Briefcase,
  Check,
  X,
  Search,
  Phone,
} from "lucide-react";
import { useSheetsData, allPosRows, getCol, parseDateBR } from "@/lib/sheets";
import oldFormDataRaw from "@/data/oldForm.json";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const oldFormData = oldFormDataRaw as Record<string, string>[];

function cleanQuestionMarks(s: string): string {
  if (!s) return "";
  return s
    .replace(/biol\?g/gi, "biolog")
    .replace(/ci\?nc/gi, "cienc")
    .replace(/agron\?m/gi, "agronom")
    .replace(/agr\?nom/gi, "agronom")
    .replace(/agr\?col/gi, "agricol")
    .replace(/sanit\?r/gi, "sanitar")
    .replace(/cartogr\?f/gi, "cartograf")
    .replace(/qu\?mic/gi, "quimic")
    .replace(/mec\?nic/gi, "mecanic")
    .replace(/el\?tric/gi, "eletric")
    .replace(/h\?dric/gi, "hidric")
    .replace(/tecn\?log/gi, "tecnolog")
    .replace(/log\?stic/gi, "logistic")
    .replace(/geol\?g/gi, "geolog")
    .replace(/matem\?t/gi, "matemat")
    .replace(/gest\?o/gi, "gestao")
    .replace(/gradua\?\?o/gi, "graduacao")
    .replace(/forma\?\?o/gi, "formacao")
    .replace(/produ\?\?o/gi, "producao")
    .replace(/informa\?\?o/gi, "informacao")
    .replace(/computa\?\?o/gi, "computacao")
    .replace(/educa\?\?o/gi, "educacao")
    .replace(/administra\?\?o/gi, "administracao")
    .replace(/oceanograf\?a/gi, "oceanografia")
    .replace(/ge\?graf/gi, "geograf")
    .replace(/geogr\?f/gi, "geograf")
    .replace(/f\?sic/gi, "fisic")
    .replace(/p\?blic/gi, "public")
    .replace(/n\?o/gi, "nao")
    .replace(/\?/g, "");
}

// ---------- helpers ----------
const stripAccents = (s: string) =>
  cleanQuestionMarks(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const looseKey = (s: string) => stripAccents(s).replace(/[^a-z0-9]/g, "");
const normEmail = (s: string) => (s || "").toLowerCase().trim();

function formatPhone(raw: string) {
  const d = (raw || "").replace(/\D/g, "");
  if (!d) return "";
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    const rest = d.slice(2);
    const ddd = rest.slice(0, 2);
    const num = rest.slice(2);
    const mid = num.length === 9 ? num.slice(0, 5) : num.slice(0, 4);
    const end = num.length === 9 ? num.slice(5) : num.slice(4);
    return `+55 (${ddd}) ${mid}-${end}`;
  }
  if (d.length === 11 && d[2] === "9") {
    return `+55 (${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `+55 (${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return `+${d}`;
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
  return "Outro";
}

// ---------- Padronização de Formação Acadêmica ----------
const FORMACAO_OPTIONS = [
  "Ainda não sou formado",
  "Arquitetura e Urbanismo",
  "Ciências Biológicas",
  "Engenharia Agrícola",
  "Engenharia Agronômica",
  "Engenharia Ambiental",
  "Engenharia Cartográfica e de Agrimensura",
  "Engenharia Civil",
  "Engenharia Elétrica",
  "Engenharia Florestal",
  "Engenharia Geológica",
  "Engenharia Hídrica",
  "Engenharia Mecânica",
  "Engenharia de Minas",
  "Engenharia de Pesca",
  "Engenharia de Produção",
  "Engenharia Química",
  "Geografia",
  "Geologia",
  "Matemática",
  "Meteorologia",
  "Oceanografia",
  "Sistemas de Informação (TI)",
  "Tecnólogo em Agrimensura",
  "Tecnólogo em Logística",
] as const;

function sanitizeText(raw: string): string {
  const t = cleanQuestionMarks(raw || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  return t
    .toLowerCase()
    .replace(/(^|[\s\-/(])([a-zà-ÿ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

function matchFormacao(raw: string): string {
  const original = sanitizeText(raw);
  if (!original) return "";
  const v = stripAccents(original);

  if (v.includes("cartograf") || (v.includes("agrimens") && v.includes("engenh"))) return "Engenharia Cartográfica e de Agrimensura";
  if ((/(tecnolog|tecnic)/.test(v) && v.includes("agrimens")) || v === "agrimensura" || v === "tecnico em agrimensura") return "Tecnólogo em Agrimensura";
  if (/(tecnolog|tecnic)/.test(v) && v.includes("logistic")) return "Tecnólogo em Logística";

  if (v.includes("engenh") && v.includes("agricol")) return "Engenharia Agrícola";
  if (v.includes("ambiental") || v.includes("sanitar")) return "Engenharia Ambiental";
  if (v.includes("florestal")) return "Engenharia Florestal";
  if (v.includes("agronom") || v.includes("agronomia")) return "Engenharia Agronômica";
  if (v.includes("civil") || v.includes("cvil")) return "Engenharia Civil";
  if (v.includes("quimic") && (v.includes("engenh") || v.includes("bacharel") || v.includes("licenciatura"))) return "Engenharia Química";
  if (v.includes("minas") && v.includes("engenh")) return "Engenharia de Minas";
  if (v.includes("eletric") && v.includes("engenh")) return "Engenharia Elétrica";
  if (v.includes("hidric") && v.includes("engenh")) return "Engenharia Hídrica";
  if (v.includes("mecanic") && v.includes("engenh")) return "Engenharia Mecânica";
  if (v.includes("producao") && v.includes("engenh")) return "Engenharia de Produção";
  if (v.includes("pesca") && v.includes("engenh")) return "Engenharia de Pesca";
  if (v.includes("geologic") && v.includes("engenh")) return "Engenharia Geológica";

  if (v.includes("biolog") || v.includes("biologia")) return "Ciências Biológicas";
  if (v.includes("geografia")) return "Geografia";
  if (v.includes("geologia")) return "Geologia";
  if (v.includes("meteorolog")) return "Meteorologia";
  if (v.includes("oceanograf")) return "Oceanografia";
  if (v.includes("matematic") || v.includes("ciencias matematicas")) return "Matemática";
  if (v.includes("sistemas de informa") || /\bti\b/.test(v) || v.includes("tecnologia da informa") || v.includes("computacao")) return "Sistemas de Informação (TI)";
  if (v.includes("arquitetura") || v.includes("urbanismo")) return "Arquitetura e Urbanismo";
  if (v.includes("ainda nao") || v.includes("nao sou formad") || v.includes("cursando") || v.includes("graduando") || v === "nao") return "Ainda não sou formado";

  return original;
}

type Curso = "Pós-GGSR" | "MBA" | "Pós-ALPA" | "Pós-GRAC";

type Aluno = {
  key: string;
  nome: string;
  email: string;
  telefone: string;
  cursos: Set<Curso>;
  status: string;
  formacao: string;
  dataNascimentoDate: Date | null;
  dataInicio?: string;
  dataFinal?: string;
};

const STATUS_RANK: Record<string, number> = {
  Concluída: 5,
  Formando: 4,
  Ativa: 3,
  "Pré-confirmada": 2,
  "Não concluída": 1,
  Indeferida: 0,
  Cancelada: 0,
  "": 0,
  Outro: 0,
};

const STATUS_ELEGIVEIS = ["Ativa", "Pré-confirmada", "Concluída", "Formando"];

const cursosLabel = (a: Aluno) => Array.from(a.cursos).join(", ");

function formatDateSimple(raw: string): string {
  if (!raw) return "—";
  const s = raw.trim();
  const m = s.match(/^(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (m) return m[1];
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[3].padStart(2, "0")}/${iso[2].padStart(2, "0")}/${iso[1]}`;
  return s;
}

// ---------- CSV ----------
function downloadCSV(filename: string, header: string[], rows: string[][]) {
  const csv = [header, ...rows]
    .map((r) => r.map((c) => `"${(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const formatBirthday = (d: Date | null) =>
  d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` : "";

// ---------- main ----------
export default function ComercialPage() {
  const { data, isLoading } = useSheetsData();

  const alunos = useMemo<Aluno[]>(() => {
    if (!data) return [];

    type Profile = {
      telefone?: string;
      email?: string;
      nome?: string;
      formacao?: string;
      dataNascimentoDate?: Date | null;
    };
    const profile = new Map<string, Profile>();
    const setProfile = (key: string, patch: Profile) => {
      if (!key) return;
      const cur = profile.get(key) ?? {};
      for (const [k, v] of Object.entries(patch)) {
        if (v && !(cur as any)[k]) (cur as any)[k] = v;
      }
      profile.set(key, cur);
    };

    const fichas = [...data.fichaMatricula, ...data.formados, ...oldFormData];
    for (const r of fichas) {
      const email = getCol(r, [
        "Qual o e-mail que você utilizou na sua matrícula?",
        "Qual o e-mail que você utilizou em sua matrícula?",
        "E-mail",
        "Email",
      ]);
      const nome = getCol(r, ["Qual o seu nome?", "Nome"]);
      const telefone = getCol(r, [
        "Qual o seu Whatsapp (com DDD)?",
        "Qual é o seu Whatsapp (com DDD)?",
        "Whatsapp",
        "WhatsApp",
        "Telefone",
        "Celular",
        "Contato",
      ]);
      const formacao = matchFormacao(
        getCol(r, [
          "Qual a sua formação acadêmica?",
          "Qual sua formação acadêmica?",
          "Formação acadêmica",
          "Formação Acadêmica",
          "Formação",
          "formacao",
        ]),
      );
      const nascRaw = getCol(r, [
        "Data de Nascimento",
        "Data de nascimento",
        "Nascimento",
        "Aniversário",
        "Aniversario",
        "Data de Nasc.",
      ]).trim();
      const nascDate = parseDateBR(nascRaw);
      const ek = email ? "e:" + normEmail(email) : "";
      const nk = nome ? "n:" + looseKey(nome) : "";
      const patch: Profile = { telefone, email, nome, formacao, dataNascimentoDate: nascDate };
      if (ek) setProfile(ek, patch);
      if (nk) setProfile(nk, patch);
    }

    const byKey = new Map<string, Aluno>();
    for (const r of allPosRows(data)) {
      const curso = (r as any)._curso as Curso;
      const nome = getCol(r, ["Aluno(a)", "Nome do Aluno", "Aluno", "Nome"]).trim();
      const email = getCol(r, ["E-mail", "Email"]).trim();
      const tel = getCol(r, ["Whatsapp", "WhatsApp", "Telefone", "Celular", "Contato"]).trim();
      const status = matchStatus(getCol(r, ["Status de Matrícula"]));
      const formacaoRow = matchFormacao(getCol(r, ["Formação", "Formação Acadêmica"]));
      const dataInicioRaw = getCol(r, ["Data de Início", "Data de Inicio", "Início", "Inicio"]).trim();
      const dataFinalRaw = getCol(r, ["Data Final", "Data Término", "Data Termino", "Término", "Termino", "Fim"]).trim();
      const dataInicio = formatDateSimple(dataInicioRaw);
      const dataFinal = formatDateSimple(dataFinalRaw);
      if (!nome && !email) continue;

      const ek = email ? "e:" + normEmail(email) : "";
      const nk = nome ? "n:" + looseKey(nome) : "";
      const key = ek || nk;
      const p = (ek && profile.get(ek)) || (nk && profile.get(nk)) || {};

      const existing = byKey.get(key);
      if (existing) {
        existing.cursos.add(curso);
        if ((STATUS_RANK[status] ?? 0) > (STATUS_RANK[existing.status] ?? 0))
          existing.status = status;
        if (!existing.telefone) existing.telefone = tel || p.telefone || "";
        if (!existing.formacao) existing.formacao = formacaoRow || p.formacao || "";
        if (!existing.dataNascimentoDate) existing.dataNascimentoDate = p.dataNascimentoDate || null;
        if (!existing.dataInicio && dataInicio !== "—") existing.dataInicio = dataInicio;
        if (!existing.dataFinal && dataFinal !== "—") existing.dataFinal = dataFinal;
      } else {
        byKey.set(key, {
          key,
          nome: nome || p.nome || "(sem nome)",
          email: email || p.email || "",
          telefone: tel || p.telefone || "",
          cursos: new Set<Curso>([curso]),
          status,
          formacao: formacaoRow || p.formacao || "",
          dataNascimentoDate: p.dataNascimentoDate || null,
          dataInicio: dataInicio !== "—" ? dataInicio : "",
          dataFinal: dataFinal !== "—" ? dataFinal : "",
        });
      }
    }
    return Array.from(byKey.values());
  }, [data]);

  // Base elegível (regra de status rígida aplicada em toda a aba comercial)
  const baseElegivel = useMemo(
    () => alunos.filter((a) => STATUS_ELEGIVEIS.includes(a.status)),
    [alunos],
  );

  // ---------- Upgrade ----------
  const upgradeAlunos = useMemo(
    () => baseElegivel.filter((a) => a.status === "Concluída" || a.status === "Formando"),
    [baseElegivel],
  );
  const totalUpgrade = upgradeAlunos.length;

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeCurso, setUpgradeCurso] = useState<string>("all");

  const cursosUpgrade = useMemo(() => {
    const s = new Set<string>();
    for (const a of upgradeAlunos) for (const c of a.cursos) s.add(c);
    return Array.from(s).sort();
  }, [upgradeAlunos]);

  const upgradeFiltrados = useMemo(
    () =>
      upgradeAlunos.filter(
        (a) => upgradeCurso === "all" || a.cursos.has(upgradeCurso as Curso),
      ),
    [upgradeAlunos, upgradeCurso],
  );

  const mesAtual = new Date().getMonth() + 1;
  const totalAniversariantesMes = useMemo(
    () =>
      baseElegivel.filter(
        (a) => a.dataNascimentoDate && a.dataNascimentoDate.getMonth() + 1 === mesAtual,
      ).length,
    [baseElegivel, mesAtual],
  );

  // ---------- Campanhas Sazonais ----------
  const MESES = [
    { value: "1", label: "Janeiro" },
    { value: "2", label: "Fevereiro" },
    { value: "3", label: "Março" },
    { value: "4", label: "Abril" },
    { value: "5", label: "Maio" },
    { value: "6", label: "Junho" },
    { value: "7", label: "Julho" },
    { value: "8", label: "Agosto" },
    { value: "9", label: "Setembro" },
    { value: "10", label: "Outubro" },
    { value: "11", label: "Novembro" },
    { value: "12", label: "Dezembro" },
  ];

  const [campanhaMes, setCampanhaMes] = useState<string>(String(mesAtual));
  const [campanhaProfissoes, setCampanhaProfissoes] = useState<string[]>([]);
  const [menuProfissaoOpen, setMenuProfissaoOpen] = useState(false);
  const [buscaProfissao, setBuscaProfissao] = useState("");
  const [campanhaTab, setCampanhaTab] = useState<"profissao" | "aniversario">("profissao");

  const profissoesUnicas = useMemo(() => {
    const presentes = new Set<string>();
    for (const a of baseElegivel) if (a.formacao) presentes.add(a.formacao);
    return FORMACAO_OPTIONS
      .filter((o) => presentes.has(o))
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [baseElegivel]);

  const contagemPorProfissao = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of baseElegivel) {
      if (a.formacao) {
        counts[a.formacao] = (counts[a.formacao] || 0) + 1;
      }
    }
    return counts;
  }, [baseElegivel]);

  const isEngenharia = (nome: string) =>
    stripAccents(nome).includes("engenhar");

  const engenhariasDisponiveis = useMemo(
    () => profissoesUnicas.filter(isEngenharia),
    [profissoesUnicas]
  );

  const isTodasEngenharias = useMemo(() => {
    if (campanhaProfissoes.length === 0 || engenhariasDisponiveis.length === 0) return false;
    return (
      campanhaProfissoes.length === engenhariasDisponiveis.length &&
      engenhariasDisponiveis.every((e) => campanhaProfissoes.includes(e))
    );
  }, [campanhaProfissoes, engenhariasDisponiveis]);

  const profissoesFiltradasNoMenu = useMemo(() => {
    if (!buscaProfissao.trim()) return profissoesUnicas;
    const q = stripAccents(buscaProfissao);
    return profissoesUnicas.filter((p) => stripAccents(p).includes(q));
  }, [profissoesUnicas, buscaProfissao]);

  const selecionarTodasEngenharias = () => {
    setCampanhaProfissoes(engenhariasDisponiveis);
  };

  const selecionarTodasProfissoes = () => {
    setCampanhaProfissoes([...profissoesUnicas]);
  };

  const limparSelecaoProfissoes = () => {
    setCampanhaProfissoes([]);
  };

  const toggleProfissao = (p: string) => {
    setCampanhaProfissoes((prev) => {
      if (prev.length === 0) {
        return [p];
      }
      if (prev.includes(p)) {
        return prev.filter((item) => item !== p);
      }
      return [...prev, p];
    });
  };

  const removerProfissao = (p: string) => {
    setCampanhaProfissoes((prev) => prev.filter((item) => item !== p));
  };

  const campanhaProfissaoAlunos = useMemo(() => {
    if (campanhaProfissoes.length === 0) return baseElegivel;
    return baseElegivel.filter(
      (a) => a.formacao && campanhaProfissoes.includes(a.formacao),
    );
  }, [baseElegivel, campanhaProfissoes]);

  const campanhaAniversariantes = useMemo(() => {
    if (campanhaMes === "all") return [];
    return baseElegivel.filter(
      (a) =>
        a.dataNascimentoDate &&
        String(a.dataNascimentoDate.getMonth() + 1) === campanhaMes,
    );
  }, [baseElegivel, campanhaMes]);

  const getProfissaoExportFilename = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    if (campanhaProfissoes.length === 0) {
      return `campanha-todas-profissoes-${dateStr}.csv`;
    }
    if (campanhaProfissoes.length === 1) {
      const slug = stripAccents(campanhaProfissoes[0]).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return `campanha-${slug}-${dateStr}.csv`;
    }
    if (isTodasEngenharias || campanhaProfissoes.every(isEngenharia)) {
      return `campanha-engenharias-${campanhaProfissoes.length}-cursos-${dateStr}.csv`;
    }
    return `campanha-profissoes-${campanhaProfissoes.length}-selecionadas-${dateStr}.csv`;
  };

  const exportProfissaoCSV = (file: string, list: Aluno[]) =>
    downloadCSV(
      file,
      ["Nome", "Email", "Telefone", "Formação Acadêmica", "Pós-Graduação", "Status da Matrícula", "Data de Início", "Data Final"],
      list.map((a) => [
        a.nome,
        a.email,
        formatPhone(a.telefone),
        a.formacao || "—",
        cursosLabel(a) || "—",
        a.status,
        a.dataInicio || "—",
        a.dataFinal || "—",
      ]),
    );

  const exportAniversarioCSV = (file: string, list: Aluno[]) =>
    downloadCSV(
      file,
      ["Nome", "Email", "Telefone", "Formação Acadêmica", "Data de Aniversário", "Curso", "Status da Matrícula"],
      list.map((a) => [
        a.nome,
        a.email,
        formatPhone(a.telefone),
        a.formacao || "—",
        formatBirthday(a.dataNascimentoDate),
        cursosLabel(a) || "—",
        a.status,
      ]),
    );

  const exportUpgradeCSV = (file: string, list: Aluno[]) =>
    downloadCSV(
      file,
      ["Nome", "E-mail", "Telefone", "Pós-Graduação", "Status", "Data de Início", "Data Final"],
      list.map((a) => [
        a.nome,
        a.email,
        formatPhone(a.telefone),
        cursosLabel(a) || "—",
        a.status,
        a.dataInicio || "—",
        a.dataFinal || "—",
      ]),
    );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight flex items-center gap-3">
          <Target className="h-8 w-8 text-primary" />
          Inteligência <span className="text-gradient-brand">Comercial</span>
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Central de campanhas sazonais: extraia listas de alunos por profissão ou por mês de aniversário,
          prontas para o time comercial.
        </p>
      </div>

      {/* KPIs essenciais */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
        <button
          type="button"
          onClick={() => setUpgradeOpen((v) => !v)}
          className="text-left rounded-lg ring-offset-background transition hover:ring-2 hover:ring-warning/40 focus:outline-none focus:ring-2 focus:ring-warning"
          aria-expanded={upgradeOpen}
        >
          <StatCard
            color="warning"
            icon={Flame}
            label="Elegíveis para Upgrade"
            value={totalUpgrade}
            hint={
              upgradeOpen
                ? "Clique para fechar a lista"
                : "Clique para ver os alunos prontos para uma 2ª pós ou MBA"
            }
            loading={isLoading}
          />
        </button>
        <StatCard
          color="primary"
          icon={Calendar}
          label={`Aniversariantes de ${MESES[mesAtual - 1].label}`}
          value={totalAniversariantesMes}
          hint="Alunos elegíveis com aniversário no mês atual"
          loading={isLoading}
        />
      </section>

      {/* Lista de Alunos Prontos para Upgrade */}
      {upgradeOpen && (
        <section className="rounded-2xl border border-warning/30 bg-card/70 backdrop-blur-md p-5">
          <header className="mb-4 flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-warning" /> Lista de Alunos Prontos para Upgrade
              </h2>
              <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
                Alunos com status <span className="font-medium text-foreground">Concluída</span> ou{" "}
                <span className="font-medium text-foreground">Formando</span>. Filtre pelo curso de origem
                para identificar a próxima especialização ideal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUpgradeOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              Fechar <ChevronUp className="h-3 w-3" />
            </button>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4">
            <div className="md:col-span-5">
              <label className="text-xs text-muted-foreground mb-1 block">Curso de Origem</label>
              <Select value={upgradeCurso} onValueChange={setUpgradeCurso}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o curso" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os cursos</SelectItem>
                  {cursosUpgrade.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-7 flex items-end justify-end gap-2">
              <span className="text-xs text-muted-foreground tabular-nums mr-auto md:mr-2">
                {upgradeFiltrados.length} alunos prontos
              </span>
              <Button
                onClick={() =>
                  exportUpgradeCSV(
                    `upgrade-${new Date().toISOString().slice(0, 10)}.csv`,
                    upgradeFiltrados,
                  )
                }
                variant="outline"
                size="sm"
                className="gap-2"
                disabled={upgradeFiltrados.length === 0}
              >
                <Download className="h-4 w-4" /> Exportar CSV
              </Button>
            </div>
          </div>

          <UpgradeTable list={upgradeFiltrados} />
        </section>
      )}

      {/* Central de Campanhas Sazonais */}
      <section className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <header className="mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" /> Central de Campanhas Sazonais
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Duas ferramentas independentes para extração de listas: campanhas por profissão e
            campanhas de aniversariantes do mês.
          </p>
        </header>

        <Tabs
          value={campanhaTab}
          onValueChange={(v) => setCampanhaTab(v as "profissao" | "aniversario")}
        >
          <TabsList className="grid w-full grid-cols-2 max-w-md">
            <TabsTrigger value="profissao">Por Profissão</TabsTrigger>
            <TabsTrigger value="aniversario">Aniversariantes</TabsTrigger>
          </TabsList>

          {/* Ferramenta 1 */}
          <TabsContent value="profissao" className="space-y-4 mt-4">
            <div>
              <h3 className="text-base font-semibold">Campanha por Categoria Profissional</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Filtragem e extração de alunos por profissão para campanhas em datas comemorativas (permite selecionar múltiplas profissões, como todas as engenharias).
              </p>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-6 space-y-1">
                  <label className="text-xs text-muted-foreground block font-medium">
                    Formações Acadêmicas (seleção múltipla)
                  </label>
                  <Popover open={menuProfissaoOpen} onOpenChange={setMenuProfissaoOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between h-9 text-xs font-normal bg-background"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Briefcase className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">
                            {campanhaProfissoes.length === 0
                              ? `Todas as profissões (${profissoesUnicas.length})`
                              : campanhaProfissoes.length === 1
                              ? campanhaProfissoes[0]
                              : isTodasEngenharias
                              ? `Todas as Engenharias (${campanhaProfissoes.length})`
                              : `${campanhaProfissoes.length} profissões selecionadas`}
                          </span>
                        </div>
                        <ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-[340px] p-2 bg-popover border border-border shadow-xl z-50 text-xs"
                      align="start"
                    >
                      {/* Presets */}
                      <div className="pb-2 border-b border-border/60 mb-2 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                          Atalhos Rápidos
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={selecionarTodasEngenharias}
                            className={`h-7 text-[11px] px-2.5 font-medium border ${
                              isTodasEngenharias
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-primary/15 text-primary hover:bg-primary/25 border-primary/30"
                            }`}
                          >
                            ⚡ Todas as Engenharias ({engenhariasDisponiveis.length})
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={selecionarTodasProfissoes}
                            className="h-7 text-[11px] px-2"
                          >
                            Selecionar todas
                          </Button>
                          {campanhaProfissoes.length > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={limparSelecaoProfissoes}
                              className="h-7 text-[11px] px-2 text-muted-foreground hover:text-foreground"
                            >
                              Limpar
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Busca interna */}
                      <div className="mb-2 px-1">
                        <Input
                          value={buscaProfissao}
                          onChange={(e) => setBuscaProfissao(e.target.value)}
                          placeholder="Buscar profissão..."
                          className="h-7 text-xs"
                        />
                      </div>

                      {/* Lista de profissões */}
                      <div className="max-h-[250px] overflow-y-auto space-y-0.5 pr-1">
                        {profissoesFiltradasNoMenu.map((p) => {
                          const isSelected = campanhaProfissoes.includes(p);
                          const isEng = isEngenharia(p);
                          const qtdAlunos = contagemPorProfissao[p] || 0;
                          return (
                            <div
                              key={p}
                              onClick={() => toggleProfissao(p)}
                              className={`flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-primary/15 font-medium text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleProfissao(p)}
                                  className="pointer-events-none"
                                />
                                <span className="truncate">{p}</span>
                                {isEng && (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-primary/20 text-primary uppercase font-bold shrink-0">
                                    Eng
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] tabular-nums text-muted-foreground shrink-0 pl-2">
                                {qtdAlunos}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="md:col-span-6 flex items-end justify-end gap-2">
                  <span className="text-xs text-muted-foreground tabular-nums mr-auto md:mr-2">
                    {campanhaProfissaoAlunos.length} alunos elegíveis
                  </span>
                  <Button
                    onClick={() =>
                      exportProfissaoCSV(
                        getProfissaoExportFilename(),
                        campanhaProfissaoAlunos,
                      )
                    }
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    disabled={campanhaProfissaoAlunos.length === 0}
                  >
                    <Download className="h-4 w-4" /> Exportar CSV ({campanhaProfissaoAlunos.length})
                  </Button>
                </div>
              </div>

              {/* Tags das profissões selecionadas */}
              {campanhaProfissoes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-muted-foreground mr-1">Filtro ativo:</span>
                  {campanhaProfissoes.map((p) => (
                    <Badge
                      key={p}
                      variant="secondary"
                      className="text-[11px] font-normal gap-1 pl-2 pr-1 py-0.5 border border-border"
                    >
                      <span>{p}</span>
                      <button
                        type="button"
                        onClick={() => removerProfissao(p)}
                        className="hover:bg-muted rounded-full p-0.5 text-muted-foreground hover:text-foreground transition-colors"
                        title="Remover"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={limparSelecaoProfissoes}
                    className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    Limpar tudo
                  </Button>
                </div>
              )}
            </div>

            <CampanhaTable list={campanhaProfissaoAlunos} />
          </TabsContent>

          {/* Ferramenta 2 */}
          <TabsContent value="aniversario" className="space-y-4 mt-4">
            <div>
              <h3 className="text-base font-semibold">Campanha de Aniversariantes do Mês</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Filtragem e extração de alunos aniversariantes para ofertas exclusivas no mês.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="text-xs text-muted-foreground mb-1 block">
                  Mês de Aniversário
                </label>
                <Select value={campanhaMes} onValueChange={setCampanhaMes}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o mês" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Selecione um mês</SelectItem>
                    {MESES.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-7 flex items-end justify-end gap-2">
                <span className="text-xs text-muted-foreground tabular-nums mr-auto md:mr-2">
                  {campanhaMes === "all"
                    ? "Selecione um mês para ver os aniversariantes"
                    : `${campanhaAniversariantes.length} aniversariantes elegíveis`}
                </span>
                <Button
                  onClick={() => {
                    const mesLabel =
                      MESES.find((m) => m.value === campanhaMes)?.label.toLowerCase() ?? "mes";
                    exportAniversarioCSV(
                      `aniversariantes-${mesLabel}-${new Date().toISOString().slice(0, 10)}.csv`,
                      campanhaAniversariantes,
                    );
                  }}
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  disabled={campanhaAniversariantes.length === 0}
                >
                  <Download className="h-4 w-4" /> Exportar CSV
                </Button>
              </div>
            </div>

            {campanhaMes === "all" ? (
              <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                Selecione um mês acima para listar os aniversariantes elegíveis.
              </div>
            ) : (
              <CampanhaTable list={campanhaAniversariantes} />
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-4 text-xs text-muted-foreground bg-muted/40 rounded-md px-3 py-2">
          <span className="font-medium text-foreground">Regra de elegibilidade:</span> apenas
          alunos com status{" "}
          <span className="text-primary font-medium">Ativa</span>,{" "}
          <span className="text-primary font-medium">Pré-confirmada</span>,{" "}
          <span className="text-primary font-medium">Concluída</span> ou{" "}
          <span className="text-primary font-medium">Formando</span>. Status{" "}
          <span className="text-destructive font-medium">Cancelada</span> e{" "}
          <span className="text-destructive font-medium">Indeferida</span> são excluídos.
        </div>
      </section>
    </div>
  );
}

function statusBadgeClass(status: string) {
  return status === "Concluída"
    ? "border-info/40 text-info bg-info/10"
    : status === "Formando"
    ? "border-warning/40 text-warning bg-warning/10"
    : status === "Ativa"
    ? "border-primary/40 text-primary bg-primary/10"
    : "border-border text-muted-foreground";
}

function CampanhaTable({ list }: { list: Aluno[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead className="bg-muted/40">
          <tr className="text-muted-foreground uppercase tracking-wider text-[11px]">
            <th className="text-left font-medium py-2 px-3">Nome</th>
            <th className="text-left font-medium py-2 px-3">E-mail</th>
            <th className="text-left font-medium py-2 px-3">Telefone / WhatsApp</th>
            <th className="text-left font-medium py-2 px-3">Formação Acadêmica</th>
            <th className="text-left font-medium py-2 px-3">Pós-Graduação</th>
            <th className="text-left font-medium py-2 px-3">Status</th>
            <th className="text-left font-medium py-2 px-3">Início</th>
            <th className="text-left font-medium py-2 px-3">Data Final</th>
          </tr>
        </thead>
        <tbody>
          {list.length > 0 ? (
            list.map((a) => {
              const rawDigits = (a.telefone || "").replace(/\D/g, "");
              const waNumber = rawDigits.length <= 11 ? `55${rawDigits}` : rawDigits;
              const waLink = rawDigits ? `https://wa.me/${waNumber}` : "";
              return (
                <tr key={a.key} className="border-t border-border/40 hover:bg-muted/30">
                  <td className="py-2 px-3 font-medium truncate max-w-[200px]">{a.nome}</td>
                  <td className="py-2 px-3 truncate max-w-[220px] text-muted-foreground">
                    {a.email || "—"}
                  </td>
                  <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                    {rawDigits ? (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-primary hover:underline"
                        title="Abrir no WhatsApp"
                      >
                        <Phone className="h-3 w-3 text-primary shrink-0" />
                        {formatPhone(a.telefone)}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-muted-foreground">{a.formacao || "—"}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-secondary text-secondary-foreground">
                      {cursosLabel(a) || "—"}
                    </span>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <Badge variant="outline" className={statusBadgeClass(a.status)}>
                      {a.status || "—"}
                    </Badge>
                  </td>
                  <td className="py-2 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                    {a.dataInicio || "—"}
                  </td>
                  <td className="py-2 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                    {a.dataFinal || "—"}
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={8} className="py-6 text-center text-muted-foreground">
                Nenhum aluno encontrado com os filtros selecionados.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function UpgradeTable({ list }: { list: Aluno[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead className="bg-muted/40">
          <tr className="text-muted-foreground">
            <th className="text-left font-medium py-2 px-3">Nome</th>
            <th className="text-left font-medium py-2 px-3">E-mail</th>
            <th className="text-left font-medium py-2 px-3">Telefone</th>
            <th className="text-left font-medium py-2 px-3">Pós-Graduação</th>
            <th className="text-left font-medium py-2 px-3">Status</th>
            <th className="text-left font-medium py-2 px-3">Início</th>
            <th className="text-left font-medium py-2 px-3">Data Final</th>
          </tr>
        </thead>
        <tbody>
          {list.length > 0 ? (
            list.map((a) => (
              <tr key={a.key} className="border-t border-border/40 hover:bg-muted/30">
                <td className="py-2 px-3 font-medium truncate max-w-[220px]">{a.nome}</td>
                <td className="py-2 px-3 truncate max-w-[240px] text-muted-foreground">
                  {a.email || "—"}
                </td>
                <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                  {formatPhone(a.telefone) || "—"}
                </td>
                <td className="py-2 px-3 text-muted-foreground">{cursosLabel(a) || "—"}</td>
                <td className="py-2 px-3">
                  <Badge variant="outline" className={statusBadgeClass(a.status)}>
                    {a.status || "—"}
                  </Badge>
                </td>
                <td className="py-2 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                  {a.dataInicio || "—"}
                </td>
                <td className="py-2 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                  {a.dataFinal || "—"}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={7} className="py-6 text-center text-muted-foreground">
                Nenhum aluno encontrado para o curso selecionado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
