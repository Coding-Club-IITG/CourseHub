const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "coursehub-backend",
      cwd: path.join(__dirname, "server"),
      script: "node",
      args: ["index.js"],
      interpreter: "none",
      instances: 1,
      exec_mode: "fork",
      env: { NODE_ENV: "production" },
      wait_ready: true,
      listen_timeout: 35000,
      kill_timeout: 10000,
      restart_delay: 3000,
    },
  ],
};
