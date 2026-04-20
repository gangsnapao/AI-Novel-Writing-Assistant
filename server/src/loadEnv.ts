import path from "node:path";
import { config as loadDotenv } from "dotenv";

// Always resolve the server env file relative to the server package,
// regardless of whether the process is started from the repo root or server/.
loadDotenv({
  path: path.resolve(__dirname, "..", ".env"),
  override: true,
});
