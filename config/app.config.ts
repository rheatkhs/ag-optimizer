/**
 * Configuration constants and ANSI themes for the Antigravity Daemon Optimizer.
 * This config object is deeply frozen to enforce immutability.
 */
export const APP_CONFIG = Object.freeze({
  TARGET_PROCESS: "Antigravity",
  POLL_INTERVAL_MS: 5000,
  MEMORY_THRESHOLD_MB: 2500,
  
  // Custom premium terminal UI themes
  ANSI_THEME: Object.freeze({
    RESET: "\x1b[0m",
    BOLD: "\x1b[1m",
    DIM: "\x1b[2m",
    ITALIC: "\x1b[3m",
    UNDERLINE: "\x1b[4m",
    
    // RGB colors for terminal emulators supporting 24-bit color
    PRIMARY: "\x1b[38;2;124;58;237m",   // Indigo / Violet Accent
    SUCCESS: "\x1b[38;2;5;150;105m",    // Minty Green
    WARNING: "\x1b[38;2;217;119;6m",    // Bright Amber
    DANGER: "\x1b[38;2;220;38;38m",     // Crimson Red
    INFO: "\x1b[38;2;13;148;136m",      // Teal Info
    TEXT_LIGHT: "\x1b[38;2;243;244;246m", // Soft Off-White
    TEXT_MUTED: "\x1b[38;2;156;163;175m", // Slate Gray
    
    // Background blocks
    BG_HEADER: "\x1b[48;2;31;41;55m",   // Dark Gray
    BG_PRIMARY: "\x1b[48;2;124;58;237m",
    BG_DANGER: "\x1b[48;2;220;38;38m",
  })
});
