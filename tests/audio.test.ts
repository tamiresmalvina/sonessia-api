import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../lib/prisma.js";
import { Perfil } from "../generated/prisma/enums.js";
import { emitirTokenAcesso } from "../src/utils/jwt.util.js";
import { cloudinary, inicializarCloudinary, resetarConfiguracaoCloudinaryParaTestes } from "../src/config/cloudinary.js";
import { garantirBancoTestesIsolado } from "./helpers/isolamento-banco.helper.js";

describe("CRUD administrativo de áudios", () => {
  const prefixoTeste = "test_audio_";

  beforeAll(async () => {
    await garantirBancoTestesIsolado();
  });

  beforeEach(() => {
    inicializarCloudinary({
      cloud_name: "cloud-falso-testes",
      api_key: "chave-falsa-testes",
      api_secret: "segredo-falso-testes",
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    resetarConfiguracaoCloudinaryParaTestes();
    const usuarios = await prisma.usuario.findMany({
      where: { email: { startsWith: prefixoTeste } },
      select: { id: true },
    });
    const idsUsuarios = usuarios.map((usuario) => usuario.id);
    await prisma.ambienteSonoro.deleteMany({ where: { idUsuario: { in: idsUsuarios } } });
    await prisma.ambienteSonoroAudio.deleteMany({
      where: { audio: { idUsuario: { in: idsUsuarios } } },
    });
    await prisma.audio.deleteMany({
      where: { usuario: { email: { startsWith: prefixoTeste } } },
    });
    await prisma.usuario.deleteMany({ where: { email: { startsWith: prefixoTeste } } });
  });

  async function criarUsuario(perfil: Perfil) {
    return prisma.usuario.create({
      data: {
        nome: "Usuário Audio Teste",
        email: `${prefixoTeste}${randomUUID()}@teste.com`,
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

  function arquivoMp3() {
    return Buffer.concat([Buffer.from("ID3"), Buffer.alloc(32)]);
  }

  function configurarUpload() {
    return vi.spyOn(cloudinary.uploader, "upload").mockImplementation(async (_arquivo, opcoes) => {
      const opcoesUpload = typeof opcoes === "object" && opcoes !== null
        ? opcoes as Record<string, unknown>
        : {};
      const publicId = typeof opcoesUpload.public_id === "string" ? opcoesUpload.public_id : "";
      return {
        public_id: publicId,
        resource_type: "video",
        type: "upload",
        secure_url: `https://res.cloudinary.com/cloud-falso/video/upload/${publicId}.mp3`,
      } as Awaited<ReturnType<typeof cloudinary.uploader.upload>>;
    });
  }

  function configurarRemocao() {
    return vi.spyOn(cloudinary.api, "delete_resources").mockImplementation(async (ids) => ({
      deleted: Object.fromEntries(ids.map((id) => [id, "deleted"])),
    }));
  }

  async function enviarCriacao(tokenAcesso: string, publicado?: boolean) {
    let cat = await prisma.categoria.findFirst({ where: { tipo: "AUDIO" } });
    if (!cat) {
      cat = await prisma.categoria.create({
        data: { nome: "Natureza", tipo: "AUDIO", ativa: true },
      });
    }
    const metadados: Record<string, unknown> = {
      idCategoria: cat.idCategoria,
      titulo: "Chuva da tarde",
      tituloOriginal: "Afternoon rain",
      fonte: "https://example.com/audio",
      licenca: "CC0",
      autor: "SignatureSoundsOrg",
      creditos: "Slow_Memory_80BPM by SignatureSoundsOrg — Freesound",
    };
    if (publicado !== undefined) metadados.publicado = publicado;
    return request(app)
      .post("/audios")
      .set("Authorization", `Bearer ${tokenAcesso}`)
      .field("metadados", JSON.stringify(metadados))
      .attach("arquivo", arquivoMp3(), { filename: "chuva.mp3", contentType: "audio/mpeg" });
  }

  it("exige autenticação e perfil administrador", async () => {
    const comum = await criarUsuario(Perfil.COMUM);
    const semAutenticacao = await enviarCriacao("");
    const usuarioComum = await enviarCriacao(token(comum));

    expect(semAutenticacao.status).toBe(401);
    expect(usuarioComum.status).toBe(403);
  });

  it("protege todas as operações administrativas além do cadastro", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    const criacao = await enviarCriacao(token(admin));
    const idAudio = criacao.body.audio.idAudio;
    const comum = await criarUsuario(Perfil.COMUM);

    const atualizacaoSemToken = await request(app)
      .patch(`/audios/${idAudio}`)
      .send({ titulo: "Novo título" });
    const atualizacaoComComum = await request(app)
      .patch(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(comum)}`)
      .send({ titulo: "Novo título" });
    const substituicaoSemToken = await request(app)
      .put(`/audios/${idAudio}/arquivo`)
      .attach("arquivo", arquivoMp3(), { filename: "chuva.mp3", contentType: "audio/mpeg" });
    const exclusaoSemToken = await request(app).delete(`/audios/${idAudio}`);
    const substituicaoComComum = await request(app)
      .put(`/audios/${idAudio}/arquivo`)
      .set("Authorization", `Bearer ${token(comum)}`)
      .attach("arquivo", arquivoMp3(), { filename: "chuva.mp3", contentType: "audio/mpeg" });
    const exclusaoComComum = await request(app)
      .delete(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(comum)}`);

    expect(atualizacaoSemToken.status).toBe(401);
    expect(atualizacaoComComum.status).toBe(403);
    expect(substituicaoSemToken.status).toBe(401);
    expect(exclusaoSemToken.status).toBe(401);
    expect(substituicaoComComum.status).toBe(403);
    expect(exclusaoComComum.status).toBe(403);
  });

  it("cadastra, lista, consulta, atualiza e exclui um áudio", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    configurarRemocao();
    const criacao = await enviarCriacao(token(admin), true);

    expect(criacao.status).toBe(201);
    expect(criacao.body.audio).not.toHaveProperty("idUsuario");
    expect(criacao.body.audio).not.toHaveProperty("arquivoPublicId");
    const idAudio = criacao.body.audio.idAudio;

    const listagem = await request(app).get("/audios");
    expect(listagem.status).toBe(200);
    expect(listagem.body.audios).toHaveLength(1);
    expect(Object.keys(listagem.body.audios[0]).sort()).toEqual([
      "arquivo",
      "autor",
      "categoria",
      "creditos",
      "descricao",
      "fonte",
      "icone",
      "idAudio",
      "licenca",
      "publicado",
      "titulo",
      "tituloOriginal",
    ]);
    expect(listagem.body.audios[0]).not.toHaveProperty("arquivoPublicId");
    expect(listagem.body.audios[0]).not.toHaveProperty("idUsuario");
    expect(listagem.body.audios[0].icone).toBeNull();
    expect(listagem.body.audios[0].publicado).toBe(true);
    expect(listagem.body.audios[0].arquivo).toMatch(/^https:\/\//);

    const consulta = await request(app).get(`/audios/${idAudio}`);
    expect(consulta.status).toBe(200);
    expect(consulta.body.audio).toMatchObject({
      idAudio,
      titulo: "Chuva da tarde",
      tituloOriginal: "Afternoon rain",
      categoria: "Natureza",
      fonte: "https://example.com/audio",
      licenca: "CC0",
      autor: "SignatureSoundsOrg",
      creditos: "Slow_Memory_80BPM by SignatureSoundsOrg — Freesound",
      icone: null,
    });
    expect(consulta.body.audio).not.toHaveProperty("arquivoPublicId");
    expect(consulta.body.audio).not.toHaveProperty("idUsuario");
    expect(consulta.body.audio.arquivo).toMatch(/^https:\/\//);

    const atualizacao = await request(app)
      .patch(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ titulo: "Chuva noturna", descricao: "Som suave de chuva", icone: "cloud-rain" });
    expect(atualizacao.status).toBe(200);
    expect(atualizacao.body.audio.titulo).toBe("Chuva noturna");
    expect(atualizacao.body.audio).toMatchObject({
      descricao: "Som suave de chuva",
      icone: "cloud-rain",
    });

    const metadados = await request(app)
      .patch(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ autor: "Novo autor", creditos: "Crédito atualizado", licenca: "Licença personalizada", fonte: "https://example.com/audio" });
    expect(metadados.status).toBe(200);
    expect(metadados.body.audio).toMatchObject({
      autor: "Novo autor", creditos: "Crédito atualizado", licenca: "Licença personalizada", fonte: "https://example.com/audio",
    });

    const fonteInvalida = await request(app)
      .patch(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ fonte: "javascript:alert(1)" });
    expect(fonteInvalida.status).toBe(400);

    const consultaAtualizada = await request(app).get(`/audios/${idAudio}`);
    expect(consultaAtualizada.body.audio.icone).toBe("cloud-rain");
    expect(consultaAtualizada.body.audio).toMatchObject({
      titulo: "Chuva noturna",
      tituloOriginal: "Afternoon rain",
      categoria: "Natureza",
      fonte: "https://example.com/audio",
      licenca: "Licença personalizada",
    });

    const limparIcone = await request(app)
      .patch(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ icone: null });
    expect(limparIcone.status).toBe(200);
    expect(limparIcone.body.audio.icone).toBeNull();

    const substituicao = await request(app)
      .put(`/audios/${idAudio}/arquivo`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .attach("arquivo", arquivoMp3(), { filename: "chuva-nova.mp3", contentType: "audio/mpeg" });
    expect(substituicao.status).toBe(200);

    const exclusao = await request(app)
      .delete(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`);
    expect(exclusao.status).toBe(200);
    expect(await prisma.audio.count({ where: { idAudio } })).toBe(0);
  });

  it("usa false como publicação padrão e aceita true ou false no cadastro", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    const padrao = await enviarCriacao(token(admin));
    const publicado = await enviarCriacao(token(admin), true);
    const rascunho = await enviarCriacao(token(admin), false);

    expect(padrao.status).toBe(201);
    expect(padrao.body.audio.publicado).toBe(false);
    expect(publicado.body.audio.publicado).toBe(true);
    expect(rascunho.body.audio.publicado).toBe(false);
  });

  it("permite ao ADMIN publicar e despublicar, preservando catálogo público e administrativo", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    const comum = await criarUsuario(Perfil.COMUM);
    configurarUpload();
    const criacao = await enviarCriacao(token(admin));
    const idAudio = criacao.body.audio.idAudio as string;

    const listaPublicaInicial = await request(app).get("/audios");
    const listaAdminInicial = await request(app).get("/audios").set("Authorization", `Bearer ${token(admin)}`);
    expect(listaPublicaInicial.body.audios).toEqual([]);
    expect(listaAdminInicial.body.audios).toEqual([expect.objectContaining({ idAudio, publicado: false })]);
    expect((await request(app).get(`/audios/${idAudio}`)).status).toBe(404);

    const proibido = await request(app)
      .patch(`/audios/${idAudio}/publicacao`)
      .set("Authorization", `Bearer ${token(comum)}`)
      .send({ publicado: true });
    expect(proibido.status).toBe(403);

    const publicar = await request(app)
      .patch(`/audios/${idAudio}/publicacao`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ publicado: true });
    expect(publicar.status).toBe(200);
    expect(publicar.body.audio.publicado).toBe(true);
    expect((await request(app).get("/audios")).body.audios).toHaveLength(1);

    const despublicar = await request(app)
      .patch(`/audios/${idAudio}/publicacao`)
      .set("Authorization", `Bearer ${token(admin)}`)
      .send({ publicado: false });
    expect(despublicar.status).toBe(200);
    expect(despublicar.body.audio.publicado).toBe(false);
    expect((await request(app).get("/audios")).body.audios).toEqual([]);
    expect((await request(app).get("/audios").set("Authorization", `Bearer ${token(admin)}`)).body.audios)
      .toEqual([expect.objectContaining({ idAudio, publicado: false })]);
  });

  it("exclui áudio associado e mantém o ambiente salvo com composição vazia", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    configurarRemocao();
    const criacao = await enviarCriacao(token(admin));
    const idAudio = criacao.body.audio.idAudio as string;
    const ambiente = await prisma.ambienteSonoro.create({
      data: {
        idUsuario: admin.id,
        nome: "Ambiente com áudio removido",
        origem: "personalizado",
        publicado: false,
        audios: { create: { idAudio, volume: 50 } },
      },
    });

    const exclusao = await request(app)
      .delete(`/audios/${idAudio}`)
      .set("Authorization", `Bearer ${token(admin)}`);
    const consulta = await request(app)
      .get(`/ambientes-sonoros/${ambiente.idAmbienteSonoro}`)
      .set("Authorization", `Bearer ${token(admin)}`);

    expect(exclusao.status).toBe(200);
    expect(await prisma.ambienteSonoroAudio.count({ where: { idAudio } })).toBe(0);
    expect(consulta.status).toBe(200);
    expect(consulta.body.ambiente.audios).toEqual([]);
  });

  it("valida o ID público e retorna 404 para UUID inexistente", async () => {
    const idInvalido = await request(app).get("/audios/id-invalido");
    const idInexistente = await request(app).get(`/audios/${randomUUID()}`);

    expect(idInvalido.status).toBe(400);
    expect(idInvalido.body.erro.codigo).toBe("ID_AUDIO_INVALIDO");
    expect(idInexistente.status).toBe(404);
    expect(idInexistente.body.erro.codigo).toBe("AUDIO_NAO_ENCONTRADO");
  });

  it("rejeita metadados inválidos antes de chamar o Cloudinary", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    const upload = vi.spyOn(cloudinary.uploader, "upload");
    const resposta = await request(app)
      .post("/audios")
      .set("Authorization", `Bearer ${token(admin)}`)
      .field("metadados", JSON.stringify({ categoria: "INVALIDA" }))
      .attach("arquivo", arquivoMp3(), { filename: "som.mp3", contentType: "audio/mpeg" });

    expect(resposta.status).toBe(400);
    expect(upload).not.toHaveBeenCalled();
  });

  it("cadastra um áudio com identificador de ícone e o retorna nas consultas", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    const resposta = await request(app)
      .post("/audios")
      .set("Authorization", `Bearer ${token(admin)}`)
      .field("metadados", JSON.stringify({
        categoria: "NATUREZA",
        titulo: "Vento",
        publicado: true,
        tituloOriginal: "Wind",
        fonte: "https://example.com/audio",
        licenca: "CC0",
        icone: "wind",
      }))
      .attach("arquivo", arquivoMp3(), { filename: "vento.mp3", contentType: "audio/mpeg" });

    expect(resposta.status).toBe(201);
    expect(resposta.body.audio.icone).toBe("wind");

    const listagem = await request(app).get("/audios");
    expect(listagem.body.audios).toContainEqual(expect.objectContaining({
      idAudio: resposta.body.audio.idAudio,
      icone: "wind",
    }));
    const consulta = await request(app).get(`/audios/${resposta.body.audio.idAudio}`);
    expect(consulta.body.audio.icone).toBe("wind");
  });

  it("aceita cadastro compatível sem metadados opcionais e mantém título legado", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    configurarUpload();
    const categoria = await prisma.categoria.findFirst({ where: { tipo: "AUDIO" } });
    const resposta = await request(app)
      .post("/audios")
      .set("Authorization", `Bearer ${token(admin)}`)
      .field("metadados", JSON.stringify({ idCategoria: categoria?.idCategoria, titulo: "Som básico" }))
      .attach("arquivo", arquivoMp3(), { filename: "som.mp3", contentType: "audio/mpeg" });

    expect(resposta.status).toBe(201);
    expect(resposta.body.audio).toMatchObject({ titulo: "Som básico", tituloOriginal: "Som básico", fonte: null, licenca: null, autor: null, creditos: null, icone: null });
  });

  it("rejeita identificadores de ícone inválidos ou longos demais", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    const upload = vi.spyOn(cloudinary.uploader, "upload");
    const metadadosBase = {
      categoria: "NATUREZA",
      titulo: "Som",
      tituloOriginal: "Sound",
      fonte: "https://example.com/audio",
      licenca: "CC0",
    };

    for (const icone of ["Cloud Rain", "cloud--rain", "a".repeat(65)]) {
      const resposta = await request(app)
        .post("/audios")
        .set("Authorization", `Bearer ${token(admin)}`)
        .field("metadados", JSON.stringify({ ...metadadosBase, icone }))
        .attach("arquivo", arquivoMp3(), { filename: "som.mp3", contentType: "audio/mpeg" });
      expect(resposta.status).toBe(400);
    }

    expect(upload).not.toHaveBeenCalled();
  });

  it("rejeita tipo de arquivo não suportado", async () => {
    const admin = await criarUsuario(Perfil.ADMIN);
    const upload = vi.spyOn(cloudinary.uploader, "upload");
    const resposta = await request(app)
      .post("/audios")
      .set("Authorization", `Bearer ${token(admin)}`)
      .field("metadados", JSON.stringify({
        categoria: "AMBIENTE",
        titulo: "Som",
        tituloOriginal: "Sound",
        fonte: "https://example.com/audio",
        licenca: "Teste",
      }))
      .attach("arquivo", Buffer.from("não é áudio"), { filename: "som.txt", contentType: "text/plain" });

    expect(resposta.status).toBe(415);
    expect(upload).not.toHaveBeenCalled();
  });
});
