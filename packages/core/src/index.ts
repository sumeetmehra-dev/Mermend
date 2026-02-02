/**
 * @mermend/core
 *
 * Core parsing and generation logic for fixing broken ASCII diagrams,
 * malformed Mermaid syntax, and misaligned tables.
 */

// Types
export * from "./types.js";

// Detection
export { detect, isMalformedMermaid, isValidMermaidSyntax } from "./detector.js";

// Parsers
export { parseAsciiFlowchart } from "./parsers/ascii-flowchart.js";
export { parseSequenceDiagram } from "./parsers/sequence-diagram.js";
export { parseMarkdownTable } from "./parsers/markdown-table.js";

// Generators
export {
  generateFlowchart,
  type FlowchartGeneratorOptions,
} from "./generators/flowchart.js";
export {
  generateSequenceDiagram,
  type SequenceGeneratorOptions,
} from "./generators/sequence.js";
export {
  generateTable,
  generateTableText,
  type TableGeneratorOptions,
} from "./generators/table.js";

// Validators
export { validateMermaid, isValidMermaid } from "./validators/mermaid-validator.js";

// Fixers
export {
  fixMermaidSyntax,
  suggestFixes,
  type FixOptions,
} from "./fixers/mermaid-syntax.js";

// ============================================================================
// Main API
// ============================================================================

import type {
  MermendResult,
  FixOptions as MainFixOptions,
  ParseResult,
} from "./types.js";
import { detect, isMalformedMermaid } from "./detector.js";
import { parseAsciiFlowchart } from "./parsers/ascii-flowchart.js";
import { parseSequenceDiagram } from "./parsers/sequence-diagram.js";
import { parseMarkdownTable } from "./parsers/markdown-table.js";
import { generateFlowchart } from "./generators/flowchart.js";
import { generateSequenceDiagram } from "./generators/sequence.js";
import { generateTable } from "./generators/table.js";
import { validateMermaid } from "./validators/mermaid-validator.js";
import { fixMermaidSyntax } from "./fixers/mermaid-syntax.js";

/**
 * Main entry point for fixing diagrams
 *
 * Automatically detects the diagram type and converts it to valid Mermaid syntax,
 * or fixes existing Mermaid syntax errors.
 *
 * @param input - Raw diagram text (ASCII art, broken Mermaid, or table)
 * @param options - Processing options
 * @returns Result containing fixed Mermaid code and processing details
 *
 * @example
 * ```typescript
 * import { fix } from '@mermend/core';
 *
 * // Fix ASCII flowchart
 * const result = fix(`
 *   ┌─────────┐     ┌─────────┐
 *   │  Start  │────>│   End   │
 *   └─────────┘     └─────────┘
 * `);
 *
 * console.log(result.mermaid);
 * // flowchart LR
 * //     Start[Start] --> End[End]
 *
 * // Fix broken Mermaid
 * const result2 = fix(`
 *   [[A]] ----> [[B]]
 * `);
 *
 * console.log(result2.mermaid);
 * // flowchart TD
 * //     A[A] --> B[B]
 * ```
 */
export function fix(input: string, options: MainFixOptions = {}): MermendResult {
  const {
    inputType,
    direction,
    validate = true,
    fixMermaid = true,
  } = options;

  // Detect diagram type
  const detection = inputType
    ? { type: inputType, subtype: null, confidence: 1, signals: ["user-specified"] }
    : detect(input);

  let mermaid = "";
  let parsed: ParseResult | undefined;
  let fixes = undefined;

  // Process based on detected type
  switch (detection.type) {
    case "mermaid": {
      // Existing Mermaid - just fix syntax errors
      if (fixMermaid) {
        const fixResult = fixMermaidSyntax(input, { addDirective: true });
        mermaid = fixResult.output;
        fixes = fixResult.fixes;
      } else {
        mermaid = input;
      }
      break;
    }

    case "ascii-flowchart": {
      // Parse ASCII and generate Mermaid
      const flowchart = parseAsciiFlowchart(input);
      parsed = { type: "flowchart", data: flowchart };
      mermaid = generateFlowchart(flowchart, { direction });

      // Apply fixes to generated output
      if (fixMermaid) {
        const fixResult = fixMermaidSyntax(mermaid, { addDirective: false });
        if (fixResult.changed) {
          mermaid = fixResult.output;
          fixes = fixResult.fixes;
        }
      }
      break;
    }

    case "sequence-diagram": {
      // Parse sequence diagram and generate Mermaid
      const sequence = parseSequenceDiagram(input);
      parsed = { type: "sequence", data: sequence };
      mermaid = generateSequenceDiagram(sequence);

      // Apply fixes to generated output
      if (fixMermaid) {
        const fixResult = fixMermaidSyntax(mermaid, { addDirective: false });
        if (fixResult.changed) {
          mermaid = fixResult.output;
          fixes = fixResult.fixes;
        }
      }
      break;
    }

    case "markdown-table": {
      // Parse table and generate clean markdown
      // Note: Tables don't have a native Mermaid equivalent,
      // so we output clean markdown table format
      const table = parseMarkdownTable(input);
      parsed = { type: "table", data: table };
      mermaid = generateTable(table);
      break;
    }

    default: {
      // Unknown type - try to fix as Mermaid anyway
      if (isMalformedMermaid(input)) {
        const fixResult = fixMermaidSyntax(input, { addDirective: true });
        mermaid = fixResult.output;
        fixes = fixResult.fixes;
      } else {
        // Last resort: try parsing as simple flowchart
        const flowchart = parseAsciiFlowchart(input);
        if (flowchart.nodes.length > 0 || flowchart.edges.length > 0) {
          parsed = { type: "flowchart", data: flowchart };
          mermaid = generateFlowchart(flowchart, { direction });
        } else {
          // Give up and return input with directive
          mermaid = `flowchart TD\n    %% Could not parse diagram\n    ${input.split("\n").join("\n    %% ")}`;
        }
      }
    }
  }

  // Validate if requested
  const validation = validate ? validateMermaid(mermaid) : undefined;

  return {
    mermaid,
    detection,
    parsed,
    fixes,
    validation,
  };
}

/**
 * Convenience function to detect diagram type
 *
 * @param input - Raw diagram text
 * @returns Detection result with type, confidence, and signals
 */
export { detect as detectDiagramType };

/**
 * Version information
 */
export const VERSION = "0.0.1";
