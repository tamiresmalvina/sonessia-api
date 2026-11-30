import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import type { Resend } from "resend";
import {
  definirClienteResendParaTestes,
  definirFactoryResendParaTestes,
  definirInterceptadorEmailTeste,
  definirTransportadorCustomizado,
  enviarEmailVerificacao,
  obterTransportador,
  resetarTransportadorEmail,
} from "../src/utils/email.util.js";
import { ambiente, validarAmbiente } from "../src/config/ambiente.js";

describe("email providers", () => {
  const original = {
    nodeEnv: ambiente.NODE_ENV,
    provider: ambiente.EMAIL_PROVIDER,
    from: ambiente.EMAIL_FROM,
    apiKey: ambiente.RESEND_API_KEY,
  };

  beforeEach(() => {
    (ambiente as Record<string, unknown>).NODE_ENV = "test";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "mock";
    (ambiente as Record<string, unknown>).EMAIL_FROM = "nao-responda@sonessia.com.br";
    (ambiente as Record<string, unknown>).RESEND_API_KEY = undefined;
    definirInterceptadorEmailTeste(null);
    definirClienteResendParaTestes(null);
    definirFactoryResendParaTestes(null);
    definirTransportadorCustomizado(null);
    resetarTransportadorEmail();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    (ambiente as Record<string, unknown>).NODE_ENV = original.nodeEnv;
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = original.provider;
    (ambiente as Record<string, unknown>).EMAIL_FROM = original.from;
    (ambiente as Record<string, unknown>).RESEND_API_KEY = original.apiKey;
    definirInterceptadorEmailTeste(null);
    definirClienteResendParaTestes(null);
    definirFactoryResendParaTestes(null);
    definirTransportadorCustomizado(null);
    resetarTransportadorEmail();
    vi.restoreAllMocks();
  });

  it("selects Mailpit by default for development and creates only its SMTP transport", async () => {
    const config = validarAmbiente({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://localhost/sonessia",
      JWT_ACCESS_SECRET: "local",
      JWT_ISSUER: "issuer",
      JWT_AUDIENCE: "audience",
      EMAIL_FROM: "nao-responda@sonessia.com.br",
    });
    expect(config.EMAIL_PROVIDER).toBe("mailpit");
    expect(config.MAILPIT_HOST).toBe("localhost");
    expect(config.MAILPIT_PORT).toBe(1025);

    (ambiente as Record<string, unknown>).NODE_ENV = "development";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "mailpit";
    const createTransport = vi.spyOn(nodemailer, "createTransport");
    await obterTransportador();
    expect(createTransport).toHaveBeenCalledWith({
      host: "localhost",
      port: 1025,
      secure: false,
      ignoreTLS: true,
    });
  });

  it("does not initialize any real provider in tests", async () => {
    const createTransport = vi.spyOn(nodemailer, "createTransport");
    await expect(obterTransportador()).rejects.toThrow(/testes/i);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends through the Resend adapter with the display name and configured address", async () => {
    (ambiente as Record<string, unknown>).NODE_ENV = "production";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "resend";
    (ambiente as Record<string, unknown>).RESEND_API_KEY = "test-resend-key";
    const resendSend = vi.fn(async (_payload: { from: string; to: string; subject: string; text: string; html: string }) => ({ data: { id: "resend-id" }, error: null }));
    definirClienteResendParaTestes(resendSend);

    const resultado = await enviarEmailVerificacao({
      destinatario: "pessoa@example.com",
      nome: "Pessoa",
      codigo: "123456",
    });

    expect(resultado).toMatchObject({ sucesso: true, status: "ENVIADO", mensagemId: "resend-id" });
    expect(resendSend).toHaveBeenCalledOnce();
    expect(resendSend.mock.calls[0]?.[0]).toMatchObject({
      from: "Sonessia <nao-responda@sonessia.com.br>",
      to: "pessoa@example.com",
      subject: expect.stringContaining("Verificação"),
    });
  });

  it("maps an explicit Resend API error to FALHA_ENVIO", async () => {
    (ambiente as Record<string, unknown>).NODE_ENV = "production";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "resend";
    (ambiente as Record<string, unknown>).RESEND_API_KEY = "test-resend-key";
    definirClienteResendParaTestes(async () => ({ data: null, error: { message: "private detail" } }));

    const resultado = await enviarEmailVerificacao({ destinatario: "pessoa@example.com", nome: "Pessoa", codigo: "123456" });
    expect(resultado.sucesso).toBe(false);
    expect(resultado.status).toBe("FALHA_ENVIO");
    expect(resultado.motivo).toBe("RESEND_API_REJEITOU_ENVIO");
    expect(JSON.stringify(resultado)).not.toContain("private detail");
  });

  it("initializes the official SDK with RESEND_API_KEY", async () => {
    (ambiente as Record<string, unknown>).NODE_ENV = "production";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "resend";
    (ambiente as Record<string, unknown>).RESEND_API_KEY = "test-resend-key";
    const send = vi.fn(async () => ({ data: { id: "sdk-mock-id" }, error: null }));
    const factory = vi.fn((apiKey: string) => {
      expect(apiKey).toBe("test-resend-key");
      return { emails: { send } } as unknown as Resend;
    });
    definirFactoryResendParaTestes(factory);

    const resultado = await enviarEmailVerificacao({ destinatario: "pessoa@example.com", nome: "Pessoa", codigo: "123456" });
    expect(resultado.status).toBe("ENVIADO");
    expect(factory).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledOnce();
  });

  it("maps an unconfirmed Resend communication failure to INCERTO", async () => {
    (ambiente as Record<string, unknown>).NODE_ENV = "production";
    (ambiente as Record<string, unknown>).EMAIL_PROVIDER = "resend";
    (ambiente as Record<string, unknown>).RESEND_API_KEY = "test-resend-key";
    definirClienteResendParaTestes(async () => { throw new TypeError("network failure"); });

    const resultado = await enviarEmailVerificacao({ destinatario: "pessoa@example.com", nome: "Pessoa", codigo: "123456" });
    expect(resultado.sucesso).toBe(false);
    expect(resultado.status).toBe("INCERTO");
    expect(resultado.motivo).toBe("RESEND_SEM_CONFIRMACAO");
  });

  it("uses interceptors instead of transports in tests", async () => {
    const intercepted = vi.fn(async () => ({ sucesso: true, status: "ENVIADO" as const }));
    definirInterceptadorEmailTeste(intercepted);
    const resultado = await enviarEmailVerificacao({ destinatario: "pessoa@example.com", nome: "Pessoa", codigo: "123456" });
    expect(resultado.sucesso).toBe(true);
    expect(intercepted).toHaveBeenCalledOnce();
  });
});
