/**
 * @mermend/cli
 *
 * CLI tool for fixing broken ASCII diagrams,
 * malformed Mermaid syntax, and misaligned tables.
 *
 * This module exports the CLI commands for programmatic use.
 */

export { fixCommand } from "./commands/fix.js";
export { detectCommand } from "./commands/detect.js";
export { validateCommand } from "./commands/validate.js";

// Re-export core functionality for convenience
export * from "@mermend/core";
