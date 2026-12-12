import meses from "../../config/meses.json" with { type: "json" };
import { criarApi, ErroHttp, SEGURANCA } from "../../src/server/api.js";
import { criarEscala } from "../../src/server/escala.js";
import { conectarSupabase } from "../../src/server/supabase.js";

const escalaPadrao = criarEscala({ meses });
const METODOS_SEGUROS = ["GET", "HEAD", "OPTIONS"];
const LIMITE_CORPO = 100_000;

async function lerCorpo(request, url) {
  if (METODOS_SEGUROS.includes(request.method)) return {};
  const origem = request.headers.get("Origin");
  if (origem && origem !== url.origin) throw new ErroHttp(403, "Origem não permitida");
  if (!request.body) return {};

  const leitor = request.body.getReader();
  const decoder = new TextDecoder();
  let tamanho = 0;
  let texto = "";
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      tamanho += value.byteLength;
      if (tamanho > LIMITE_CORPO) {
        await leitor.cancel();
        throw new ErroHttp(413, "Pedido grande demais");
      }
      texto += decoder.decode(value, { stream: true });
    }
  } finally {
    leitor.releaseLock();
  }
  texto += decoder.decode();
  if (!texto) return {};
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    throw new ErroHttp(415, "Envie JSON");
  }
  try {
    const dados = JSON.parse(texto);
    if (dados && typeof dados === "object" && !Array.isArray(dados)) return dados;
  } catch { /* devolve o mesmo erro para qualquer corpo inválido */ }
  throw new ErroHttp(400, "JSON inválido");
}

export function criarFuncaoPages({ escala = escalaPadrao, buscar = fetch } = {}) {
  return async ({ request, env }) => {
    const headers = { ...SEGURANCA, "Cache-Control": "no-store" };
    try {
      const url = new URL(request.url);
      const corpo = await lerCorpo(request, url);
      const api = criarApi({ escala, ...conectarSupabase(env, buscar) });
      const r = await api({ metodo: request.method, url, corpo, cookieRecebido: request.headers.get("Cookie") ?? "" });
      return Response.json(r.json, { status: r.status ?? 200, headers: { ...headers, ...r.cabecalhos } });
    } catch (erro) {
      const status = erro instanceof ErroHttp ? erro.status : 500;
      if (status === 500) console.error("Falha na API de escala", erro.name);
      return Response.json({ erro: status === 500 ? "Erro interno" : erro.message }, { status, headers });
    }
  };
}

export const onRequest = criarFuncaoPages();
