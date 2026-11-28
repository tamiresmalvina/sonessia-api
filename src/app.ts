import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ambiente } from "./config/ambiente.js";
import { criarMiddlewareCabecalhosSeguranca } from "./middlewares/cabecalhos-seguranca.middleware.js";
import { tratadorDeErros } from "./middlewares/erro.middleware.js";
import { rotasAutenticacao } from "./routes/autenticacao.routes.js";
import { rotasAudios } from "./routes/audios.routes.js";
import { rotasAmbientesSonoros } from "./routes/ambientes-sonoros.routes.js";
import { rotasColecoes } from "./routes/colecoes.routes.js";
import { rotasCategorias } from "./routes/categorias.routes.js";
import { rotasHistoricoReproducao } from "./routes/historico-reproducao.routes.js";
import { rotasDashboard } from "./routes/dashboard.routes.js";

const app = express();

// Encaminhados não são confiáveis por padrão. Rate limits resolvem o IP Render
// separadamente usando apenas CF-Connecting-IP quando TRUST_PROXY_MODE=render.
app.set("trust proxy", false);

app.use(criarMiddlewareCabecalhosSeguranca(ambiente.NODE_ENV === "production"));
app.use(express.json());
app.use(cookieParser());

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite requisições sem header de origem (ex.: Insomnia, Supertest, curl)
      if (!origin) {
        return callback(null, true);
      }

      // Se houver origem do frontend configurada e coincidir com a requisição
      if (ambiente.FRONTEND_ORIGIN && origin === ambiente.FRONTEND_ORIGIN) {
        return callback(null, true);
      }

      // Rejeita origens não autorizadas
      return callback(null, false);
    },
    credentials: true,
  })
);

app.get("/status", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/autenticacao", rotasAutenticacao);
app.use("/audios", rotasAudios);
app.use("/ambientes-sonoros", rotasAmbientesSonoros);
app.use("/ambientes", rotasAmbientesSonoros);
app.use("/colecoes", rotasColecoes);
app.use("/categorias", rotasCategorias);
app.use("/historico-reproducoes", rotasHistoricoReproducao);
app.use("/dashboard", rotasDashboard);

app.use((_req, res) => {
  res.status(404).json({
    erro: {
      codigo: "ROTA_NAO_ENCONTRADA",
      mensagem: "A rota solicitada não foi encontrada.",
      detalhes: [],
    },
  });
});

app.use(tratadorDeErros);

export { app };
export default app;
