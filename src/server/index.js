import { carregarConfig } from "./config.js";
import { criarApp } from "./app.js";

const config = carregarConfig();
const { servidor } = criarApp({ config });
servidor.listen(config.porta, () => console.log(`Escala do Posto em http://localhost:${config.porta}`));
