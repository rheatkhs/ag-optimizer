import { spawn } from "bun";
import * as os from "node:os";

/**
 * Service to abstract platform-specific OS interactions (Windows vs Unix).
 * Uses native commands via Bun's fast child process spawn API.
 */
export class OsService {
  private static isWin = os.platform() === "win32";
  private static prevCpuTicks = OsService.getCpuTicks();

  public static isWindows(): boolean {
    return this.isWin;
  }

  /**
   * Executes a command asynchronously and returns the stdout.
   */
  public static async execute(cmd: string[]): Promise<string> {
    const proc = spawn(cmd, {
      stdout: "pipe",
      stderr: "pipe",
    });

    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();

    await proc.exited;

    if (proc.exitCode !== 0 && stderr.trim()) {
      throw new Error(`Command failed with exit code ${proc.exitCode}: ${stderr}`);
    }

    return stdout;
  }

  /**
   * Fetches raw processes information.
   * - Windows: Uses PowerShell to get Name, Id, CPU, WorkingSet64, Path, PriorityClass
   * - Unix: Uses 'ps' to get pid, pcpu, rss, ni, comm, args
   */
  public static async getRawProcessList(targetPattern: string): Promise<string> {
    if (this.isWin) {
      // ponytail: Using Get-Process filtering by Name and Path. Simple and retrieves CPU times directly.
      // If full command line arguments are needed (e.g. running 'bun run script'), we would need Get-CimInstance.
      const query = `Get-Process | Where-Object { $_.Name -like '*${targetPattern}*' -or $_.Path -like '*${targetPattern}*' } | Select-Object Id, ProcessName, CPU, WorkingSet64, Path, PriorityClass | ConvertTo-Json -Compress`;
      return this.execute(["powershell", "-NoProfile", "-Command", query]);
    } else {
      // Unix: ps output format: pid, pcpu, rss (KB), ni (nice), comm (short name), command (full command line)
      return this.execute(["ps", "-ax", "-o", "pid,pcpu,rss,ni,comm,command"]);
    }
  }

  /**
   * Lowers the scheduling priority of the target process.
   * - Windows: Sets PriorityClass to 'BelowNormal' (Value 6)
   * - Unix: Sets Nice value to 10 (positive value lowers priority)
   */
  public static async setBelowNormalPriority(pid: number): Promise<void> {
    if (this.isWin) {
      const command = `(Get-Process -Id ${pid}).PriorityClass = 'BelowNormal'`;
      await this.execute(["powershell", "-NoProfile", "-Command", command]);
    } else {
      await this.execute(["renice", "-n", "10", "-p", pid.toString()]);
    }
  }

  /**
   * Safely terminates the process.
   */
  public static async killProcess(pid: number): Promise<void> {
    if (this.isWin) {
      await this.execute(["taskkill", "/F", "/PID", pid.toString()]);
    } else {
      await this.execute(["kill", "-9", pid.toString()]);
    }
  }

  /**
   * Returns overall system memory status in Megabytes.
   * Uses native node:os module for sub-millisecond execution without spawning processes.
   */
  public static getSystemMemory(): { totalMb: number; usedMb: number } {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const totalMb = Math.round(totalBytes / (1024 * 1024));
    const usedMb = Math.round((totalBytes - freeBytes) / (1024 * 1024));
    return { totalMb, usedMb };
  }

  /**
   * Returns total processes running in the system.
   * - Windows: Uses tasklist count or os.loadavg fallback
   * - Unix: Reads total processes
   */
  public static async getSystemProcessCount(): Promise<number> {
    try {
      if (this.isWin) {
        const out = await this.execute(["powershell", "-NoProfile", "-Command", "(Get-Process).Count"]);
        return parseInt(out.trim(), 10) || 0;
      } else {
        const out = await this.execute(["sh", "-c", "ps -ax | wc -l"]);
        return parseInt(out.trim(), 10) || 0;
      }
    } catch {
      return 0;
    }
  }

  /**
   * Returns overall system CPU usage percentage.
   * Uses tick delta from node:os to avoid shell CPU counter lag.
   */
  public static getSystemCpuUsage(): number {
    const current = this.getCpuTicks();
    const idleDiff = current.idle - this.prevCpuTicks.idle;
    const totalDiff = current.total - this.prevCpuTicks.total;
    
    this.prevCpuTicks = current;

    if (totalDiff === 0) return 0;
    const usage = (1 - idleDiff / totalDiff) * 100;
    return Math.min(100, Math.max(0, Math.round(usage * 10) / 10));
  }

  private static getCpuTicks(): { idle: number; total: number } {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    
    for (const cpu of cpus) {
      for (const key in cpu.times) {
        total += cpu.times[key as keyof typeof cpu.times];
      }
      idle += cpu.times.idle;
    }
    
    return { idle, total };
  }
}
