/**
 * Mermend MCP Server
 *
 * Model Context Protocol server that exposes Mermend functionality
 * as tools for AI assistants like Claude.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  fix,
  detect,
  validateMermaid,
  fixMermaidSyntax,
  type DiagramType,
  type FlowDirection,
} from "@mermend/core";

// ============================================================================
// Tool Schemas
// ============================================================================

const FixDiagramSchema = z.object({
  input: z.string().describe("The diagram text to fix (ASCII art, broken Mermaid, or table)"),
  type: z
    .enum(["ascii-flowchart", "sequence-diagram", "markdown-table", "mermaid"])
    .optional()
    .describe("Force a specific input type (optional, auto-detected by default)"),
  direction: z
    .enum(["TD", "TB", "LR", "RL", "BT"])
    .optional()
    .describe("Force flow direction for flowcharts (optional)"),
});

const DetectTypeSchema = z.object({
  input: z.string().describe("The text to analyze for diagram type detection"),
});

const ValidateMermaidSchema = z.object({
  input: z.string().describe("The Mermaid code to validate"),
});

const FixMermaidSyntaxSchema = z.object({
  input: z.string().describe("The Mermaid code with potential syntax errors"),
  addDirective: z
    .boolean()
    .optional()
    .default(true)
    .describe("Whether to add missing diagram directive"),
});

// ============================================================================
// Server Setup
// ============================================================================

const server = new Server(
  {
    name: "mermend",
    version: "0.0.1",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ============================================================================
// Tool Handlers
// ============================================================================

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "fix_diagram",
        description:
          "Convert broken ASCII diagrams to valid Mermaid syntax, or fix malformed Mermaid code. " +
          "Supports ASCII flowcharts (box-and-arrow), sequence diagrams, and markdown tables. " +
          "Automatically detects the diagram type and applies appropriate fixes.",
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "The diagram text to fix",
            },
            type: {
              type: "string",
              enum: ["ascii-flowchart", "sequence-diagram", "markdown-table", "mermaid"],
              description: "Force a specific input type (optional)",
            },
            direction: {
              type: "string",
              enum: ["TD", "TB", "LR", "RL", "BT"],
              description: "Force flow direction for flowcharts (optional)",
            },
          },
          required: ["input"],
        },
      },
      {
        name: "detect_diagram_type",
        description:
          "Detect the type of diagram from text input. " +
          "Returns the detected type, subtype, confidence score, and detection signals. " +
          "Useful for understanding what kind of diagram you're working with before fixing it.",
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "The text to analyze",
            },
          },
          required: ["input"],
        },
      },
      {
        name: "validate_mermaid",
        description:
          "Validate Mermaid diagram syntax and report any issues. " +
          "Returns whether the syntax is valid and a list of errors/warnings with suggestions.",
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "The Mermaid code to validate",
            },
          },
          required: ["input"],
        },
      },
      {
        name: "fix_mermaid_syntax",
        description:
          "Fix common syntax errors in Mermaid code without changing the diagram type. " +
          "Fixes issues like extra arrow dashes (----> to -->), double brackets ([[]] to []), " +
          "and missing directives. Returns the fixed code and list of applied fixes.",
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "The Mermaid code to fix",
            },
            addDirective: {
              type: "boolean",
              description: "Whether to add missing diagram directive (default: true)",
            },
          },
          required: ["input"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "fix_diagram": {
        const parsed = FixDiagramSchema.parse(args);
        const result = fix(parsed.input, {
          inputType: parsed.type as DiagramType | undefined,
          direction: parsed.direction as FlowDirection | undefined,
          validate: true,
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  mermaid: result.mermaid,
                  detection: {
                    type: result.detection.type,
                    subtype: result.detection.subtype,
                    confidence: result.detection.confidence,
                  },
                  fixesApplied: result.fixes?.length ?? 0,
                  fixes: result.fixes?.slice(0, 5).map((f) => f.description),
                  valid: result.validation?.valid ?? true,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "detect_diagram_type": {
        const parsed = DetectTypeSchema.parse(args);
        const result = detect(parsed.input);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  type: result.type,
                  subtype: result.subtype,
                  confidence: result.confidence,
                  confidencePercent: `${Math.round(result.confidence * 100)}%`,
                  signals: result.signals,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "validate_mermaid": {
        const parsed = ValidateMermaidSchema.parse(args);
        const result = validateMermaid(parsed.input);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  valid: result.valid,
                  errorCount: result.issues.filter((i) => i.severity === "error").length,
                  warningCount: result.issues.filter((i) => i.severity === "warning").length,
                  issues: result.issues.map((i) => ({
                    severity: i.severity,
                    message: i.message,
                    line: i.line,
                    suggestion: i.suggestion,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "fix_mermaid_syntax": {
        const parsed = FixMermaidSyntaxSchema.parse(args);
        const result = fixMermaidSyntax(parsed.input, {
          addDirective: parsed.addDirective,
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  output: result.output,
                  changed: result.changed,
                  fixesApplied: result.fixes.length,
                  fixes: result.fixes.map((f) => ({
                    description: f.description,
                    original: f.original,
                    replacement: f.replacement,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ error: message }),
        },
      ],
      isError: true,
    };
  }
});

// ============================================================================
// Start Server
// ============================================================================

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Mermend MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
