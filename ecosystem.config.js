const path = require("node:path");

const server = {
  cwd: path.join(__dirname, "server"),
  script: "pm2.js",
  wait_ready: true,
  listen_timeout: 35000,
  restart_delay: 3000,
};

module.exports = {
  apps: [
    {
      ...server,
      name: "coursehub-backend",
      instances: 4,
      exec_mode: "cluster",
      env: { NODE_ENV: "production", COURSEHUB_ROLE: "api" },
      // Allow foreground uploads to finish during a rolling reload
      kill_timeout: 300000,
    },
    {
      ...server,
      name: "coursehub-jobs",
      instances: 1,
      exec_mode: "fork",
      env: { NODE_ENV: "production", COURSEHUB_ROLE: "jobs" },
      kill_timeout: 75000,
    },
  ],
};
