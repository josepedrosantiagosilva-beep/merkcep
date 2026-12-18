import { SORTS, type SearchParams, type Sort } from "../repositories/search";
import { parseBRL } from "@/lib/money";

type Get = (k: string) => string | undefined;
const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

/** Converte parâmetros de URL (preço em reais) em filtros de busca validados. */
export function parseSearch(get: Get): SearchParams {
  const money = (v?: string) => (v ? parseBRL(v) ?? undefined : undefined);
  const ordem = get("ordem") as Sort | undefined;
  return {
    q: get("q")?.slice(0, 100), categoria: get("categoria"), marca: get("marca"), loja: get("loja"),
    min: money(get("min")), max: money(get("max")),
    condicao: ["novo", "usado", "recondicionado"].includes(get("condicao") ?? "") ? get("condicao") : undefined,
    disponivel: get("disponivel") === "1", freteGratis: get("frete") === "gratis", prazoMax: num(get("prazo")),
    avaliacaoMin: [1, 2, 3, 4].includes(Number(get("avaliacao"))) ? Number(get("avaliacao")) : undefined,
    ordem: ordem && SORTS.includes(ordem) ? ordem : undefined, pagina: num(get("pagina")),
  };
}
