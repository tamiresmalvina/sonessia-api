import { z } from "zod";

// Opções apresentadas no cadastro de áudio e compartilhadas pelos créditos de imagem.
export const OPCOES_LICENCA_AUDIO = [
  "CC0 1.0",
  "CC BY 4.0",
  "CC BY-SA 4.0",
  "CC BY-NC 4.0",
  "CC BY-NC-SA 4.0",
  "CC BY-ND 4.0",
  "CC BY-NC-ND 4.0",
  "Licença comercial / própria",
  "Outra",
] as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const textoObrigatorio = (campo: string, maximo: number) =>
  z.string().trim().min(1, `${campo} é obrigatório.`).max(maximo, `${campo} deve ter no máximo ${maximo} caracteres.`);

const textoOpcional = (maximo: number) => z.union([
  z.string().trim().max(maximo).transform((valor) => valor || null),
  z.null(),
]).optional();

const fonteOpcional = textoOpcional(2048);

function fonteValidaParaContrato(dados: { fonte?: string | null | undefined; tituloOriginal?: string | null | undefined }, ctx: z.RefinementCtx) {
  if (dados.fonte == null || dados.fonte === "") return;
  // O frontend em produção ainda envia tituloOriginal e usa fonte como texto livre.
  // A exceção é limitada a esse payload legado e será removida junto com tituloOriginal.
  if (Object.hasOwn(dados, "tituloOriginal")) return;
  let url: URL;
  try { url = new URL(dados.fonte); } catch {
    ctx.addIssue({ code: "custom", message: "A fonte deve ser uma URL HTTP ou HTTPS válida.", path: ["fonte"] });
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    ctx.addIssue({ code: "custom", message: "A fonte deve ser uma URL HTTP ou HTTPS válida.", path: ["fonte"] });
  }
}

const identificadorIcone = z.string().trim()
  .min(1, "O identificador do ícone não pode ser vazio.")
  .max(64, "O identificador do ícone deve ter no máximo 64 caracteres.")
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "O identificador do ícone é inválido.")
  .nullable();

const metadadosBase = {
  descricao: textoOpcional(1000),
  icone: identificadorIcone.optional(),
  idCategoria: z.string().trim().regex(UUID_REGEX, "O identificador da categoria é inválido.").optional(),
  categoria: z.string().trim().min(1, "A categoria é obrigatória.").optional(),
  titulo: textoObrigatorio("O título", 255),
  // Campos abaixo preservam payloads antigos durante a migração do frontend.
  tituloOriginal: textoOpcional(255),
  fonte: fonteOpcional,
  licenca: textoOpcional(255),
  autor: textoOpcional(255),
  creditos: textoOpcional(1000),
  publicado: z.boolean().optional().default(false),
};

export const schemaPublicacaoAudio = z.object({
  publicado: z.boolean({ message: "O campo publicado deve ser um booleano." }),
}).strict();

export const schemaCriarAudio = z.object(metadadosBase).strict()
  .refine((dados) => dados.idCategoria !== undefined || dados.categoria !== undefined, {
    message: "O identificador ou nome da categoria é obrigatório.", path: ["idCategoria"],
  }).superRefine(fonteValidaParaContrato);

export const schemaAtualizarAudio = z.object({
  descricao: z.union([textoObrigatorio("A descrição", 1000), z.literal("").transform(() => null), z.null()]).optional(),
  icone: identificadorIcone.optional(),
  idCategoria: metadadosBase.idCategoria,
  categoria: metadadosBase.categoria,
  titulo: metadadosBase.titulo.optional(),
  tituloOriginal: metadadosBase.tituloOriginal,
  fonte: fonteOpcional,
  licenca: metadadosBase.licenca,
  autor: metadadosBase.autor,
  creditos: metadadosBase.creditos,
}).partial().strict()
  .refine((dados) => Object.keys(dados).length > 0, { message: "Informe ao menos um campo para atualizar." })
  .superRefine(fonteValidaParaContrato);

export type EntradaCriarAudio = z.infer<typeof schemaCriarAudio>;
export type EntradaAtualizarAudio = z.infer<typeof schemaAtualizarAudio>;
