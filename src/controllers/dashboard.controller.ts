import type { NextFunction, Request, Response } from "express";
import { schemaConsultaDashboard } from "../schemas/dashboard.schema.js";
import { obterVisaoGeral } from "../services/dashboard.service.js";

export async function obterDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const consulta = schemaConsultaDashboard.parse(req.query);
    res.status(200).json(await obterVisaoGeral(consulta.dias));
  } catch (erro) {
    next(erro);
  }
}
