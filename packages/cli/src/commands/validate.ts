/**
 * Validate Command
 *
 * Validate Mermaid syntax and report issues.
 */

import { Command } from "commander";
import { readFileSync, existsSync } from "node:fs";
import { stdin as input } from "node:process";
import chalk from "chalk";
import { validateMermaid, type ValidationIssue } from "@mermend/core";

interface ValidateOptions {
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

function formatIssue(issue: ValidationIssue): string {
  const severity = issue.severity === "error"
    ? chalk.red("ERROR")
    : chalk.yellow("WARN ");

  const location = issue.line
    ? chalk.dim(`:${issue.line}${issue.column ? `:${issue.column}` : ""}`)
    : "";

  let line = `  ${severity}${location} ${issue.message}`;

  if (issue.snippet) {
    line += chalk.dim(`\n         ${issue.snippet}`);
  }

  if (issue.suggestion) {
    line += chalk.green(`\n         Suggestion: ${issue.suggestion}`);
  }

  return line;
}

async function runValidate(inputPath: string | undefined, options: ValidateOptions): Promise<void> {
  try {
    // Read input
    let inputText: string;

    if (!inputPath || inputPath === "-") {
      // Read from stdin
      if (process.stdin.isTTY && !inputPath) {
        console.error(chalk.red("Error: No input provided. Pipe input or specify a file."));
        console.error(chalk.dim("Usage: mermend validate <file> or echo \"...\" | mermend validate"));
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

    // Run validation
    const result = validateMermaid(inputText);

    // JSON output mode
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.valid ? 0 : 1);
    }

    // Quiet mode - just exit with code
    if (options.quiet) {
      process.exit(result.valid ? 0 : 1);
    }

    // Human-readable output
    console.log();
    console.log(chalk.bold("Mermaid Syntax Validation"));
    console.log(chalk.dim("─".repeat(40)));
    console.log();

    if (result.valid) {
      console.log(chalk.green("✓ Valid Mermaid syntax"));

      // Show warnings if any
      const warnings = result.issues.filter((i) => i.severity === "warning");
      if (warnings.length > 0) {
        console.log();
        console.log(chalk.yellow(`${warnings.length} warning(s):`));
        for (const issue of warnings) {
          console.log(formatIssue(issue));
        }
      }

      console.log();
    } else {
      const errors = result.issues.filter((i) => i.severity === "error");
      const warnings = result.issues.filter((i) => i.severity === "warning");

      console.log(chalk.red(`✗ Invalid Mermaid syntax`));
      console.log();

      if (errors.length > 0) {
        console.log(chalk.red(`${errors.length} error(s):`));
        for (const issue of errors) {
          console.log(formatIssue(issue));
        }
        console.log();
      }

      if (warnings.length > 0) {
        console.log(chalk.yellow(`${warnings.length} warning(s):`));
        for (const issue of warnings) {
          console.log(formatIssue(issue));
        }
        console.log();
      }

      console.log(chalk.dim("Tip: Run 'mermend fix <file>' to automatically fix issues."));
      console.log();
    }

    process.exit(result.valid ? 0 : 1);
  } catch (error) {
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : "Unknown error"}`));
    process.exit(1);
  }
}

export const validateCommand = new Command("validate")
  .description("Validate Mermaid diagram syntax")
  .argument("[input]", "Input file (use - for stdin, omit to read from pipe)")
  .option("--json", "Output as JSON")
  .option("-q, --quiet", "Only output exit code (0 = valid, 1 = invalid)")
  .action(runValidate);
