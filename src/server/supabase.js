import { ErroHttp } from "./api.js";

const COOKIE = "__Host-escala-sessao";
const tokenFormato = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const cookie = (valor, duracao) => `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${duracao}`;

function obterToken(cabecalho = "") {
  const valor = cabecalho.split(";").map(parte => parte.trim()).find(parte => parte.startsWith(COOKIE + "="));
  const token = valor?.slice(COOKIE.length + 1);
  return tokenFormato.test(token ?? "") ? token : null;
}

export function conectarSupabase({ SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY }, buscar = fetch) {
  const url = URL.canParse(SUPABASE_URL) ? new URL(SUPABASE_URL) : null;
  const local = url?.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((!local && url?.protocol !== "https:") || url.pathname !== "/" || url.username || url.password || url.search || url.hash
      || !SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
    throw new ErroHttp(503, "Integração com o Supabase não configurada.");
  }

  async function requisitar(caminho, { token, dados } = {}) {
    const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, Accept: "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    if (dados !== undefined) headers["Content-Type"] = "application/json";
    const resposta = await buscar(new URL(caminho, url), {
      method: dados === undefined ? "GET" : "POST",
      headers,
      body: dados === undefined ? undefined : JSON.stringify(dados),
      // O Pages aceita "manual" mesmo sem a flag fetch_redirect_error.
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    }).catch(() => {
      throw new ErroHttp(503, "Não foi possível conectar ao banco. Tente novamente.");
    });
    if (resposta.status >= 300 && resposta.status < 400) {
      throw new ErroHttp(503, "O Supabase redirecionou a consulta. Confira a URL do projeto.");
    }
    const json = await resposta.json().catch(() => null);
    return { status: resposta.status, ok: resposta.ok, json };
  }

  function falhaSupabase({ status, json }) {
    if (status === 401 || status === 403 || json?.code === "42501") {
      throw new ErroHttp(401, "Sessão inválida. Entre de novo para continuar.");
    }
    if (status === 429) throw new ErroHttp(429, "Muitas tentativas. Aguarde e tente de novo.");
    throw new ErroHttp(503, "Não foi possível acessar os dados. Tente novamente.");
  }

  async function buscarAdministrador(token) {
    const resposta = await requisitar("/rest/v1/rpc/escala_admin_atual", { token });
    if (resposta.status === 401 || resposta.status === 403) return null;
    if (!resposta.ok || !Array.isArray(resposta.json)) falhaSupabase(resposta);
    const usuario = resposta.json[0];
    return usuario ? { ...usuario, token } : null;
  }

  const sessao = {
    async entrar(email, senha) {
      const resposta = await requisitar("/auth/v1/token?grant_type=password", { dados: { email, password: senha } });
      if ([400, 401, 403, 422].includes(resposta.status) && resposta.json?.code !== "invalid_api_key") {
        throw new ErroHttp(401, "E-mail ou senha incorretos");
      }
      if (!resposta.ok) falhaSupabase(resposta);
      const { access_token: token, expires_in: duracao } = resposta.json ?? {};
      if (!tokenFormato.test(token ?? "") || !Number.isSafeInteger(duracao) || duracao < 1) falhaSupabase(resposta);

      const usuario = await buscarAdministrador(token);
      if (!usuario) throw new ErroHttp(401, "Conta sem acesso administrativo.");
      return { usuario, cookie: cookie(token, duracao) };
    },
    autenticar(cabecalho) {
      const token = obterToken(cabecalho);
      return token ? buscarAdministrador(token) : null;
    },
    async sair(cabecalho) {
      const token = obterToken(cabecalho);
      if (token) await requisitar("/auth/v1/logout?scope=local", { token, dados: {} }).catch(() => {});
      return cookie("", 0);
    }
  };

  function presencas({ token }) {
    async function listar(filtros) {
      const registros = [];
      const limite = 200;
      let pagina;
      do {
        const query = new URLSearchParams({ ...filtros, limit: String(limite), offset: String(registros.length) });
        const resposta = await requisitar("/rest/v1/escala_presencas?" + query, { token });
        if (!resposta.ok || !Array.isArray(resposta.json)) falhaSupabase(resposta);
        pagina = resposta.json;
        registros.push(...pagina);
      } while (pagina.length === limite);
      return registros;
    }

    async function marcarLote(itens) {
      const resposta = await requisitar("/rest/v1/rpc/escala_marcar_presencas", {
        token, dados: { p_data: itens[0].data, p_itens: itens }
      });
      if (!resposta.ok) falhaSupabase(resposta);
    }

    return {
      doDia: data => listar({ select: "funcionario,situacao,obs,marcado_em", data: "eq." + data, order: "funcionario.asc" }),
      doIntervalo: (inicio, fim) => listar({ select: "data,funcionario,situacao,obs", and: `(data.gte.${inicio},data.lt.${fim})`, order: "data.desc,funcionario.asc" }),
      marcar: item => marcarLote([item]),
      marcarLote
    };
  }

  async function consultarPublicacoes(filtros) {
    const query = new URLSearchParams(filtros);
    const resposta = await requisitar("/rest/v1/escala_publicacoes?" + query);
    if (!resposta.ok || !Array.isArray(resposta.json)) {
      throw new ErroHttp(503, "Não foi possível consultar as escalas publicadas.");
    }
    return resposta.json;
  }

  const publicacoes = {
    async listar() {
      const registros = await consultarPublicacoes({ select: "mes", order: "mes.asc" });
      return registros.map(r => r.mes);
    },
    ler(ids) {
      return consultarPublicacoes({ select: "mes,dados,versao,atualizado_em", mes: `in.(${ids.join(",")})` });
    },
    async publicar(mes, dados, versao, { token }) {
      const resposta = await requisitar("/rest/v1/rpc/escala_publicar", {
        token, dados: { p_mes: mes, p_dados: dados, p_versao: versao }
      });
      if (!resposta.ok || typeof resposta.json !== "boolean") falhaSupabase(resposta);
      return resposta.json;
    }
  };
  return { sessao, presencas, publicacoes };
}
