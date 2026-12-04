import { describe, it, expect } from "vitest";
import {
  computePosAlunosElegiveis,
  filterPosAlunos,
  matchPosElegivelStatus,
} from "@/components/PosAlunosTable";

describe("PosAlunosTable", () => {
  it("reconhece apenas os 4 status elegíveis (Ativa, Pré-confirmada, Formando, Concluída)", () => {
    expect(matchPosElegivelStatus("Ativa")).toBe("Ativa");
    expect(matchPosElegivelStatus("Pré-confirmada")).toBe("Pré-confirmada");
    expect(matchPosElegivelStatus("Pre-confirmada")).toBe("Pré-confirmada");
    expect(matchPosElegivelStatus("Formando")).toBe("Formando");
    expect(matchPosElegivelStatus("Concluída")).toBe("Concluída");

    expect(matchPosElegivelStatus("Cancelada")).toBeNull();
    expect(matchPosElegivelStatus("Indeferida")).toBeNull();
    expect(matchPosElegivelStatus("Não concluída")).toBeNull();
    expect(matchPosElegivelStatus("")).toBeNull();
  });

  it("consolida alunos únicos de todas as pós-graduações mantendo apenas os 4 status elegíveis", () => {
    const rows = [
      {
        "Aluno(a)": "Ana Souza",
        "E-mail": "ana@example.com",
        Whatsapp: "11999998888",
        "Status de Matrícula": "Concluída",
        "Data de Início": "01/02/2024",
        "Data Final": "01/02/2025",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "Ana Souza",
        "E-mail": "ana@example.com",
        Whatsapp: "11999998888",
        "Status de Matrícula": "Ativa",
        "Data de Início": "10/03/2026",
        "Data Final": "10/03/2027",
        _curso: "MBA",
      },
      {
        "Aluno(a)": "Bruno Lima",
        "E-mail": "bruno@example.com",
        "Status de Matrícula": "Cancelada",
        _curso: "Pós-ALPA",
      },
      {
        "Aluno(a)": "Bruno Lima",
        "E-mail": "bruno@example.com",
        "Status de Matrícula": "Pré-confirmada",
        _curso: "Pós-GRAC",
      },
      {
        "Aluno(a)": "Carla Dias",
        "E-mail": "carla@example.com",
        "Status de Matrícula": "Não concluída",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "Daniel Reis",
        "E-mail": "daniel@example.com",
        "Status de Matrícula": "Formando",
        _curso: "Pós-IA.MA",
      },
    ];

    const result = computePosAlunosElegiveis(rows);
    expect(result.map((a) => a.nome)).toEqual(["Ana Souza", "Bruno Lima", "Daniel Reis"]);

    const ana = result.find((a) => a.nome === "Ana Souza")!;
    expect(ana.cursos).toEqual(["Pós-GGSR", "MBA"]);
    expect(ana.statuses).toEqual(["Ativa", "Concluída"]);

    const bruno = result.find((a) => a.nome === "Bruno Lima")!;
    expect(bruno.cursos).toEqual(["Pós-GRAC"]);
    expect(bruno.status).toBe("Pré-confirmada");
  });

  it("permite excluir uma pós específica no modo estrito (remove quem tem outra pós + excluída) ou flexível (mantém quem tem outra pós)", () => {
    const rows = [
      {
        "Aluno(a)": "Só GGSR",
        "E-mail": "g1@example.com",
        "Status de Matrícula": "Ativa",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "GGSR e MBA",
        "E-mail": "gm@example.com",
        "Status de Matrícula": "Concluída",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "GGSR e MBA",
        "E-mail": "gm@example.com",
        "Status de Matrícula": "Ativa",
        _curso: "MBA",
      },
      {
        "Aluno(a)": "Só MBA",
        "E-mail": "m1@example.com",
        "Status de Matrícula": "Formando",
        _curso: "MBA",
      },
    ];

    const alunos = computePosAlunosElegiveis(rows);

    // Modo estrito ("strict"): excluindo MBA, remove "Só MBA" E também "GGSR e MBA"
    const strict = filterPosAlunos(alunos, {
      excludedCursos: ["MBA"],
      excludeMode: "strict",
    });
    expect(strict.map((a) => a.nome)).toEqual(["Só GGSR"]);

    // Modo flexível ("keep-others"): excluindo MBA, remove "Só MBA" mas MANTÉM "GGSR e MBA"
    const keepOthers = filterPosAlunos(alunos, {
      excludedCursos: ["MBA"],
      excludeMode: "keep-others",
    });
    expect(keepOthers.map((a) => a.nome)).toEqual(["GGSR e MBA", "Só GGSR"]);
  });
});
