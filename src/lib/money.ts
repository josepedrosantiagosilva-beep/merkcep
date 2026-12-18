/** Converte "1.234,56" ou "1234.56" em centavos inteiros. Retorna null se inválido. */
export function parseBRL(input: string): number | null {
  const s = input.trim().replace(/^R\$\s*/, "");
  if (!s) return null;
  let norm = s;
  if (s.includes(",")) norm = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(norm)) return null;
  const [int, dec = ""] = norm.split(".");
  return Number(int) * 100 + Number(dec.padEnd(2, "0"));
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
