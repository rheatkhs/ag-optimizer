import { APP_CONFIG } from "../../config/app.config";
import type { ProcessMetrics, SystemStats, OptimizationIncident } from "../types/process.types";
import { ProcessService } from "../services/process.service";
import { OsService } from "../services/os.service";

/**
 * Controller to manage the daemon loop, monitor thresholds,
 * perform priority optimization, and handle memory protection.
 */
export class MonitorController {
  private intervalId: Timer | null = null;
  private incidents: OptimizationIncident[] = [];
  private onUpdate: (stats: SystemStats, processes: ProcessMetrics[], incidents: OptimizationIncident[]) => void;

  constructor(onUpdate: (stats: SystemStats, processes: ProcessMetrics[], incidents: OptimizationIncident[]) => void) {
    this.onUpdate = onUpdate;
  }

  /**
   * Starts the polling loop.
   */
  public start(): void {
    if (this.intervalId) return;

    // Run first tick immediately, then set interval
    this.tick();
    this.intervalId = setInterval(() => this.tick(), APP_CONFIG.POLL_INTERVAL_MS);
  }

  /**
   * Stops the polling loop.
   */
  public stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * The active polling tick logic.
   * Uses error-boundaries to prevent any platform errors from halting the daemon.
   */
  private async tick(): Promise<void> {
    let monitored: ProcessMetrics[] = [];
    
    try {
      // 1. Fetch active target processes
      monitored = await ProcessService.getMonitoredProcesses();

      // 2. Process optimization & validation
      for (const proc of monitored) {
        try {
          // Check A: Memory threshold protection (Aggressive Memory Leak Protection)
          if (proc.rssMb > APP_CONFIG.MEMORY_THRESHOLD_MB) {
            this.logIncident(
              proc.pid,
              proc.name,
              "MEMORY_TERMINATED",
              `Memory breached limit (${proc.rssMb}MB > ${APP_CONFIG.MEMORY_THRESHOLD_MB}MB). Process terminated.`
            );
            await OsService.killProcess(proc.pid);
            continue; // Skip priority adjustments since it's killed
          }

          // Check B: Optimize priority class (Lower to BelowNormal/Nice positive values)
          if (this.needsPriorityOptimization(proc.priority)) {
            await OsService.setBelowNormalPriority(proc.pid);
            this.logIncident(
              proc.pid,
              proc.name,
              "PRIORITY_LOWERED",
              `Scheduling priority lowered from '${proc.priority}' to Below Normal / Low Nice.`
            );
            proc.priority = OsService.isWindows() ? "BelowNormal" : "Low (Nice)";
          }
        } catch (error: any) {
          // Error-boundary for individual process optimization (e.g. Access Denied, process exited mid-flight)
          // ponytail: Log error incident but continue loops safely without crashing daemon.
          this.logIncident(
            proc.pid,
            proc.name,
            "ERROR",
            `Optimization failed: ${error?.message || "Access Denied"}`
          );
        }
      }
    } catch (globalError: any) {
      this.logIncident(
        0,
        "System",
        "ERROR",
        `Global loop error: ${globalError?.message || "Unknown error"}`
      );
    }

    // 3. Compile system stats and trigger UI dashboard update
    try {
      const { totalMb, usedMb } = OsService.getSystemMemory();
      const totalProc = await OsService.getSystemProcessCount();
      const systemCpu = OsService.getSystemCpuUsage();

      const stats: SystemStats = {
        totalProcessesCount: totalProc,
        monitoredProcessesCount: monitored.length,
        systemTotalMemoryUsageMb: usedMb,
        systemTotalCpuPercent: systemCpu,
        timestamp: new Date(),
      };

      this.onUpdate(stats, monitored, [...this.incidents]);
    } catch (statsError: any) {
      // Fallback update in case OS telemetry fails
      this.onUpdate(
        {
          totalProcessesCount: 0,
          monitoredProcessesCount: monitored.length,
          systemTotalMemoryUsageMb: 0,
          systemTotalCpuPercent: 0,
          timestamp: new Date(),
        },
        monitored,
        [...this.incidents]
      );
    }
  }

  /**
   * Determines if a process priority needs to be optimized (lowered).
   */
  private needsPriorityOptimization(priority: string): boolean {
    const p = priority.toLowerCase().trim();
    
    // Windows numeric fallback checking
    if (p === "32" || p === "32768" || p === "128" || p === "256") {
      return true;
    }
    if (p === "16384" || p === "64") {
      return false;
    }
    
    // Windows priority classes to optimize
    if (p.includes("belownormal") || p.includes("idle") || p.includes("low")) {
      return false;
    }
    
    if (p.includes("normal") || p.includes("abovenormal") || p.includes("high") || p.includes("realtime")) {
      return true;
    }

    // Unix nice checking: if numeric nice is <= 0, it needs optimization
    const match = priority.match(/nice:\s*(-?\d+)/i);
    if (match) {
      const niceVal = parseInt(match[1], 10);
      return niceVal <= 0;
    }

    return false;
  }

  /**
   * Appends an event to the incident log (capped to last 15 incidents).
   */
  private logIncident(pid: number, name: string, type: "PRIORITY_LOWERED" | "MEMORY_TERMINATED" | "ERROR", details: string): void {
    const incident: OptimizationIncident = {
      timestamp: new Date(),
      pid,
      name,
      type,
      details,
    };
    
    this.incidents.unshift(incident); // Newest first
    if (this.incidents.length > 15) {
      this.incidents.pop(); // Cap history to prevent memory leak
    }
  }
}
