export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}
export const unauthorized = (m = "Faça login para continuar.") => new AppError(401, "unauthorized", m);
export const forbidden = (m = "Você não tem permissão para acessar este recurso.") => new AppError(403, "forbidden", m);
