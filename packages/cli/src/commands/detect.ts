/**
 * Detect Command
 *
 * Detect the type of diagram from input text.
 */

import { Command } from "commander";
import { readFileSync, existsSync } from "node:fs";
import { stdin as input } from "node:process";
import chalk from "chalk";
import { detect } from "@mermend/core";

interface DetectOptions {
  json?: boolean;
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

function getConfidenceColor(confidence: number): (text: string) => string {
  if (confidence >= 0.7) return chalk.green;
  if (confidence >= 0.4) return chalk.yellow;
  return chalk.red;
}

function formatSignals(signals: string[]): string {
  return signals.map((s) => chalk.dim(`  - ${s}`)).join("\n");
}

async function runDetect(inputPath: string | undefined, options: DetectOptions): Promise<void> {
  try {
    // Read input
    let inputText: string;

    if (!inputPath || inputPath === "-") {
      // Read from stdin
      if (process.stdin.isTTY && !inputPath) {
        console.error(chalk.red("Error: No input provided. Pipe input or specify a file."));
        console.error(chalk.dim("Usage: mermend detect <file> or echo \"...\" | mermend detect"));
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

    // Run detection
    const result = detect(inputText);

    // JSON output mode
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    // Human-readable output
    const confidencePercent = Math.round(result.confidence * 100);
    const colorFn = getConfidenceColor(result.confidence);

    console.log();
    console.log(chalk.bold("Diagram Type Detection"));
    console.log(chalk.dim("─".repeat(40)));
    console.log();
    console.log(`  Type:       ${chalk.bold(result.type)}`);
    if (result.subtype) {
      console.log(`  Subtype:    ${chalk.dim(result.subtype)}`);
    }
    console.log(`  Confidence: ${colorFn(`${confidencePercent}%`)}`);
    console.log();

    if (result.signals.length > 0) {
      console.log(chalk.dim("Detected signals:"));
      console.log(formatSignals(result.signals));
      console.log();
    }

    // Provide recommendation
    if (result.type === "unknown") {
      console.log(chalk.yellow("⚠ Could not determine diagram type."));
      console.log(chalk.dim("  Try specifying the type explicitly with: mermend fix --type=<type>"));
    } else if (result.confidence < 0.4) {
      console.log(chalk.yellow("⚠ Low confidence detection."));
      console.log(chalk.dim("  Consider specifying the type explicitly for better results."));
    } else {
      console.log(chalk.green("✓ Ready to convert with: mermend fix <file>"));
    }
    console.log();
  } catch (error) {
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : "Unknown error"}`));
    process.exit(1);
  }
}

export const detectCommand = new Command("detect")
  .description("Detect the type of diagram from input")
  .argument("[input]", "Input file (use - for stdin, omit to read from pipe)")
  .option("--json", "Output as JSON")
  .action(runDetect);
