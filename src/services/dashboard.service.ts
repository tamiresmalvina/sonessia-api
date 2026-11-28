import { prisma } from "../../lib/prisma.js";
const RETENCAO_HISTORICO_DIAS = 90;

export async function obterVisaoGeral(dias: 7 | 30 | 90) {
  const agora = new Date();
  const inicio = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() - dias + 1));
  const inicioRetencao = new Date(agora.getTime() - RETENCAO_HISTORICO_DIAS * 24 * 60 * 60 * 1000);

  const [audios, ambientes, usuarios, reproducoes] = await Promise.all([
    prisma.audio.count(),
    prisma.ambienteSonoro.count({ where: { origem: "preconfigurado" } }),
    prisma.usuario.count({
      where: { perfil: "COMUM", exclusaoDefinitivaEm: null },
    }),
    prisma.$queryRaw<Array<{ dia: string; total: number }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', "ultimaReproducao" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS dia,
             COUNT(*)::int AS total
      FROM "HistoricoReproducaoAmbiente"
      WHERE "ultimaReproducao" >= ${inicio}
        AND "ultimaReproducao" > ${inicioRetencao}
      GROUP BY DATE_TRUNC('day', "ultimaReproducao" AT TIME ZONE 'UTC')
      ORDER BY dia ASC
    `,
  ]);

  const serie = reproducoes.map(({ dia, total }) => ({
    data: dia,
    total,
  }));

  return {
    periodo: { dias, inicio: inicio.toISOString(), fim: agora.toISOString(), timezone: "UTC" },
    metricas: {
      audios,
      ambientes,
      usuarios,
      reproducoes: serie.reduce((soma, item) => soma + item.total, 0),
    },
    atividade: serie,
  };
}
