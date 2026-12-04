import { describe, it, expect } from "vitest";
import { buildAltaRendaAlunos, isCheckedValue } from "@/lib/altaRenda";
import type { SheetsData } from "@/lib/sheets";

function makeBaseSheets(overrides: Partial<SheetsData> = {}): SheetsData {
  return {
    pos: { ggsr: [], mba: [], alpa: [], grac: [], iama: [] },
    fichaMatricula: [],
    liveFichaMatricula: [],
    formados: [],
    alunos10k: [],
    alunosDiamante: [],
    fichaAlunos10k: [],
    fetchedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("altaRenda", () => {
  it("reconhece valores marcados na caixinha do Google Sheets e emojis", () => {
    expect(isCheckedValue("TRUE")).toBe(true);
    expect(isCheckedValue("true")).toBe(true);
    expect(isCheckedValue("✅")).toBe(true);
    expect(isCheckedValue("Sim")).toBe(true);
    expect(isCheckedValue("FALSE")).toBe(false);
    expect(isCheckedValue("Não")).toBe(false);
    expect(isCheckedValue("")).toBe(false);
  });

  it("filtra alunos de Pós/MBA cancelados/indeferidos, mantém quem tem outra matrícula válida e mantém extensão", () => {
    const data = makeBaseSheets({
      pos: {
        ggsr: [
          {
            "Aluno(a)": "João Só Cancelado",
            "E-mail": "joao.cancelado@example.com",
            "Status de Matrícula": "Cancelada",
            "Contato para ação 10K/mês": "FALSE",
          },
          {
            "Aluno(a)": "Maria Cancelou e Voltou",
            "E-mail": "maria.voltou@example.com",
            "Status de Matrícula": "Cancelada",
            "Contato para ação 10K/mês": "FALSE",
          },
          {
            "Aluno(a)": "Pedro Indeferido",
            "E-mail": "pedro.indef@example.com",
            "Status de Matrícula": "Indeferida",
            "Contato para ação 10K/mês": "FALSE",
          },
        ],
        mba: [
          {
            "Aluno(a)": "Maria Cancelou e Voltou",
            "E-mail": "maria.voltou@example.com",
            "Status de Matrícula": "Ativa",
            "Contato para ação 10K/mês": "TRUE",
          },
        ],
        alpa: [],
        grac: [],
        iama: [],
      },
      fichaMatricula: [
        {
          "Qual o seu nome?": "João Só Cancelado",
          "Qual o e-mail que você utilizou na sua matrícula?": "joao.cancelado@example.com",
          "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?":
            "Acima de R$ 10.000",
          "Você se matriculou em qual das nossas formações?": "Pós-GGSR",
        },
        {
          "Qual o seu nome?": "Maria Cancelou e Voltou",
          "Qual o e-mail que você utilizou na sua matrícula?": "maria.voltou@example.com",
          "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?":
            "Acima de R$ 10.000",
          "Você se matriculou em qual das nossas formações?": "MBA",
        },
        {
          "Qual o seu nome?": "Pedro Indeferido",
          "Qual o e-mail que você utilizou na sua matrícula?": "pedro.indef@example.com",
          "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?":
            "Acima de R$ 10.000",
          "Você se matriculou em qual das nossas formações?": "Pós-GGSR",
        },
        {
          "Qual o seu nome?": "Lucas Extensão PAP",
          "Qual o e-mail que você utilizou na sua matrícula?": "lucas.pap@example.com",
          "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?":
            "Acima de R$ 10.000",
          "Você se matriculou em qual das nossas formações?": "Programa Ambiental Pro (PAP)",
        },
      ],
    });

    const result = buildAltaRendaAlunos(data);
    const nomes = result.map((a) => a.nome);

    expect(nomes).not.toContain("João Só Cancelado");
    expect(nomes).not.toContain("Pedro Indeferido");
    expect(nomes).toContain("Maria Cancelou e Voltou");
    expect(nomes).toContain("Lucas Extensão PAP");

    const maria = result.find((a) => a.nome === "Maria Cancelou e Voltou");
    expect(maria?.contatoPlanilha).toBe(true);
    expect(maria?.curso).toBe("MBA IDA");

    const lucas = result.find((a) => a.nome === "Lucas Extensão PAP");
    expect(lucas?.contatoPlanilha).toBe(false);
    expect(lucas?.curso).toBe("PAP");
  });

  it("prioriza status 10K/mês quando um aluno Diamante evolui e também está na Planilha 10K/mês", () => {
    const data = makeBaseSheets({
      alunosDiamante: [
        {
          Nome: "Lucas Evoluiu",
          Email: "luk19962372@gmail.com",
          "Cursos que fez": "Pós-GGSR",
        },
      ],
      alunos10k: [
        {
          Nome: "Lucas Evoluiu",
          Email: "luk19962372@gmail.com",
          "Cursos que fez": "Pós-GGSR",
        },
      ],
    });

    const result = buildAltaRendaAlunos(data);
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("10k");
    expect(result[0].contatoPlanilha).toBe(true);
  });

  it("marca automaticamente Alunos Diamante como contactados mesmo sem check na planilha", () => {
    const data = makeBaseSheets({
      alunosDiamante: [
        {
          Nome: "Ana Diamante",
          Email: "ana.diamante@example.com",
          "Cursos que fez": "MBA",
        },
      ],
    });

    const result = buildAltaRendaAlunos(data);
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("diamante");
    expect(result[0].contatoPlanilha).toBe(true);
  });

  it("classifica Workshop IA Aplicada ao Meio Ambiente sem misturar com Pós IA.MA ou Workshop WebGIS", () => {
    const data = makeBaseSheets({
      fichaMatricula: [
        {
          "Qual o seu nome?": "Aluno Workshop IA",
          "Qual o e-mail que você utilizou na sua matrícula?": "workshop.ia@example.com",
          "Para entendermos melhor o perfil dos nossos alunos, qual faixa de renda mensal mais se aproxima da sua realidade atualmente?":
            "Acima de R$ 10.000",
          "Você se matriculou em qual das nossas formações?": "Workshop IA Aplicada ao Meio Ambiente",
        },
      ],
    });

    const result = buildAltaRendaAlunos(data);
    expect(result).toHaveLength(1);
    expect(result[0].curso).toBe("Workshop IA Aplicada ao Meio Ambiente");
  });
});
