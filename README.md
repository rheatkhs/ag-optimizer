# Antigravity Daemon Process Optimizer

A terminal-based background utility (daemon) built using **Bun** and **TypeScript** to monitor and optimize the resource usage of the AI application "Antigravity". 

## Features

- **Automated Priority Optimization**: Automatically lowers target process scheduling priorities to "Below Normal" (Windows) or Low (positive nice value on Unix/macOS).
- **Aggressive Memory Leak Protection**: Monitored targets exceeding the memory threshold are safely terminated to prevent swap locks.
- **Robust Telemetry & Exclusions**: Excludes development and background dependencies (such as language servers) using advanced filtering rules.
- **Flicker-Free Terminal UI**: Compiles frames into single-write buffers with character-perfect ANSI table alignment.
- **Error Boundaries**: Safeguards loop execution against short-lived processes or permission failures.

## Directory Structure

```
ag-optimizer/
├── config/
│   └── app.config.ts         # Configuration thresholds and UI themes
├── src/
│   ├── types/
│   │   └── process.types.ts  # TypeScript type interfaces
│   ├── services/
│   │   ├── os.service.ts     # Platform-specific OS executors
│   │   └── process.service.ts # Raw telemetry mapping and parsing
│   ├── controllers/
│   │   └── monitor.controller.ts # Daemon loop and event tracking
│   ├── ui/
│   │   └── dashboard.ts      # Terminal renderer
│   └── index.ts              # Entry bootstrap script
├── package.json
└── tsconfig.json
```

## Quick Start

### Prerequisites
- Install [Bun](https://bun.sh) (v1.0.0 or higher).

### Installation
Clone the repository and install developer dependencies:
```bash
bun install
```

### Running the Optimizer
Start the daemon monitoring process:
```bash
bun start
```

For hot-reload developer mode:
```bash
bun dev
```

## Configuration

Settings can be customized inside [`config/app.config.ts`](config/app.config.ts):

- `TARGET_PROCESS`: The process name string to filter and monitor (default: `"Antigravity"`).
- `POLL_INTERVAL_MS`: Polling frequency in milliseconds (default: `5000`ms).
- `MEMORY_THRESHOLD_MB`: Maximum RSS usage limit in Megabytes before triggering leak protection (default: `2500`MB).

---
*Developed as a high-performance system utility using the Bun runtime.*
