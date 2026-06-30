import { createCliRenderer, Box, Text, type CliRenderer, t, fg, bold, type StyledText } from "@opentui/core";
import { APP_CONFIG } from "../../config/app.config";
import type { ProcessMetrics, SystemStats, OptimizationIncident } from "../types/process.types";
import * as os from "node:os";

let renderer: CliRenderer;

/**
 * Helper utility to get structured filled/empty blocks for progress bars.
 */
function getProgressBarStr(value: number, max: number, length: number = 15): { filled: string; empty: string } {
  const percent = Math.min(100, Math.max(0, (value / max) * 100));
  const filledLength = Math.round((percent / 100) * length);
  const emptyLength = length - filledLength;
  return {
    filled: "█".repeat(filledLength),
    empty: "░".repeat(emptyLength)
  };
}

/**
 * Formats a single table row with precise column alignment, coloring, and truncation.
 */
function formatRowStyled(
  pid: string,
  name: string,
  cpu: string,
  mem: string,
  prio: string,
  path: string,
  widths: { pid: number; name: number; cpu: number; mem: number; prio: number; path: number },
  colors: { pid: string; name: string; cpu: string; mem: string; prio: string; path: string },
  useBold: boolean = false,
  gap: number = 2
): StyledText {
  const gapStr = " ".repeat(gap);
  
  const pidStr = pid.substring(0, widths.pid).padEnd(widths.pid);
  const nameStr = name.length > widths.name 
    ? name.substring(0, widths.name - 3) + "..." 
    : name.padEnd(widths.name);
  const cpuStr = cpu.padStart(widths.cpu);
  const memStr = mem.padStart(widths.mem);
  const prioStr = prio.substring(0, widths.prio).padEnd(widths.prio);
  
  // Truncate path with middle ellipsis
  let pathStr = path;
  if (path.length > widths.path) {
    if (widths.path > 5) {
      const half = Math.floor((widths.path - 3) / 2);
      pathStr = path.substring(0, half) + "..." + path.substring(path.length - (widths.path - half - 3));
    } else {
      pathStr = path.substring(0, widths.path);
    }
  }
  pathStr = pathStr.padEnd(widths.path);

  if (useBold) {
    return t`${bold(fg(colors.pid)(pidStr))}${gapStr}${bold(fg(colors.name)(nameStr))}${gapStr}${bold(fg(colors.cpu)(cpuStr))}${gapStr}${bold(fg(colors.mem)(memStr))}${gapStr}${bold(fg(colors.prio)(prioStr))}${gapStr}${bold(fg(colors.path)(pathStr))}`;
  } else {
    return t`${fg(colors.pid)(pidStr)}${gapStr}${fg(colors.name)(nameStr)}${gapStr}${fg(colors.cpu)(cpuStr)}${gapStr}${fg(colors.mem)(memStr)}${gapStr}${fg(colors.prio)(prioStr)}${gapStr}${fg(colors.path)(pathStr)}`;
  }
}

/**
 * Initializes the OpenTUI CliRenderer and constructs the visual component tree.
 */
export async function initDashboard(): Promise<void> {
  renderer = await createCliRenderer({
    exitOnCtrlC: true,
  });

  const rootBox = Box(
    {
      width: "100%",
      height: "100%",
      padding: 1,
      flexDirection: "column",
      gap: 1,
    },
    
    // 1. Title Banner
    Box(
      {
        width: "100%",
        borderStyle: "rounded",
        paddingX: 2,
        paddingY: 0,
        borderColor: "#7c3aed",
        title: " ⚡ ANTIGRAVITY OPTIMIZER DAEMON ⚡ ",
        titleColor: "#a78bfa",
        titleAlignment: "center",
      }
    ),

    // 2. System status telemetry
    Box(
      {
        width: "100%",
        borderStyle: "rounded",
        padding: 1,
        borderColor: "#0ea5e9",
        title: " SYSTEM TELEMETRY ",
        titleColor: "#38bdf8",
      },
      Text({
        id: "stats-text",
        content: "Initializing telemetry...",
      })
    ),

    // 3. Monitored Processes Table
    Box(
      {
        id: "table-container",
        width: "100%",
        borderStyle: "rounded",
        padding: 1,
        borderColor: "#10b981",
        title: " MONITORED TARGETS ",
        titleColor: "#34d399",
        flexDirection: "column",
        gap: 0,
      }
    ),

    // 4. Incident Logs
    Box(
      {
        id: "incidents-container",
        width: "100%",
        flexGrow: 1,
        borderStyle: "rounded",
        padding: 1,
        borderColor: "#f59e0b",
        title: " OPTIMIZATION EVENTS (LATEST 10) ",
        titleColor: "#fbbf24",
        flexDirection: "column",
        gap: 0,
      }
    ),

    // 5. Control footer
    Box(
      {
        width: "100%",
        paddingX: 1,
        flexDirection: "row",
        justifyContent: "space-between",
      },
      Text({
        content: t`${fg("#ef4444")("Ctrl+C")} ${fg("#6b7280")("to Terminate Daemon")}`,
      }),
      Text({
        content: t`${fg("#6b7280")("Poll Interval:")} ${fg("#fbbf24")(`${APP_CONFIG.POLL_INTERVAL_MS / 1000}s`)}`,
      })
    )
  );

  renderer.root.add(rootBox);
  
  // Start the OpenTUI rendering frame loop
  renderer.start();
}

/**
 * Destroys the dashboard and restores terminal settings.
 */
export function destroyDashboard(): void {
  if (renderer) {
    renderer.destroy();
  }
}

/**
 * Renders stats and process telemetry onto OpenTUI components in real-time.
 */
export function renderDashboard(
  stats: SystemStats,
  processes: ProcessMetrics[],
  incidents: OptimizationIncident[]
): void {
  if (!renderer) return;

  const formatTime = (d: Date) => d.toLocaleTimeString();
  const memLimitMb = APP_CONFIG.MEMORY_THRESHOLD_MB;
  
  // 1. Update system status component with a stunning 2-column layout + progress bars
  const cpuPercent = stats.systemTotalCpuPercent;
  const cpuBar = getProgressBarStr(cpuPercent, 100, 15);
  const cpuValStr = cpuPercent.toFixed(1) + "%";
  
  const memTotalMb = os.totalmem() / (1024 * 1024);
  const memPercent = (stats.systemTotalMemoryUsageMb / memTotalMb) * 100;
  const memBar = getProgressBarStr(memPercent, 100, 15);
  
  const memUsedGb = (stats.systemTotalMemoryUsageMb / 1024).toFixed(2);
  const memTotalGb = (memTotalMb / 1024).toFixed(2);
  const memValStr = `${memUsedGb} GB / ${memTotalGb} GB (${memPercent.toFixed(1)}%)`;

  const cpuPart1 = `CPU Load:   [${cpuBar.filled}${cpuBar.empty}] ${cpuValStr}`;
  const memPart1 = `Memory:     [${memBar.filled}${memBar.empty}] ${memValStr}`;
  const procPart1 = `Processes:  ${stats.totalProcessesCount} total`;

  const padCol = 52;
  const cpuPadding = " ".repeat(Math.max(2, padCol - cpuPart1.length));
  const memPadding = " ".repeat(Math.max(2, padCol - memPart1.length));
  const procPadding = " ".repeat(Math.max(2, padCol - procPart1.length));

  const statusColor = stats.monitoredProcessesCount > 0 ? "#10b981" : "#9ca3af";
  const statusTextStr = stats.monitoredProcessesCount > 0 ? "OPTIMIZING" : "IDLE";

  const statusStr = t`  ${fg("#9ca3af")("CPU Load:")}   [${fg("#10b981")(cpuBar.filled)}${fg("#374151")(cpuBar.empty)}] ${bold(cpuValStr)}${cpuPadding}${fg("#9ca3af")("Target Process:")}  ${bold(fg("#a78bfa")(APP_CONFIG.TARGET_PROCESS))}
  ${fg("#9ca3af")("Memory:")}     [${fg("#3b82f6")(memBar.filled)}${fg("#374151")(memBar.empty)}] ${bold(memUsedGb + " GB")} / ${memTotalGb} GB (${memPercent.toFixed(1)}%)${memPadding}${fg("#9ca3af")("Monitored:")}       ${bold(stats.monitoredProcessesCount.toString())} active
  ${fg("#9ca3af")("Processes:")}  ${stats.totalProcessesCount.toString()} total${procPadding}${fg("#9ca3af")("Limit / Status:")}  ${bold(fg("#f59e0b")(memLimitMb + " MB"))} / ${bold(fg(statusColor)(statusTextStr))}`;

  const statsText = renderer.root.findDescendantById("stats-text");
  if (statsText && "content" in statsText) {
    statsText.content = statusStr;
  }

  // 2. Update table container children
  const tableContainer = renderer.root.findDescendantById("table-container");
  if (tableContainer) {
    clearContainer(tableContainer);

    const termWidth = renderer.width || 80;
    const innerWidth = Math.max(60, termWidth - 4);
    
    // Column widths
    const widths = {
      pid: 7,
      name: 15,
      cpu: 8,
      mem: 10,
      prio: 13,
      path: Math.max(15, innerWidth - 63),
    };
    const gap = 2;

    const headerColors = {
      pid: "#9ca3af",
      name: "#9ca3af",
      cpu: "#9ca3af",
      mem: "#9ca3af",
      prio: "#9ca3af",
      path: "#9ca3af"
    };

    // Header row
    tableContainer.add(
      Text({
        content: formatRowStyled(
          "PID",
          "NAME",
          "CPU %",
          "MEM (MB)",
          "PRIORITY",
          "PATH",
          widths,
          headerColors,
          true,
          gap
        ),
      })
    );
    
    tableContainer.add(
      Text({
        content: "─".repeat(innerWidth),
        fg: "#374151",
      })
    );

    if (processes.length === 0) {
      tableContainer.add(
        Text({
          content: `No active processes matching "${APP_CONFIG.TARGET_PROCESS}" were found.`,
          fg: "#6b7280",
        })
      );
    } else {
      for (const proc of processes) {
        const pidStr = proc.pid.toString();
        const nameStr = proc.name;
        const cpuStr = `${proc.cpuPercent.toFixed(1)}%`;
        const memStr = `${proc.rssMb} MB`;
        const prioStr = proc.priority;
        const pathStr = proc.path;

        let rowColor = "#f3f4f6"; // Soft white
        let cpuColor = "#10b981"; // Emerald green
        let memColor = "#3b82f6"; // Blue
        let prioColor = "#6366f1"; // Indigo

        // If the process is consuming a lot of memory, highlight it!
        if (proc.rssMb > memLimitMb * 0.8) {
          rowColor = "#fbbf24"; // Warning yellow/amber
          memColor = "#f87171"; // Danger red
        }

        // Color-code priority
        const prioLower = proc.priority.toLowerCase();
        if (prioLower.includes("high") || prioLower.includes("realtime")) {
          prioColor = "#ef4444"; // Red
        } else if (prioLower.includes("below") || prioLower.includes("idle") || prioLower.includes("low")) {
          prioColor = "#34d399"; // Light green
        }

        const colors = {
          pid: "#6b7280",
          name: rowColor,
          cpu: cpuColor,
          mem: memColor,
          prio: prioColor,
          path: "#4b5563" // Muted path
        };

        const rowStyled = formatRowStyled(
          pidStr,
          nameStr,
          cpuStr,
          memStr,
          prioStr,
          pathStr,
          widths,
          colors,
          false,
          gap
        );
        
        tableContainer.add(
          Text({
            content: rowStyled,
          })
        );
      }
    }
  }

  // 3. Update incidents container children with color-coding
  const incidentsContainer = renderer.root.findDescendantById("incidents-container");
  if (incidentsContainer) {
    clearContainer(incidentsContainer);

    if (incidents.length === 0) {
      incidentsContainer.add(
        Text({
          content: "No optimization actions or errors logged yet.",
          fg: "#6b7280",
        })
      );
    } else {
      const visibleIncidents = incidents.slice(0, 10);
      for (const inc of visibleIncidents) {
        const incTime = inc.timestamp.toLocaleTimeString();
        let typeLabel = "";
        let typeColor = "#9ca3af";

        if (inc.type === "MEMORY_TERMINATED") {
          typeColor = "#ef4444";
          typeLabel = "TERMINATED";
        } else if (inc.type === "PRIORITY_LOWERED") {
          typeColor = "#10b981";
          typeLabel = "OPTIMIZED";
        } else if (inc.type === "ERROR") {
          typeColor = "#f59e0b";
          typeLabel = "WARNING";
        }

        const formattedTime = `[${incTime}]`;
        const formattedType = `[${typeLabel}]`.padEnd(14);
        const pidStr = `(PID ${inc.pid})`.padEnd(12);

        const logStyled = t`${fg("#6b7280")(formattedTime)} ${bold(fg(typeColor)(formattedType))} ${fg("#9ca3af")(pidStr)} ${fg("#e5e7eb")(inc.details)}`;

        incidentsContainer.add(
          Text({
            content: logStyled,
          })
        );
      }
    }
  }

  // Trigger OpenTUI render
  renderer.requestRender();
}

/**
 * Helper utility to remove all children from an instantiated OpenTUI container.
 */
function clearContainer(container: any): void {
  if (!container) return;
  const children = container.getChildren();
  if (children && Array.isArray(children)) {
    for (const child of children) {
      container.remove(child.id);
    }
  }
}
