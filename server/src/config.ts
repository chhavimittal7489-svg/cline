// Central place for reading environment variables, with safe defaults for local testing.
function num(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  port: num("PORT", 3000),
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? "http://localhost:3000",
  notifyProvider: process.env.NOTIFY_PROVIDER ?? "console",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  telegramBotUsername: (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, ""),
  // Only ONE server may poll a bot for contact linking. false = send alerts only, don't poll.
  telegramPolling: process.env.TELEGRAM_POLLING !== "false",
  heartbeatTimeoutSeconds: num("HEARTBEAT_TIMEOUT_SECONDS", 45),
  escalationWaitSeconds: num("ESCALATION_WAIT_SECONDS", 300),
  // Escalation agent (Cline SDK). "cline" bills the team's Cline credits via CLINE_API_KEY.
  agentProvider: process.env.AGENT_PROVIDER ?? "cline",
  agentModel: process.env.AGENT_MODEL ?? "anthropic/claude-haiku-5.5",
  clineApiKey: process.env.CLINE_API_KEY ?? "",
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",
  // Times in alert messages are shown in Indian Standard Time (demo is in Guwahati).
  timeZone: "Asia/Kolkata",
};
