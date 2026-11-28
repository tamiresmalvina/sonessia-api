import { z } from "zod";

export const schemaConsultaDashboard = z
  .object({
    dias: z.enum(["7", "30", "90"]).default("30").transform((valor) => Number(valor) as 7 | 30 | 90),
  })
  .strict();

export type ConsultaDashboard = z.infer<typeof schemaConsultaDashboard>;
