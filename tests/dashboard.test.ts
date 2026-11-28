import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../lib/prisma.js";
import { Perfil } from "../generated/prisma/enums.js";
import { emitirTokenAcesso } from "../src/utils/jwt.util.js";
import { garantirBancoTestesIsolado } from "./helpers/isolamento-banco.helper.js";

describe("Visão geral administrativa", () => {
  const prefixo = "test_dashboard_";

  beforeAll(async () => garantirBancoTestesIsolado());

  afterEach(async () => {
    const usuarios = await prisma.usuario.findMany({
      where: { email: { startsWith: prefixo } },
      select: { id: true },
    });
    const ids = usuarios.map(({ id }) => id);
    if (ids.length === 0) return;

    await prisma.historicoReproducaoAmbiente.deleteMany({ where: { idUsuario: { in: ids } } });
    await prisma.ambienteSonoro.deleteMany({ where: { idUsuario: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  });

  async function criarUsuario(perfil: Perfil) {
    return prisma.usuario.create({
      data: {
        nome: "Dashboard teste",
        email: `${prefixo}${randomUUID()}@teste.com`,
        senha: "hash-de-teste",
        dataNascimento: new Date("1990-01-01T00:00:00.000Z"),
        perfil,
        emailVerificado: true,
      },
    });
  }

  function token(usuario: { id: string; versaoToken: number }) {
    return emitirTokenAcesso({ sub: usuario.id, versaoToken: usuario.versaoToken });
  }

  it("agrega contagens e registros de reprodução para administradores", async () => {
    const [audiosAntes, ambientesAntes, usuariosAntes] = await Promise.all([
      prisma.audio.count(),
      prisma.ambienteSonoro.count({ where: { origem: "preconfigurado" } }),
      prisma.usuario.count({ where: { perfil: Perfil.COMUM, exclusaoDefinitivaEm: null } }),
    ]);
    const admin = await criarUsuario(Perfil.ADMIN);
    const comum = await criarUsuario(Perfil.COMUM);
    const ambiente = await prisma.ambienteSonoro.create({
      data: {
        idUsuario: admin.id,
        nome: `Ambiente dashboard ${randomUUID()}`,
        origem: "preconfigurado",
        publicado: false,
      },
    });
    await prisma.historicoReproducaoAmbiente.create({
      data: {
        idUsuario: comum.id,
        idAmbienteSonoro: ambiente.idAmbienteSonoro,
        ultimaReproducao: new Date(),
      },
    });

    const resposta = await request(app)
      .get("/dashboard?dias=30")
      .set("Authorization", `Bearer ${token(admin)}`)
      .expect(200);

    expect(resposta.body.periodo.dias).toBe(30);
    expect(resposta.body.periodo.timezone).toBe("UTC");
    expect(resposta.body.metricas.audios).toBe(audiosAntes);
    expect(resposta.body.metricas.ambientes).toBe(ambientesAntes + 1);
    expect(resposta.body.metricas.usuarios).toBe(usuariosAntes + 1);
    expect(resposta.body.metricas.reproducoes).toBeGreaterThanOrEqual(1);
    expect(resposta.body.atividade).toEqual(expect.arrayContaining([
      expect.objectContaining({ data: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), total: expect.any(Number) }),
    ]));
  });

  it("restringe o endpoint a administradores e valida o período", async () => {
    const comum = await criarUsuario(Perfil.COMUM);
    const admin = await criarUsuario(Perfil.ADMIN);

    for (const dias of [7, 90]) {
      const resposta = await request(app)
        .get(`/dashboard?dias=${dias}`)
        .set("Authorization", `Bearer ${token(admin)}`)
        .expect(200);
      expect(resposta.body.periodo.dias).toBe(dias);
    }

    await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token(comum)}`)
      .expect(403);
    await request(app)
      .get("/dashboard?dias=14")
      .set("Authorization", `Bearer ${token(admin)}`)
      .expect(400);
  });
});
