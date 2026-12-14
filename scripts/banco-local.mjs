// Banco Postgres de TESTE no próprio computador (PGlite), sem instalar nada.
// Uso: npm run banco:local  (deixe rodando) e, no .env:
//   DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable"
//   DIRECT_URL="postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable"
// Os dados ficam na pasta .banco-local (fora do Git). Apague a pasta para começar do zero.

import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const db = await PGlite.create("./.banco-local");
const servidor = new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1" });
await servidor.start();
console.log("Banco local de teste rodando em 127.0.0.1:5433 (Ctrl+C para parar)");

process.on("SIGINT", async () => {
  await servidor.stop();
  await db.close();
  process.exit(0);
});
