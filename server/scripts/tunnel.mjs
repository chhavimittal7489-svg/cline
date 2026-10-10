// Public HTTPS tunnel to this server's port (PORT from server/.env, default 3000).
// Usage: npm run tunnel   -> prints https://<random>.trycloudflare.com
import { spawn } from "node:child_process";

const port = process.env.PORT || "3000";
console.log(`Tunnel -> http://localhost:${port}`);
const child = spawn("cloudflared", ["tunnel", "--url", `http://localhost:${port}`], { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
