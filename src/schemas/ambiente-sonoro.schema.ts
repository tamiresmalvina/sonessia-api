import { z } from "zod";
import { OPCOES_LICENCA_AUDIO } from "./audio.schema.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const textoObrigatorio = (campo: string, maximo: number) =>
  z
    .string()
    .trim()
    .min(1, `${campo} é obrigatório.`)
    .max(maximo, `${campo} deve ter no máximo ${maximo} caracteres.`);

const textoOpcional = (maximo: number) => z.union([
  z.string().trim().max(maximo).transform((valor) => valor || null),
  z.null(),
]).optional();

const licencaImagemOpcional = z.union([z.enum(OPCOES_LICENCA_AUDIO), z.null()]).optional();

const fonteImagemOpcional = textoOpcional(2048).superRefine((fonte, ctx) => {
  if (fonte == null) return;
  let url: URL;
  try { url = new URL(fonte); } catch {
    ctx.addIssue({ code: "custom", message: "A fonte da imagem deve ser uma URL HTTP ou HTTPS válida." });
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    ctx.addIssue({ code: "custom", message: "A fonte da imagem deve ser uma URL HTTP ou HTTPS válida." });
  }
});

export const itemComposicaoAudioSchema = z
  .object({
    idAudio: z
      .string()
      .trim()
      .regex(UUID_REGEX, "O identificador do áudio é inválido."),
    volume: z
      .number()
      .int("O volume deve ser um número inteiro.")
      .min(0, "O volume deve ser no mínimo 0.")
      .max(100, "O volume deve ser no máximo 100."),
  })
  .strict();

export const schemaCriarAmbienteSonoro = z
  .object({
    nome: textoObrigatorio("O nome", 255),
    descricao: textoObrigatorio("A descrição", 1000).optional().nullable(),
    idCategoria: z.string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido."),
    audios: z
      .array(itemComposicaoAudioSchema)
      .min(1, "O ambiente deve conter ao menos um áudio.")
      .refine(
        (itens) =>
          new Set(itens.map((item) => item.idAudio.toLowerCase())).size ===
          itens.length,
        {
          message: "Não é permitido áudio duplicado na mesma composição.",
        }
      ),
  })
  .strict();

export const schemaAtualizarAmbienteSonoro = z
  .object({
    nome: textoObrigatorio("O nome", 255).optional(),
    descricao: z
      .union([textoObrigatorio("A descrição", 1000), z.null()])
      .optional(),
    idCategoria: z
      .string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido.")
      .optional(),
    audios: z
      .array(itemComposicaoAudioSchema)
      .min(1, "O ambiente deve conter ao menos um áudio.")
      .refine(
        (itens) =>
          new Set(itens.map((item) => item.idAudio.toLowerCase())).size ===
          itens.length,
        {
          message: "Não é permitido áudio duplicado na mesma composição.",
        }
      )
      .optional(),
  })
  .strict()
  .refine((dados) => Object.keys(dados).length > 0, {
    message: "Informe ao menos um campo para atualizar.",
  });

export const schemaCriarAmbientePreConfigurado = z
  .object({
    nome: textoObrigatorio("O nome", 255),
    descricao: textoObrigatorio("A descrição", 1000).optional().nullable(),
    idCategoria: z.string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido."),
    publicado: z.boolean().optional().default(false),
    imagem: textoObrigatorio("A imagem", 2048).optional().nullable(),
    autorImagem: textoOpcional(255),
    fonteImagem: fonteImagemOpcional,
    licencaImagem: licencaImagemOpcional,
    licencaImagemPersonalizada: textoOpcional(255),
    audios: z
      .array(itemComposicaoAudioSchema)
      .min(1, "O ambiente deve conter ao menos um áudio.")
      .refine(
        (itens) =>
          new Set(itens.map((item) => item.idAudio.toLowerCase())).size ===
          itens.length,
        {
          message: "Não é permitido áudio duplicado na mesma composição.",
        }
      ),
  })
  .strict();

export const schemaAtualizarAmbientePreConfigurado = z
  .object({
    nome: textoObrigatorio("O nome", 255).optional(),
    descricao: z
      .union([textoObrigatorio("A descrição", 1000), z.null()])
      .optional(),
    idCategoria: z
      .string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido.")
      .optional(),
    publicado: z.boolean().optional(),
    imagem: z.union([textoObrigatorio("A imagem", 2048), z.null()]).optional(),
    autorImagem: textoOpcional(255),
    fonteImagem: fonteImagemOpcional,
    licencaImagem: licencaImagemOpcional,
    licencaImagemPersonalizada: textoOpcional(255),
    audios: z
      .array(itemComposicaoAudioSchema)
      .min(1, "O ambiente deve conter ao menos um áudio.")
      .refine(
        (itens) =>
          new Set(itens.map((item) => item.idAudio.toLowerCase())).size ===
          itens.length,
        {
          message: "Não é permitido áudio duplicado na mesma composição.",
        }
      )
      .optional(),
  })
  .strict()
  .refine((dados) => Object.keys(dados).length > 0, {
    message: "Informe ao menos um campo para atualizar.",
  });

export const schemaPublicacaoAmbiente = z
  .object({
    publicado: z.boolean({
      message: "O campo publicado deve ser um booleano.",
    }),
  })
  .strict();

export const schemaFiltroAmbientesPublicos = z
  .object({
    idCategoria: z
      .string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido.")
      .optional(),
  })
  .strict();

export const schemaFiltroAmbientesSonoros = z
  .object({
    semColecao: z
      .union([z.boolean(), z.string()])
      .optional()
      .transform((val) => {
        if (typeof val === "boolean") return val;
        if (typeof val === "string") {
          const lower = val.trim().toLowerCase();
          if (lower === "true" || lower === "1") return true;
          if (lower === "false" || lower === "0") return false;
        }
        return undefined;
      }),
  })
  .strict();

export type EntradaCriarAmbienteSonoro = z.infer<typeof schemaCriarAmbienteSonoro>;
export type EntradaAtualizarAmbienteSonoro = z.infer<typeof schemaAtualizarAmbienteSonoro>;
export type EntradaCriarAmbientePreConfigurado = z.infer<typeof schemaCriarAmbientePreConfigurado>;
export type EntradaAtualizarAmbientePreConfigurado = z.infer<typeof schemaAtualizarAmbientePreConfigurado>;
export type EntradaPublicacaoAmbiente = z.infer<typeof schemaPublicacaoAmbiente>;
export type FiltroAmbientesPublicos = z.infer<typeof schemaFiltroAmbientesPublicos>;
export type FiltroAmbientesSonoros = z.infer<typeof schemaFiltroAmbientesSonoros>;
export type ItemComposicaoAudio = z.infer<typeof itemComposicaoAudioSchema>;
