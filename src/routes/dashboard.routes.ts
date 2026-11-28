import { Router } from "express";
import { Perfil } from "../../generated/prisma/enums.js";
import { obterDashboard } from "../controllers/dashboard.controller.js";
import { autenticar } from "../middlewares/autenticacao.middleware.js";
import { exigirPerfil } from "../middlewares/autorizacao.middleware.js";

const rotasDashboard = Router();

rotasDashboard.get("/", autenticar, exigirPerfil(Perfil.ADMIN), obterDashboard);

export { rotasDashboard };
