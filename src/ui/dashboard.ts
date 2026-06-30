import { APP_CONFIG } from "../../config/app.config";
import type { ProcessMetrics, SystemStats, OptimizationIncident } from "../types/process.types";

/**
 * Renders a highly-structured, flicker-free terminal dashboard.
 * Uses custom 24-bit ANSI colors and clean box-drawing layout panels.
 */
export function renderDashboard(
  stats: SystemStats,
  processes: ProcessMetrics[],
  incidents: OptimizationIncident[]
): void {
  const theme = APP_CONFIG.ANSI_THEME;

  // Compile the entire layout frame into a single string to prevent terminal flickering
  let frame = "";

  // Clear screen and home cursor
  frame += "\x1b[2J\x1b[H";

  // 1. Header block
  frame += `${theme.BG_HEADER}${theme.BOLD}${theme.PRIMARY}┌${"─".repeat(88)}┐${theme.RESET}\n`;
  frame += `${theme.BG_HEADER}${theme.BOLD}${theme.PRIMARY}│${" ".repeat(25)}ANTIGRAVITY DAEMON PROCESS OPTIMIZER${" ".repeat(27)}│${theme.RESET}\n`;
  frame += `${theme.BG_HEADER}${theme.BOLD}${theme.PRIMARY}└${"─".repeat(88)}┘${theme.RESET}\n\n`;

  // 2. System status panel
  const formatTime = (d: Date) => d.toLocaleTimeString();
  const cpuColor = stats.systemTotalCpuPercent > 80 ? theme.DANGER : stats.systemTotalCpuPercent > 50 ? theme.WARNING : theme.SUCCESS;
  const memLimitMb = APP_CONFIG.MEMORY_THRESHOLD_MB;

  frame += `${theme.BOLD}${theme.INFO}● SYSTEM TELEMETRY${theme.RESET}\n`;
  frame += `  Time: ${theme.TEXT_LIGHT}${formatTime(stats.timestamp)}${theme.RESET}`;
  frame += ` | Active Processes: ${theme.TEXT_LIGHT}${stats.totalProcessesCount}${theme.RESET}`;
  frame += ` | CPU Load: ${cpuColor}${stats.systemTotalCpuPercent}%${theme.RESET}`;
  frame += ` | System Memory: ${theme.TEXT_LIGHT}${stats.systemTotalMemoryUsageMb} MB${theme.RESET}\n`;
  
  frame += `  Target Match: ${theme.PRIMARY}${APP_CONFIG.TARGET_PROCESS}${theme.RESET}`;
  frame += ` | Monitored processes: ${theme.TEXT_LIGHT}${stats.monitoredProcessesCount}${theme.RESET}`;
  frame += ` | Memory Threshold: ${theme.WARNING}${memLimitMb} MB${theme.RESET}`;
  frame += ` | Target Priority: ${theme.SUCCESS}Below Normal${theme.RESET}\n\n`;

  // 3. Monitored processes table
  frame += `${theme.BOLD}${theme.INFO}● MONITORED TARGET PROCESSES${theme.RESET}\n`;
  frame += `┌───────┬────────────────────────┬──────────┬───────────┬──────────────┬───────────────────────────────────┐\n`;
  frame += `│ ${theme.BOLD}PID${theme.RESET}   │ ${theme.BOLD}NAME${theme.RESET}                   │ ${theme.BOLD}CPU %${theme.RESET}    │ ${theme.BOLD}MEM (MB)${theme.RESET}  │ ${theme.BOLD}PRIORITY${theme.RESET}     │ ${theme.BOLD}PATH / COMMANDLINE${theme.RESET}                │\n`;
  frame += `├───────┼────────────────────────┼──────────┼───────────┼──────────────┼───────────────────────────────────┤\n`;

  if (processes.length === 0) {
    frame += `│ ${theme.TEXT_MUTED}No active processes matching "${APP_CONFIG.TARGET_PROCESS}" were found.${" ".repeat(32)}│\n`;
  } else {
    for (const proc of processes) {
      const pidCol = formatColumn(proc.pid.toString(), 7, theme.TEXT_LIGHT);
      const nameCol = formatColumn(proc.name, 24, theme.TEXT_LIGHT);
      
      const cpuColor = proc.cpuPercent > 50 ? theme.WARNING : theme.TEXT_LIGHT;
      const cpuCol = formatColumn(`${proc.cpuPercent.toFixed(1)}%`, 10, cpuColor, "right");
      
      const memColor = proc.rssMb > memLimitMb * 0.8 ? theme.WARNING : theme.SUCCESS;
      const memCol = formatColumn(`${proc.rssMb} MB`, 11, memColor, "right");

      const prioColor = proc.priority.includes("Low") || proc.priority.includes("Below") ? theme.SUCCESS : theme.WARNING;
      const prioCol = formatColumn(proc.priority, 14, prioColor);
      
      const pathCol = formatColumn(proc.path, 35, theme.TEXT_MUTED);

      frame += `│${pidCol}│${nameCol}│${cpuCol}│${memCol}│${prioCol}│${pathCol}│\n`;
    }
  }
  frame += `└───────┴────────────────────────┴──────────┴───────────┴──────────────┴───────────────────────────────────┘\n\n`;

  // 4. Incident logs panel
  frame += `${theme.BOLD}${theme.INFO}● RECENT OPTIMIZATION EVENTS (LATEST 15)${theme.RESET}\n`;
  frame += `┌${"─".repeat(88)}┐\n`;

  if (incidents.length === 0) {
    frame += `│ ${theme.TEXT_MUTED}No optimization actions or errors logged yet.${" ".repeat(43)}│\n`;
  } else {
    for (const inc of incidents) {
      const incTime = inc.timestamp.toLocaleTimeString();
      let typeLabel = `[${inc.type}]`;
      let typeColor: string = theme.TEXT_MUTED;

      if (inc.type === "MEMORY_TERMINATED") {
        typeColor = theme.DANGER;
        typeLabel = "[TERMINATED]";
      } else if (inc.type === "PRIORITY_LOWERED") {
        typeColor = theme.SUCCESS;
        typeLabel = "[OPTIMIZED ]";
      } else if (inc.type === "ERROR") {
        typeColor = theme.WARNING;
        typeLabel = "[WARNING   ]";
      }

      const logHeader = `${theme.TEXT_MUTED}[${incTime}]${theme.RESET} ${typeColor}${typeLabel.padEnd(12)}${theme.RESET}`;
      const pidLabel = inc.pid ? `(PID ${inc.pid})` : "";
      const rawMsg = `${pidLabel} ${inc.details}`;
      
      // Pad and slice log lines to fit clean table width
      const maxMsgLength = 88 - 22; // 88 border length minus logHeader display width (approx)
      const msgStr = rawMsg.padEnd(maxMsgLength).substring(0, maxMsgLength);
      
      frame += `│ ${logHeader} ${theme.TEXT_LIGHT}${msgStr}${theme.RESET} │\n`;
    }
  }
  frame += `└${"─".repeat(88)}┘\n\n`;

  // 5. Control footer
  frame += ` ${theme.TEXT_MUTED}Press ${theme.BOLD}${theme.DANGER}Ctrl+C${theme.RESET}${theme.TEXT_MUTED} to safely terminate the daemon. Monitoring interval: ${theme.BOLD}${APP_CONFIG.POLL_INTERVAL_MS / 1000}s${theme.RESET}\n`;

  // Write compiled frame output to stdout
  process.stdout.write(frame);
}

/**
 * Utility to format table columns with safe length handling for ANSI escape colors.
 */
function formatColumn(
  text: string,
  width: number,
  colorCode?: string,
  alignment: "left" | "right" = "left"
): string {
  const innerWidth = width - 2; // Subtract border/padding spaces
  const rawText = text.length > innerWidth ? text.substring(0, innerWidth) : text;
  const padded = alignment === "left" ? rawText.padEnd(innerWidth) : rawText.padStart(innerWidth);
  
  if (colorCode) {
    // Wrap padded text in color escape codes to ensure length calculations are clean
    return ` ${colorCode}${padded}\x1b[0m `;
  }
  return ` ${padded} `;
}

