import { describe, it, expect } from "vitest";
import {
  buildAnnualAnalysis,
  computeMatriculasElegiveisPorPos,
} from "@/components/MatriculasAnuaisSection";

describe("MatriculasAnuaisSection", () => {
  const refDate = new Date(2026, 5, 15); // 15/06/2026

  it("considera anos a partir de 2023, inclui Não concluída, exclui Cancelada/Indeferida e deduplica por aluno+pós", () => {
    const rows = [
      // Antes de 2023 -> ignorado
      {
        "Aluno(a)": "Veterano 2022",
        "E-mail": "vet2022@example.com",
        "Status de Matrícula": "Concluída",
        "Data de Início": "10/08/2022",
        _curso: "Pós-GGSR",
      },
      // Cancelou na Pós-GGSR em 2025 e abriu outra Ativa em 2025 -> conta apenas 1 (a Ativa)
      {
        "Aluno(a)": "Carlos Reabriu",
        "E-mail": "carlos@example.com",
        "Status de Matrícula": "Cancelada",
        "Data de Início": "05/02/2025",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "Carlos Reabriu",
        "E-mail": "carlos@example.com",
        "Status de Matrícula": "Ativa",
        "Data de Início": "20/03/2025",
        _curso: "Pós-GGSR",
      },
      // Indeferida -> excluída
      {
        "Aluno(a)": "Indeferido",
        "E-mail": "indef@example.com",
        "Status de Matrícula": "Indeferida",
        "Data de Início": "15/04/2025",
        _curso: "Pós-GGSR",
      },
      // Não concluída -> incluída!
      {
        "Aluno(a)": "Maria Evasão",
        "E-mail": "maria@example.com",
        "Status de Matrícula": "Não concluída",
        "Data de Início": "10/05/2024",
        _curso: "Pós-GGSR",
      },
      // Mesmo aluno fez GGSR em 2024 (novo) e MBA em 2026 (upgrade/2ª pós)
      {
        "Aluno(a)": "Ana Upgrade",
        "E-mail": "ana@example.com",
        "Status de Matrícula": "Concluída",
        "Data de Início": "01/03/2024",
        _curso: "Pós-GGSR",
      },
      {
        "Aluno(a)": "Ana Upgrade",
        "E-mail": "ana@example.com",
        "Status de Matrícula": "Pré-confirmada",
        "Data de Início": "10/02/2026",
        _curso: "MBA",
      },
    ];

    const entries = computeMatriculasElegiveisPorPos(rows, refDate);
    expect(entries).toHaveLength(4);

    const anaGgsr = entries.find((e) => e.curso === "Pós-GGSR" && e.year === 2024 && e.isNovoNaCasa);
    const anaMba = entries.find((e) => e.curso === "MBA" && e.year === 2026);
    expect(anaGgsr).toBeDefined();
    expect(anaMba).toBeDefined();
    expect(anaMba?.isNovoNaCasa).toBe(false);

    const analysis = buildAnnualAnalysis(entries, "full", refDate);
    expect(analysis.years).toEqual([2023, 2024, 2025, 2026]);

    const ggsrRow = analysis.rows.find((r) => r.curso === "Pós-GGSR")!;
    expect(ggsrRow.countsByYear[2023]).toBe(0);
    expect(ggsrRow.countsByYear[2024]).toBe(2); // Maria + Ana
    expect(ggsrRow.countsByYear[2025]).toBe(1); // Carlos (apenas 1x)
    expect(ggsrRow.countsByYear[2026]).toBe(0);

    expect(analysis.totalsByYear[2024]).toBe(2);
    expect(analysis.totalsByYear[2025]).toBe(1);
    expect(analysis.totalsByYear[2026]).toBe(1);
    expect(analysis.novosTotalsByYear[2026]).toBe(0);
    expect(analysis.upgradesTotalsByYear[2026]).toBe(1);
  });

  it("aplica corretamente o recorte YTD (mesmo período até DD/MM em cada ano)", () => {
    const entries = computeMatriculasElegiveisPorPos(
      [
        {
          "Aluno(a)": "Aluno Maio 2025",
          "E-mail": "a1@example.com",
          "Status de Matrícula": "Ativa",
          "Data de Início": "10/05/2025",
          _curso: "Pós-GGSR",
        },
        {
          "Aluno(a)": "Aluno Novembro 2025",
          "E-mail": "a2@example.com",
          "Status de Matrícula": "Ativa",
          "Data de Início": "10/11/2025",
          _curso: "Pós-GGSR",
        },
        {
          "Aluno(a)": "Aluno Abril 2026",
          "E-mail": "a3@example.com",
          "Status de Matrícula": "Ativa",
          "Data de Início": "10/04/2026",
          _curso: "Pós-GGSR",
        },
      ],
      refDate, // 15/06/2026
    );

    const full = buildAnnualAnalysis(entries, "full", refDate);
    expect(full.totalsByYear[2025]).toBe(2);
    expect(full.totalsByYear[2026]).toBe(1);

    const ytd = buildAnnualAnalysis(entries, "ytd", refDate);
    expect(ytd.totalsByYear[2025]).toBe(1); // Só Maio entra até 15/06
    expect(ytd.totalsByYear[2026]).toBe(1);
  });
});
