import { describe, it, expect } from "vitest";
import { buildPerfisCentral, cleanEmpresaCentral } from "@/lib/centralAluno";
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

describe("centralAluno", () => {
  it("limpa prefixos, corrige encoding e descarta respostas negativas de empresa", () => {
    expect(cleanEmpresaCentral("Sim. Instituto do Patrim?nio Hist?rico e Art?stico Nacional - IPHAN")).toBe(
      "Instituto do Patrimônio Histórico e Artístico Nacional - IPHAN",
    );
    expect(cleanEmpresaCentral("N?o. ?rg?o p?blico. Prefeitura")).toBe("Órgão Público. Prefeitura");
    expect(cleanEmpresaCentral("Trabalho na Embrapa")).toBe("Embrapa");
    expect(cleanEmpresaCentral("IBAMA")).toBe("IBAMA");

    expect(cleanEmpresaCentral("N?o")).toBe("");
    expect(cleanEmpresaCentral("Não trabalho")).toBe("");
    expect(cleanEmpresaCentral("Sim")).toBe("");
    expect(cleanEmpresaCentral("Autônomo")).toBe("");
    expect(cleanEmpresaCentral("n?o pretendo informar")).toBe("");
  });

  it("consolida empresa/órgão/instituição da planilha de pós, fichas e ficha 10K ignorando respostas negativas", () => {
    const data = makeBaseSheets({
      pos: {
        ggsr: [
          {
            "Aluno(a)": "Ana Paula Souza",
            "E-mail": "ana@example.com",
            "Empresa que trabalha": "ICMBio",
            "Status de Matrícula": "Ativa",
          },
          {
            "Aluno(a)": "Bruno Costa",
            "E-mail": "bruno@example.com",
            "Empresa que trabalha": "Não",
            "Status de Matrícula": "Ativa",
          },
          {
            "Aluno(a)": "Carla Dias",
            "E-mail": "carla@example.com",
            "Empresa que trabalha": "",
            "Status de Matrícula": "Concluída",
          },
        ],
        mba: [],
        alpa: [],
        grac: [],
        iama: [],
      },
      fichaMatricula: [
        {
          "Qual o seu nome?": "Bruno Costa",
          "Qual o e-mail que você utilizou na sua matrícula?": "bruno@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "Prefeitura Municipal de Campinas",
        },
        {
          "Qual o seu nome?": "Daniel Lima",
          "Qual o e-mail que você utilizou na sua matrícula?": "daniel@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "Não trabalho",
          "Você se matriculou em qual das nossas formações?": "Workshop WebGIS na Prática",
        },
      ],
      fichaAlunos10k: [
        {
          "Qual o seu nome?": "Carla Dias",
          "Qual o seu e-mail?": "carla@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "Ecoplans Consultoria Ambiental",
        },
      ],
    });

    const perfis = buildPerfisCentral(data, [
      {
        Nome: "Eduardo Alves",
        "E-mail": "eduardo@example.com",
        Empresa: "CETESB",
        "Você se matriculou em qual das nossas formações?": "PAP",
      },
    ]);

    const byEmail = new Map(perfis.map((p) => [p.email, p]));
    expect(byEmail.get("ana@example.com")?.empresa).toBe("ICMBio");
    expect(byEmail.get("bruno@example.com")?.empresa).toBe("Prefeitura Municipal de Campinas");
    expect(byEmail.get("carla@example.com")?.empresa).toBe("Ecoplans Consultoria Ambiental");
    expect(byEmail.get("daniel@example.com")?.empresa).toBe("");
    expect(byEmail.get("eduardo@example.com")?.empresa).toBe("CETESB");
  });
});
