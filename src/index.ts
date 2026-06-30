import { MonitorController } from "./controllers/monitor.controller";
import { initDashboard, renderDashboard, destroyDashboard } from "./ui/dashboard";
import * as os from "node:os";

/**
 * Application Bootstrap Entry Point.
 * Handles OS verification, lifecycle signals, and global error logging.
 */
async function bootstrap() {
  const platform = os.platform();
  const supported = ["win32", "darwin", "linux"];

  if (!supported.includes(platform)) {
    console.error(`[FATAL] Unsupported platform: ${platform}. Only Windows, macOS, and Linux are supported.`);
    process.exit(1);
  }

  // Initialize the OpenTUI CliRenderer
  await initDashboard();

  // Initialize the daemon loop controller, directing status updates to our OpenTUI dashboard
  const controller = new MonitorController((stats, processes, incidents) => {
    renderDashboard(stats, processes, incidents);
  });

  // Graceful termination handler
  const terminate = () => {
    controller.stop();
    destroyDashboard();
    process.exit(0);
  };

  process.on("SIGINT", terminate);
  process.on("SIGTERM", terminate);

  // Global error boundary safety fallback
  process.on("uncaughtException", (err) => {
    destroyDashboard();
    console.error(`[UNCAUGHT EXCEPTION] ${err?.message || err}`);
    process.exit(1);
  });
  
  process.on("unhandledRejection", (reason) => {
    destroyDashboard();
    console.error(`[UNHANDLED REJECTION] ${reason}`);
    process.exit(1);
  });

  // Start the background monitoring loop
  controller.start();
}

bootstrap();
