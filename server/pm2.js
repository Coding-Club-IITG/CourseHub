import { run } from "./index.js";

// PM2 imports ES modules through its own entry point
run(process.env.COURSEHUB_ROLE ?? "");
