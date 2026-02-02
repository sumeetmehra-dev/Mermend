/**
 * Fix Command
 *
 * Main command for converting/fixing diagrams to valid Mermaid syntax.
 */

import { Command } from "commander";
import { createWriteStream, readFileSync, existsSync } from "node:fs";
import { stdin as input } from "node:process";
import chalk from "chalk";
import { fix, type DiagramType, type FlowDirection } from "@mermend/core";

interface FixOptions {
  output?: string;
  type?: DiagramType;
  direction?: FlowDirection;
  noValidate?: boolean;
  noFix?: boolean;
  json?: boolean;
  quiet?: boolean;
}

async function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    input.setEncoding("utf8");
    input.on("readable", () => {
      let chunk;
      while ((chunk = input.read()) !== null) {
        data += chunk;
      }
    });
    input.on("end", () => resolve(data));
    input.on("error", reject);
  });
}

function formatFixes(fixes: Array<{ description: string; original: string; replacement: string }>): string {
  if (fixes.length === 0) return "";

  const lines = [chalk.yellow(`\nApplied ${fixes.length} fix(es):\n`)];

  for (const fix of fixes.slice(0, 10)) {
    lines.push(chalk.dim(`  - ${fix.description}`));
    if (fix.original && fix.original.length < 50) {
      lines.push(chalk.red(`    - ${fix.original}`));
      lines.push(chalk.green(`    + ${fix.replacement}`));
    }
  }

  if (fixes.length > 10) {
    lines.push(chalk.dim(`  ... and ${fixes.length - 10} more`));
  }

  return lines.join("\n");
}

function formatValidation(validation: { valid: boolean; issues: Array<{ severity: string; message: string; line?: number }> }): string {
  if (validation.valid) {
    return chalk.green("\n✓ Output is valid Mermaid syntax");
  }

  const lines = [chalk.red("\n✗ Validation issues:")];
  for (const issue of validation.issues.slice(0, 5)) {
    const prefix = issue.severity === "error" ? chalk.red("  ERROR") : chalk.yellow("  WARN");
    const location = issue.line ? chalk.dim(` (line ${issue.line})`) : "";
    lines.push(`${prefix}: ${issue.message}${location}`);
  }

  if (validation.issues.length > 5) {
    lines.push(chalk.dim(`  ... and ${validation.issues.length - 5} more issues`));
  }

  return lines.join("\n");
}

async function runFix(inputPath: string | undefined, options: FixOptions): Promise<void> {
  try {
    // Read input
    let inputText: string;

    if (!inputPath || inputPath === "-") {
      // Read from stdin
      if (process.stdin.isTTY && !inputPath) {
        console.error(chalk.red("Error: No input provided. Pipe input or specify a file."));
        console.error(chalk.dim("Usage: mermend fix <file> or echo \"...\" | mermend fix"));
        process.exit(1);
      }
      inputText = await readStdin();
    } else {
      // Read from file
      if (!existsSync(inputPath)) {
        console.error(chalk.red(`Error: File not found: ${inputPath}`));
        process.exit(1);
      }
      inputText = readFileSync(inputPath, "utf8");
    }

    if (!inputText.trim()) {
      console.error(chalk.red("Error: Empty input"));
      process.exit(1);
    }

    // Run fix
    const result = fix(inputText, {
      inputType: options.type,
      direction: options.direction,
      validate: !options.noValidate,
      fixMermaid: !options.noFix,
    });

    // JSON output mode
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    // Write output
    if (options.output) {
      // Write to file
      const writeStream = createWriteStream(options.output);
      writeStream.write(result.mermaid);
      writeStream.end();

      if (!options.quiet) {
        console.error(chalk.green(`✓ Output written to ${options.output}`));
        console.error(chalk.dim(`  Detected: ${result.detection.type} (${Math.round(result.detection.confidence * 100)}% confidence)`));

        if (result.fixes && result.fixes.length > 0) {
          console.error(formatFixes(result.fixes));
        }

        if (result.validation) {
          console.error(formatValidation(result.validation));
        }
      }
    } else {
      // Write to stdout
      console.log(result.mermaid);

      // Show metadata to stderr if not quiet
      if (!options.quiet) {
        console.error(chalk.dim(`\n---`));
        console.error(chalk.dim(`Detected: ${result.detection.type} (${Math.round(result.detection.confidence * 100)}% confidence)`));

        if (result.fixes && result.fixes.length > 0) {
          console.error(formatFixes(result.fixes));
        }

        if (result.validation) {
          console.error(formatValidation(result.validation));
        }
      }
    }

    // Exit with error code if validation failed
    if (result.validation && !result.validation.valid) {
      process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : "Unknown error"}`));
    process.exit(1);
  }
}

export const fixCommand = new Command("fix")
  .description("Convert ASCII diagrams to Mermaid or fix malformed Mermaid syntax")
  .argument("[input]", "Input file (use - for stdin, omit to read from pipe)")
  .option("-o, --output <file>", "Output file (default: stdout)")
  .option("-t, --type <type>", "Force input type: ascii-flowchart, sequence-diagram, markdown-table, mermaid")
  .option("-d, --direction <dir>", "Force flow direction: TD, TB, LR, RL, BT")
  .option("--no-validate", "Skip output validation")
  .option("--no-fix", "Skip syntax fixing (for mermaid input)")
  .option("--json", "Output full result as JSON")
  .option("-q, --quiet", "Suppress informational messages")
  .action(runFix);
