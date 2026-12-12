// Gera vercel.json com um cron diário por horário de lembrete (horário de Brasília, UTC-3).
// Todos usam o mesmo caminho; a rota descobre o horário pelo cabeçalho x-vercel-cron-schedule.
// Uso: node scripts/gen-crons.mjs
import { writeFileSync } from "node:fs";
const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const crons = HOURS.map((h) => ({ path: "/api/cron/daily", schedule: `0 ${(h + 3) % 24} * * *` }));
writeFileSync(new URL("../vercel.json", import.meta.url), JSON.stringify({ crons }, null, 2) + "\n");
console.log(`${crons.length} crons`);
