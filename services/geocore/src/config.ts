function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") return fallback;
  return value;
}

export const config = {
  host: envOr("HOST", "127.0.0.1"),
  port: Number(envOr("PORT", "8787")),
  logLevel: envOr("LOG_LEVEL", "info"),
};
