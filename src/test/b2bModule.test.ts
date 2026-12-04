import { describe, it, expect } from "vitest";
import { buildB2BRows, normalizeCurso } from "@/components/B2BModule";
import { isWorkshopIACourse } from "@/lib/sheets";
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

describe("buildB2BRows", () => {
  it("filtra respostas negativas e não-empresas como 'Por enquanto, não'", () => {
    const data = makeBaseSheets({
      liveFichaMatricula: [
        {
          "Qual o seu nome?": "Aluno Teste 1",
          "Qual o e-mail que você utilizou na sua matrícula?": "t1@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "Por enquanto, não",
          "Você se matriculou em qual das nossas formações?": "Pós-GGSR",
        },
        {
          "Qual o seu nome?": "Aluno Teste 2",
          "Qual o e-mail que você utilizou na sua matrícula?": "t2@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "No momento, não",
          "Você se matriculou em qual das nossas formações?": "Pós-GGSR",
        },
        {
          "Qual o seu nome?": "Aluno Teste 3",
          "Qual o e-mail que você utilizou na sua matrícula?": "t3@example.com",
          "Você trabalha em alguma empresa? Se sim, qual?": "Prefeitura de Não-Me-Toque",
          "Você se matriculou em qual das nossas formações?": "Pós-GGSR",
        },
      ],
    });

    const rows = buildB2BRows(data);
    expect(rows).toHaveLength(1);
    expect(rows[0].empresa).toBe("Prefeitura de Não-me-toque");
    expect(rows[0].tipo).toBe("publico");
  });

  it("deduplica o mesmo aluno em Oreades Núcleo de Geoprocessamento mesmo com e-mails diferentes ou ausência de e-mail", () => {
    const data = makeBaseSheets({
      pos: {
        ggsr: [
          {
            "Aluno(a)": "Carlos Eduardo Silva",
            "E-mail": "carlos@gmail.com",
            Whatsapp: "62999998888",
            "Empresa que trabalha": "Oreades Núcleo de Geoprocessamento",
          },
        ],
        mba: [
          {
            "Aluno(a)": "Carlos Eduardo Silva",
            "E-mail": "",
            Whatsapp: "6299998888",
            "Empresa que trabalha": "Oreades Nucleo De Geoprocessamento",
          },
        ],
        alpa: [],
        grac: [],
        iama: [],
      },
      fichaAlunos10k: [
        {
          "Qual o seu nome?": "Carlos Eduardo Silva",
          "Qual o seu e-mail?": "carlos@oreades.org.br",
          "Qual o seu Whatsapp (com DDD)?": "",
          "Você trabalha em alguma empresa? Se sim, qual?": "Oreades Núcleo de Geoprocessamento",
          "Você foi (é) aluno de qual (quais) dos nossos cursos?": "MBA",
        },
      ],
    });

    const rows = buildB2BRows(data);
    expect(rows).toHaveLength(1);
    expect(rows[0].empresa).toBe("Oreades Núcleo de Geoprocessamento");
    expect(rows[0].aluno).toBe("Carlos Eduardo Silva");
    expect(rows[0].cursos).toEqual(["MBA", "Pós-GGSR"]);
  });

  it("distingue Workshop IA Aplicada ao Meio Ambiente de Workshop WebGIS e Pós-IA.MA", () => {
    expect(isWorkshopIACourse("Workshop IA Aplicada ao Meio Ambiente")).toBe(true);
    expect(isWorkshopIACourse("Workshop WebGIS na Prática")).toBe(false);
    expect(isWorkshopIACourse("Pós-Graduação em Inteligência Artificial aplicada ao Meio Ambiente")).toBe(false);

    expect(normalizeCurso("Workshop IA Aplicada ao Meio Ambiente")).toBe("Workshop IA");
    expect(normalizeCurso("Workshop WebGIS na Prática")).toBe("Workshop");
    expect(normalizeCurso("Pós-Graduação em Inteligência Artificial aplicada ao Meio Ambiente")).toBe("Pós-IA.MA");
  });
});
