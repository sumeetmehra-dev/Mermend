/**
 * Mermend CLI
 *
 * Command-line interface for fixing broken ASCII diagrams,
 * malformed Mermaid syntax, and misaligned tables.
 */

import { program } from "commander";
import { fixCommand } from "../commands/fix.js";
import { detectCommand } from "../commands/detect.js";
import { validateCommand } from "../commands/validate.js";

const VERSION = "0.0.1";

program
  .name("mermend")
  .description("Fix broken ASCII diagrams, malformed Mermaid syntax, and misaligned tables")
  .version(VERSION);

// Register commands
program.addCommand(fixCommand);
program.addCommand(detectCommand);
program.addCommand(validateCommand);

// Default action (no command specified) - show help
program.action(() => {
  program.help();
});

// Parse arguments
program.parse();
