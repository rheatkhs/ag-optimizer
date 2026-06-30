import { MonitorController } from "./controllers/monitor.controller";
import { renderDashboard } from "./ui/dashboard";
import { APP_CONFIG } from "../config/app.config";
import os from "node:os";

/**
 * Application Bootstrap Entry Point.
 * Handles OS verification, lifecycle signals, and global error logging.
 */
function bootstrap() {
  const platform = os.platform();
  const supported = ["win32", "darwin", "linux"];

  if (!supported.includes(platform)) {
    console.error(`[FATAL] Unsupported platform: ${platform}. Only Windows, macOS, and Linux are supported.`);
    process.exit(1);
  }

  // Initialize the daemon loop controller, directing status frames to our dashboard renderer
  const controller = new MonitorController((stats, processes, incidents) => {
    renderDashboard(stats, processes, incidents);
  });

  // Graceful termination handler
  const terminate = () => {
    controller.stop();
    // Clear terminal screen and reset cursor position before exit
    process.stdout.write("\x1b[2J\x1b[H");
    console.log(`${APP_CONFIG.ANSI_THEME.SUCCESS}Antigravity Optimizer Daemon terminated gracefully. Good-bye!${APP_CONFIG.ANSI_THEME.RESET}`);
    process.exit(0);
  };

  process.on("SIGINT", terminate);
  process.on("SIGTERM", terminate);

  // Global error boundary safety fallback
  process.on("uncaughtException", (err) => {
    console.error(`[UNCAUGHT EXCEPTION] ${err?.message || err}`);
  });
  
  process.on("unhandledRejection", (reason) => {
    console.error(`[UNHANDLED REJECTION] ${reason}`);
  });

  // Start the background monitoring loop
  // ponytail: CLI window size is assumed to be >= 90 columns wide for tabular layout.
  controller.start();
}

bootstrap();
