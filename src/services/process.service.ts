import * as os from "node:os";
import { OsService } from "./os.service";
import type { ProcessMetrics } from "../types/process.types";
import { APP_CONFIG } from "../../config/app.config";

/**
 * Service responsible for fetching, parsing, and filtering process telemetry.
 */
export class ProcessService {
  // Map to cache past CPU times for Windows delta computation
  private static cpuCache = new Map<number, { cpuTime: number; timestamp: number }>();

  /**
   * Fetches target processes, parses details and filters out background tooling.
   */
  public static async getMonitoredProcesses(): Promise<ProcessMetrics[]> {
    try {
      const raw = await OsService.getRawProcessList(APP_CONFIG.TARGET_PROCESS);
      const list = OsService.isWindows() ? this.parseWindowsList(raw) : this.parseUnixList(raw);
      
      // Filter processes based on targeting & exclude criteria
      return list.filter((p) => this.isCoreTargetProcess(p));
    } catch (error) {
      // Return empty array on fetch failure to prevent daemon crash (error-boundary requirement)
      return [];
    }
  }

  /**
   * Filters out background binaries (e.g. language servers, lint servers, bun compilers).
   */
  private static isCoreTargetProcess(proc: ProcessMetrics): boolean {
    const excludes = [
      "lsp",
      "language",
      "server",
      "tsserver",
      "eslint",
      "telemetry",
      "copilot",
      "compiler",
      "helper"
    ];
    
    const nameLower = proc.name.toLowerCase();
    const pathLower = proc.path.toLowerCase();
    const cmdLower = proc.commandLine.toLowerCase();

    // Verify it matches target process name pattern
    const hasTargetPattern = 
      nameLower.includes(APP_CONFIG.TARGET_PROCESS.toLowerCase()) || 
      pathLower.includes(APP_CONFIG.TARGET_PROCESS.toLowerCase());
      
    if (!hasTargetPattern) return false;

    // Filter out exclusions
    for (const pattern of excludes) {
      if (nameLower.includes(pattern) || pathLower.includes(pattern) || cmdLower.includes(pattern)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Parses Windows PowerShell JSON output.
   */
  private static parseWindowsList(rawJson: string): ProcessMetrics[] {
    const trimmed = rawJson.trim();
    if (!trimmed || trimmed === "null") return [];

    try {
      let parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) {
        parsed = [parsed];
      }

      const numCores = os.cpus().length;
      const now = Date.now();

      return parsed.map((item: any) => {
        const pid = Number(item.Id);
        const name = String(item.ProcessName || "Unknown");
        const rssMb = Math.round((Number(item.WorkingSet64) || 0) / (1024 * 1024));
        const path = String(item.Path || "");
        
        let priority = String(item.PriorityClass || "Normal");
        if (priority === "32") priority = "Normal";
        else if (priority === "16384") priority = "BelowNormal";
        else if (priority === "64") priority = "Idle";
        else if (priority === "32768") priority = "AboveNormal";
        else if (priority === "128") priority = "High";
        else if (priority === "256") priority = "RealTime";
        
        // Calculate CPU percentage based on delta time
        let cpuPercent = 0;
        const currentCpuTimeSec = Number(item.CPU) || 0;
        const cached = this.cpuCache.get(pid);

        if (cached) {
          const deltaCpu = currentCpuTimeSec - cached.cpuTime;
          const deltaMs = now - cached.timestamp;
          if (deltaMs > 100 && deltaCpu >= 0) {
            // CPU is accumulated process time in seconds. We compute normalized usage over all cores.
            // ponytail: Normalized system CPU percentage (0-100%). Remove /numCores for per-core scale.
            cpuPercent = ((deltaCpu * 1000) / deltaMs) * 100 / numCores;
            cpuPercent = Math.min(100, Math.max(0, Math.round(cpuPercent * 10) / 10));
          }
        }
        
        this.cpuCache.set(pid, { cpuTime: currentCpuTimeSec, timestamp: now });

        return {
          pid,
          name,
          cpuPercent,
          rssMb,
          path,
          priority,
          commandLine: path, // PowerShell Get-Process doesn't show args without high privileges
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Parses Unix 'ps -ax -o pid,pcpu,rss,ni,comm,command' output.
   */
  private static parseUnixList(rawPs: string): ProcessMetrics[] {
    const lines = rawPs.split("\n");
    const processes: ProcessMetrics[] = [];
    
    // Skip header line
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Group 1: PID, Group 2: %CPU, Group 3: RSS (KB), Group 4: Nice value, Group 5: Command name, Group 6: Command Line
      const regex = /^\s*(\d+)\s+([\d.]+)\s+(\d+)\s+(-?\d+)\s+(\S+)\s+(.*)$/;
      const match = line.match(regex);
      if (!match) continue;

      const pid = parseInt(match[1], 10);
      const cpuPercent = parseFloat(match[2]);
      const rssMb = Math.round(parseInt(match[3], 10) / 1024);
      const nice = parseInt(match[4], 10);
      const name = match[5];
      const commandLine = match[6];

      // Translate Nice value to priority readable text
      let priority = `Nice: ${nice}`;
      if (nice > 0) priority = "Low (Nice)";
      if (nice < 0) priority = "High (Nice)";
      if (nice === 0) priority = "Normal (Nice)";

      processes.push({
        pid,
        name,
        cpuPercent,
        rssMb,
        path: commandLine.split(" ")[0] || name,
        priority,
        commandLine,
      });
    }

    return processes;
  }
}
