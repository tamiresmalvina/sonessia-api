import { Router } from "express";
import { Perfil } from "../../generated/prisma/enums.js";
import {
  atualizarAudio,
  alterarPublicacaoAudio,
  criarAudio,
  excluirAudio,
  listarAudios,
  obterAudio,
  substituirArquivoAudio,
} from "../controllers/audio.controller.js";
import { autenticar } from "../middlewares/autenticacao.middleware.js";
import { exigirPerfil } from "../middlewares/autorizacao.middleware.js";
import { receberAudio } from "../middlewares/audio.middleware.js";
import { validarOrigemMutacao } from "../middlewares/origem.middleware.js";
import { validarCorpo } from "../middlewares/validacao.middleware.js";
import { schemaAtualizarAudio, schemaPublicacaoAudio } from "../schemas/audio.schema.js";
import { limiteOperacaoAdministrativa, limiteUploadConteudo } from "../middlewares/rate-limit.middleware.js";
import type { NextFunction, Request, Response } from "express";

function autenticarSeInformado(req: Request, res: Response, next: NextFunction) {
  if (!req.headers.authorization) return next();
  return autenticar(req, res, next);
}

const rotasAudios = Router();
const protegerAdmin = [autenticar, exigirPerfil(Perfil.ADMIN)];

rotasAudios.post("/", limiteOperacaoAdministrativa, limiteUploadConteudo, validarOrigemMutacao, ...protegerAdmin, receberAudio, criarAudio);
rotasAudios.get("/", autenticarSeInformado, listarAudios);
rotasAudios.get("/:idAudio", autenticarSeInformado, obterAudio);
rotasAudios.patch("/:idAudio/publicacao", limiteOperacaoAdministrativa, validarOrigemMutacao, ...protegerAdmin, validarCorpo(schemaPublicacaoAudio), alterarPublicacaoAudio);
rotasAudios.patch("/:idAudio", limiteOperacaoAdministrativa, validarOrigemMutacao, ...protegerAdmin, validarCorpo(schemaAtualizarAudio), atualizarAudio);
rotasAudios.put("/:idAudio/arquivo", limiteOperacaoAdministrativa, limiteUploadConteudo, validarOrigemMutacao, ...protegerAdmin, receberAudio, substituirArquivoAudio);
rotasAudios.delete("/:idAudio", limiteOperacaoAdministrativa, validarOrigemMutacao, ...protegerAdmin, excluirAudio);

export { rotasAudios };
