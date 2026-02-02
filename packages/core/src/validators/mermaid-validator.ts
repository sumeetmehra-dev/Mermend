/**
 * Mermaid Syntax Validator
 *
 * Validates Mermaid diagram syntax and reports issues.
 * Uses pattern-based validation since we can't easily run the full Mermaid parser.
 */

import type { ValidationResult, ValidationIssue } from "../types.js";

// ============================================================================
// Validation Rules
// ============================================================================

interface ValidationRule {
  name: string;
  pattern: RegExp;
  severity: ValidationIssue["severity"];
  message: string;
  suggestion?: string;
}

// Rules for common syntax errors
const SYNTAX_RULES: ValidationRule[] = [
  // Invalid arrow syntax
  {
    name: "extra-arrow-dashes",
    pattern: /----+>/g,
    severity: "error",
    message: "Invalid arrow syntax: too many dashes",
    suggestion: "Use --> or ---> for arrows",
  },
  {
    name: "malformed-sequence-arrow",
    pattern: /->>>+/g,
    severity: "error",
    message: "Invalid sequence arrow: too many >",
    suggestion: "Use ->> for async arrows",
  },

  // Invalid brackets
  {
    name: "double-square-brackets",
    pattern: /\[\[[^\]]+\]\]/g,
    severity: "error",
    message: "Double square brackets [[ ]] are not valid in flowcharts",
    suggestion: "Use single brackets [ ] for rectangles",
  },
  {
    name: "unmatched-bracket",
    pattern: /\[[^\]]*$/gm,
    severity: "error",
    message: "Unmatched opening bracket",
    suggestion: "Add closing bracket ]",
  },
  {
    name: "unmatched-paren",
    pattern: /\([^)]*$/gm,
    severity: "error",
    message: "Unmatched opening parenthesis",
    suggestion: "Add closing parenthesis )",
  },
  {
    name: "unmatched-brace",
    pattern: /\{[^}]*$/gm,
    severity: "error",
    message: "Unmatched opening brace",
    suggestion: "Add closing brace }",
  },

  // Invalid characters in node IDs
  {
    name: "space-in-node-id",
    pattern: /^\s*[a-zA-Z][a-zA-Z0-9]*\s+[a-zA-Z][a-zA-Z0-9]*\s*[\[\(\{]/gm,
    severity: "warning",
    message: "Possible space in node ID",
    suggestion: "Node IDs should not contain spaces; use underscores",
  },

  // Missing directive
  {
    name: "missing-directive",
    pattern: /^(?!\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|sankey|xy))/,
    severity: "warning",
    message: "No diagram type directive found at start",
    suggestion: "Add a directive like 'flowchart TD' or 'sequenceDiagram'",
  },
];

// Rules specific to flowcharts
const FLOWCHART_RULES: ValidationRule[] = [
  {
    name: "invalid-direction",
    pattern: /^(graph|flowchart)\s+(?!(TD|TB|LR|RL|BT)\b)/gm,
    severity: "error",
    message: "Invalid flowchart direction",
    suggestion: "Use TD, TB, LR, RL, or BT",
  },
  {
    name: "empty-node-label",
    pattern: /\[\s*\]/g,
    severity: "warning",
    message: "Empty node label",
    suggestion: "Add content inside brackets",
  },
];

// Rules specific to sequence diagrams
const SEQUENCE_RULES: ValidationRule[] = [
  {
    name: "missing-colon-in-message",
    pattern: /^\s*\w+\s*->>?\s*\w+\s*[^:\n]*$/gm,
    severity: "warning",
    message: "Sequence message may be missing colon separator",
    suggestion: "Add : before the message text",
  },
];

// ============================================================================
// Validator Implementation
// ============================================================================

function detectDiagramType(input: string): "flowchart" | "sequence" | "other" {
  if (input.match(/^\s*(graph|flowchart)/m)) {
    return "flowchart";
  }
  if (input.match(/^\s*sequenceDiagram/m)) {
    return "sequence";
  }
  return "other";
}

function findLineNumber(input: string, index: number): number {
  const upToIndex = input.substring(0, index);
  return (upToIndex.match(/\n/g) || []).length + 1;
}

function findColumn(input: string, index: number): number {
  const upToIndex = input.substring(0, index);
  const lastNewline = upToIndex.lastIndexOf("\n");
  return index - lastNewline;
}

function runRules(input: string, rules: ValidationRule[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const rule of rules) {
    // Reset regex state
    rule.pattern.lastIndex = 0;

    let match;
    while ((match = rule.pattern.exec(input)) !== null) {
      // Avoid infinite loops on zero-length matches
      if (match[0].length === 0) {
        rule.pattern.lastIndex++;
        continue;
      }

      issues.push({
        severity: rule.severity,
        message: rule.message,
        line: findLineNumber(input, match.index),
        column: findColumn(input, match.index),
        snippet: match[0].substring(0, 50),
        suggestion: rule.suggestion,
      });

      // For non-global patterns, break after first match
      if (!rule.pattern.global) break;
    }
  }

  return issues;
}

function checkBalancedDelimiters(input: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const stack: Array<{ char: string; line: number; col: number }> = [];
  const pairs: Record<string, string> = {
    "[": "]",
    "(": ")",
    "{": "}",
  };
  const openers = new Set(Object.keys(pairs));
  const closers = new Set(Object.values(pairs));
  const closerToOpener: Record<string, string> = {
    "]": "[",
    ")": "(",
    "}": "{",
  };

  const lines = input.split("\n");

  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const line = lines[lineNum] ?? "";
    let inString = false;
    let stringChar = "";

    for (let col = 0; col < line.length; col++) {
      const char = line[col] ?? "";

      // Track string state (simple tracking)
      if ((char === '"' || char === "'") && (col === 0 || line[col - 1] !== "\\")) {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
        }
        continue;
      }

      if (inString) continue;

      // Skip if in a comment
      if (line.substring(col).startsWith("%%")) break;

      if (openers.has(char)) {
        stack.push({ char, line: lineNum + 1, col: col + 1 });
      } else if (closers.has(char)) {
        const expectedOpener = closerToOpener[char];
        if (stack.length === 0) {
          issues.push({
            severity: "error",
            message: `Unmatched closing '${char}'`,
            line: lineNum + 1,
            column: col + 1,
            snippet: line.substring(Math.max(0, col - 10), col + 10),
          });
        } else {
          const top = stack[stack.length - 1];
          if (top && top.char !== expectedOpener) {
            issues.push({
              severity: "error",
              message: `Mismatched brackets: expected '${pairs[top.char]}' but found '${char}'`,
              line: lineNum + 1,
              column: col + 1,
              snippet: line.substring(Math.max(0, col - 10), col + 10),
            });
          }
          stack.pop();
        }
      }
    }
  }

  // Report unclosed delimiters
  for (const unclosed of stack) {
    issues.push({
      severity: "error",
      message: `Unclosed '${unclosed.char}'`,
      line: unclosed.line,
      column: unclosed.col,
      suggestion: `Add '${pairs[unclosed.char]}' to close`,
    });
  }

  return issues;
}

// ============================================================================
// Main Validator
// ============================================================================

/**
 * Validate Mermaid diagram syntax
 *
 * @param input - Mermaid diagram code
 * @returns Validation result with any issues found
 */
export function validateMermaid(input: string): ValidationResult {
  if (!input || input.trim().length === 0) {
    return {
      valid: false,
      issues: [
        {
          severity: "error",
          message: "Empty input",
        },
      ],
    };
  }

  const allIssues: ValidationIssue[] = [];

  // Run general syntax rules
  allIssues.push(...runRules(input, SYNTAX_RULES));

  // Run diagram-specific rules
  const diagramType = detectDiagramType(input);

  if (diagramType === "flowchart") {
    allIssues.push(...runRules(input, FLOWCHART_RULES));
  } else if (diagramType === "sequence") {
    allIssues.push(...runRules(input, SEQUENCE_RULES));
  }

  // Check balanced delimiters
  allIssues.push(...checkBalancedDelimiters(input));

  // Sort issues by line number
  allIssues.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));

  // Determine if valid (no errors, warnings are ok)
  const hasErrors = allIssues.some((i) => i.severity === "error");

  return {
    valid: !hasErrors,
    issues: allIssues,
  };
}

/**
 * Quick check if Mermaid syntax looks valid (no detailed error reporting)
 *
 * @param input - Mermaid diagram code
 * @returns true if syntax appears valid
 */
export function isValidMermaid(input: string): boolean {
  return validateMermaid(input).valid;
}
