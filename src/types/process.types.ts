/**
 * TypeScript type definitions for system telemetry, process stats,
 * and optimizer daemon event metrics.
 */

export interface ProcessMetrics {
  pid: number;
  name: string;
  cpuPercent: number;
  rssMb: number;
  path: string;
  priority: string;
  commandLine: string;
}

export interface SystemStats {
  totalProcessesCount: number;
  monitoredProcessesCount: number;
  systemTotalMemoryUsageMb: number;
  systemTotalCpuPercent: number;
  timestamp: Date;
}

export interface OptimizationIncident {
  timestamp: Date;
  pid: number;
  name: string;
  type: "PRIORITY_LOWERED" | "MEMORY_TERMINATED" | "ERROR";
  details: string;
}
