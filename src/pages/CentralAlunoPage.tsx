import { useMemo, useState } from "react";
import { Search, User, Mail, Phone, GraduationCap, Briefcase, Wallet, Building2, BookOpen, Clock, Calendar, FileText, MessageSquareQuote } from "lucide-react";
import { useSheetsData } from "@/lib/sheets";
import { buildPerfisCentral, looseKey, onlyDigits, stripAccents, type Perfil } from "@/lib/centralAluno";
import oldFormDataRaw from "@/data/oldForm.json";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cursoColor } from "@/lib/chartColors";
import { collectDepoimentos, type Depoimento } from "@/lib/depoimentos";
import { DepoimentoCard } from "@/components/Depoimentos";

const oldFormData = oldFormDataRaw as Record<string, string>[];

const STATUS_COLOR: Record<string, string> = {
  "Ativa": "bg-info/15 text-info border-info/30",
  "Pré-confirmada": "bg-warning/15 text-warning border-warning/30",
  "Concluída": "bg-primary/15 text-primary border-primary/30",
  "Formando": "bg-primary/15 text-primary border-primary/30",
  "Cancelada": "bg-destructive/15 text-destructive border-destructive/30",
  "Indeferida": "bg-destructive/15 text-destructive border-destructive/30",
  "Não concluída": "bg-muted text-muted-foreground border-border",
};

const FALLBACK = "Não informado (Histórico de Extensão)";
const NI = "Não informado";

export default function CentralAlunoPage() {
  const { data, isLoading } = useSheetsData();
  const [query, setQuery] = useState("");

  const depoimentos = useMemo(() => collectDepoimentos(data), [data]);

  const perfis = useMemo<Perfil[]>(() => buildPerfisCentral(data, oldFormData), [data]);

  const resultados = useMemo(() => {
    const q = stripAccents(query);
    const qDigits = onlyDigits(query);
    if (!q && !qDigits) return [];
    return perfis
      .filter((p) => {
        if (qDigits && qDigits.length >= 4 && onlyDigits(p.telefone).includes(qDigits)) return true;
        if (!q) return false;
        return (
          stripAccents(p.nome).includes(q) ||
          stripAccents(p.email).includes(q) ||
          stripAccents(p.empresa).includes(q)
        );
      })
      .slice(0, 50);
  }, [perfis, query]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = useMemo(
    () => perfis.find((p) => p.key === selectedKey) || null,
    [perfis, selectedKey],
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
          Central do <span className="text-gradient-brand">Aluno</span>
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm">
          Consulte o histórico completo, perfil profissional e o progresso acadêmico de qualquer aluno da base de forma individual.
        </p>
      </div>

      {/* Search */}
      <section className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedKey(null);
            }}
            placeholder={isLoading ? "Carregando base de alunos…" : "Busque por Nome, E-mail, Telefone ou Empresa/Órgão…"}
            className="pl-9 h-11"
            disabled={isLoading}
          />
        </div>

        {query && (
          <div className="mt-3 text-xs text-muted-foreground">
            {resultados.length === 0
              ? "Nenhum aluno encontrado."
              : `${resultados.length} resultado${resultados.length > 1 ? "s" : ""} — clique para abrir o perfil.`}
          </div>
        )}

        {resultados.length > 0 && !selected && (
          <ul className="mt-3 divide-y divide-border rounded-lg border border-border overflow-hidden">
            {resultados.map((p) => (
              <li key={p.key}>
                <button
                  onClick={() => setSelectedKey(p.key)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{p.nome}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {p.email || "sem e-mail"}
                      {p.telefone && ` · ${p.telefone}`}
                      {p.empresa && ` · ${p.empresa}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.cursos.slice(0, 3).map((c, i) => (
                      <Badge
                        key={i}
                        variant="outline"
                        className="text-[10px]"
                        style={{
                          color: c.tipo === "Pós-Graduação" ? cursoColor(c.nome) : undefined,
                          borderColor: c.tipo === "Pós-Graduação" ? cursoColor(c.nome) + "55" : undefined,
                        }}
                      >
                        {c.tipo === "Pós-Graduação" ? c.nome : "Extensão"}
                      </Badge>
                    ))}
                    {p.cursos.length > 3 && (
                      <span className="text-[10px] text-muted-foreground">+{p.cursos.length - 3}</span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <PerfilDetalhe
          perfil={selected}
          depoimentos={depoimentos.filter(
            (d) =>
              (d.email && d.email === selected.email) ||
              looseKey(d.nome) === looseKey(selected.nome),
          )}
          onClose={() => setSelectedKey(null)}
        />
      )}

      {!query && !isLoading && (
        <div className="rounded-2xl border border-dashed border-border bg-card/40 p-10 text-center">
          <User className="h-10 w-10 mx-auto text-muted-foreground/60 mb-3" />
          <p className="text-sm text-muted-foreground">
            Use a busca acima para localizar um aluno e visualizar sua jornada completa.
          </p>
          <p className="notranslate text-xs text-muted-foreground/70 mt-1" translate="no">
            Base unificada: {String(perfis.length).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} alunos consolidados por e-mail.
          </p>
        </div>
      )}
    </div>
  );
}

function PerfilDetalhe({
  perfil,
  depoimentos,
  onClose,
}: {
  perfil: Perfil;
  depoimentos: Depoimento[];
  onClose: () => void;
}) {
  const extensao = perfil.ehSomenteExtensao;
  const show = (v: string) => v?.trim() ? v : extensao ? FALLBACK : NI;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{perfil.nome}</h2>
          <p className="text-xs text-muted-foreground">
            {perfil.email || "sem e-mail cadastrado"}
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          ← voltar para busca
        </button>
      </div>

      {/* Painel Cadastral */}
      <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
          <User className="h-4 w-4 text-primary" /> Quem é o Aluno?
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field icon={User} label="Nome" value={perfil.nome} />
          <Field icon={Mail} label="E-mail" value={perfil.email || NI} />
          <Field icon={Phone} label="Telefone" value={perfil.telefone || NI} />
          <Field icon={GraduationCap} label="Formação" value={show(perfil.formacao)} />
          <Field icon={Briefcase} label="Atuação" value={show(perfil.atuacao)} />
          <Field icon={Wallet} label="Renda" value={show(perfil.renda)} />
          <Field
            icon={Building2}
            label="Empresa / Órgão / Instituição"
            value={show(perfil.empresa)}
            className="md:col-span-2 lg:col-span-3"
          />
        </div>
        {extensao && (
          <p className="mt-4 text-[11px] text-muted-foreground">
            ⓘ Aluno presente apenas em cursos de extensão. Dados cadastrais podem estar parciais por se tratar de ficha recente.
          </p>
        )}
      </div>

      {/* Apresentação do Aluno */}
      <ApresentacaoCard texto={perfil.observacao} />

      {depoimentos.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MessageSquareQuote className="h-4 w-4 text-primary" /> Relatos do Aluno (10K / Diamante)
            <span className="ml-auto text-xs font-normal text-muted-foreground">
              {depoimentos.length} relato{depoimentos.length === 1 ? "" : "s"}
            </span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {depoimentos.map((d, i) => (
              <DepoimentoCard key={i} d={d} />
            ))}
          </div>
        </div>
      )}



      {/* Jornada Acadêmica */}
      <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
          <BookOpen className="h-4 w-4 text-primary" /> Jornada Acadêmica
          <span className="ml-auto text-xs text-muted-foreground">
            {perfil.cursos.length} produto{perfil.cursos.length !== 1 ? "s" : ""} da casa
          </span>
        </h3>
        {perfil.cursos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum curso encontrado para este aluno.</p>
        ) : (
          <ul className="space-y-3">
            {perfil.cursos.map((c, i) => (
              <li
                key={i}
                className="flex items-start justify-between gap-4 rounded-lg border border-border bg-background/40 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className="text-[10px]"
                      style={
                        c.tipo === "Pós-Graduação"
                          ? { color: cursoColor(c.nome), borderColor: cursoColor(c.nome) + "55" }
                          : { color: "hsl(var(--info))", borderColor: "hsl(var(--info) / 0.4)" }
                      }
                    >
                      {c.tipo}
                    </Badge>
                    <span className="font-medium text-sm">{c.nome}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {c.dataInicio && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> Início: {c.dataInicio}
                      </span>
                    )}
                    {c.ultimoAcessoDias !== null && c.ultimoAcessoDias !== undefined && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> Último acesso: {c.ultimoAcessoDias}d
                      </span>
                    )}
                    {c.ultimoAcessoDias !== null && c.ultimoAcessoDias <= 15 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-success/15 text-success border border-success/30 px-1.5 py-0.5 font-medium">
                        Engajado
                      </span>
                    )}
                  </div>
                </div>
                {c.status && (
                  <span
                    className={`shrink-0 px-2 py-1 rounded-md border text-[11px] font-medium ${
                      STATUS_COLOR[c.status] ?? "bg-muted text-muted-foreground border-border"
                    }`}
                  >
                    {c.status}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Engajamento */}
      <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-md p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
          <Clock className="h-4 w-4 text-primary" /> Métricas de Engajamento
        </h3>
        <Field
          icon={Clock}
          label="Último acesso (consolidado)"
          value={
            perfil.ultimoAcessoDias === null
              ? extensao
                ? FALLBACK
                : NI
              : `${perfil.ultimoAcessoDias} dias atrás`
          }
        />
      </div>
    </section>
  );
}

function Field({
  icon: Icon,
  label,
  value,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  className?: string;
}) {
  const isPlaceholder = value === FALLBACK || value === NI || value.startsWith("Rastreamento");
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
          {label}
        </p>
        <p
          className={`text-sm break-words ${isPlaceholder ? "text-muted-foreground italic" : "font-medium"}`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function ApresentacaoCard({ texto }: { texto: string }) {
  const [expanded, setExpanded] = useState(false);
  const clean = (texto || "").trim();
  const isLong = clean.length > 240 || clean.split(/\n/).length > 4;

  return (
    <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-card to-muted/20 p-5 shadow-sm">
      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
        <FileText className="h-4 w-4 text-primary" /> Apresentação do Aluno
        <span className="text-[10px] font-normal text-muted-foreground ml-1">
          (Perfil profissional relatado)
        </span>
      </h3>
      {clean ? (
        <>
          <p
            className={`text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap break-words ${
              !expanded && isLong ? "line-clamp-4" : ""
            }`}
          >
            {clean}
          </p>
          {isLong && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="mt-2 text-xs font-medium text-primary hover:underline underline-offset-4"
            >
              {expanded ? "Ver menos" : "Ver mais"}
            </button>
          )}
        </>
      ) : (
        <p className="text-sm italic text-muted-foreground">
          Nenhum dado de apresentação cadastrado para este aluno.
        </p>
      )}
    </div>
  );
}
