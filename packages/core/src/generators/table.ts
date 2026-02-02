/**
 * Markdown Table Generator
 *
 * Converts parsed table structures back to properly formatted markdown tables.
 * Can also generate Mermaid-compatible representations if needed.
 */

import type { ParsedTable } from "../types.js";

// ============================================================================
// Generator Options
// ============================================================================

export interface TableGeneratorOptions {
  /** Minimum cell padding (default: 1) */
  minPadding?: number;
  /** Align cell contents within columns */
  alignContents?: boolean;
  /** Output format */
  format?: "markdown" | "mermaid-er";
}

// ============================================================================
// Formatting Helpers
// ============================================================================

function getAlignmentSeparator(
  align: "left" | "center" | "right" | null,
  width: number
): string {
  const dashes = "-".repeat(Math.max(width, 3));

  switch (align) {
    case "left":
      return `:${dashes.slice(1)}`;
    case "right":
      return `${dashes.slice(1)}:`;
    case "center":
      return `:${dashes.slice(2)}:`;
    default:
      return dashes;
  }
}

function padCell(
  content: string,
  width: number,
  align: "left" | "center" | "right" | null
): string {
  const padding = width - content.length;

  if (padding <= 0) return content;

  switch (align) {
    case "right":
      return " ".repeat(padding) + content;
    case "center": {
      const left = Math.floor(padding / 2);
      const right = padding - left;
      return " ".repeat(left) + content + " ".repeat(right);
    }
    default: // left or null
      return content + " ".repeat(padding);
  }
}

function escapeTableContent(content: string): string {
  // Escape pipe characters in cell content
  return content.replace(/\|/g, "\\|");
}

// ============================================================================
// Main Generator
// ============================================================================

/**
 * Generate a properly formatted markdown table from a parsed structure
 *
 * @param parsed - Parsed table structure
 * @param options - Generation options
 * @returns Formatted markdown table
 */
export function generateTable(
  parsed: ParsedTable,
  options: TableGeneratorOptions = {}
): string {
  const { minPadding = 1, alignContents = true } = options;

  if (parsed.header.cells.length === 0) {
    return "";
  }

  // Calculate column widths
  const columnWidths: number[] = [];

  // Initialize with header widths
  for (let i = 0; i < parsed.header.cells.length; i++) {
    const cell = parsed.header.cells[i];
    columnWidths[i] = (cell?.content.length ?? 0) + minPadding * 2;
  }

  // Update with body row widths
  for (const row of parsed.rows) {
    for (let i = 0; i < row.cells.length; i++) {
      const cell = row.cells[i];
      const width = (cell?.content.length ?? 0) + minPadding * 2;
      columnWidths[i] = Math.max(columnWidths[i] ?? 0, width);
    }
  }

  // Ensure minimum width for alignment separators
  for (let i = 0; i < columnWidths.length; i++) {
    columnWidths[i] = Math.max(columnWidths[i] ?? 3, 3);
  }

  const lines: string[] = [];
  const padding = " ".repeat(minPadding);

  // Generate header row
  const headerCells = parsed.header.cells.map((cell, i) => {
    const width = (columnWidths[i] ?? 3) - minPadding * 2;
    const content = escapeTableContent(cell.content);
    if (alignContents) {
      return padding + padCell(content, width, parsed.alignments[i] ?? null) + padding;
    }
    return padding + content.padEnd(width) + padding;
  });
  lines.push(`|${headerCells.join("|")}|`);

  // Generate separator row
  const separatorCells = parsed.alignments.map((align, i) => {
    const width = (columnWidths[i] ?? 3) - 2; // Account for potential colons
    return getAlignmentSeparator(align, width);
  });
  lines.push(`|${separatorCells.join("|")}|`);

  // Generate body rows
  for (const row of parsed.rows) {
    const bodyCells = row.cells.map((cell, i) => {
      const width = (columnWidths[i] ?? 3) - minPadding * 2;
      const content = escapeTableContent(cell.content);
      if (alignContents) {
        return padding + padCell(content, width, parsed.alignments[i] ?? null) + padding;
      }
      return padding + content.padEnd(width) + padding;
    });

    // Pad row if it has fewer cells than header
    while (bodyCells.length < columnWidths.length) {
      const i = bodyCells.length;
      const width = (columnWidths[i] ?? 3) - minPadding * 2;
      bodyCells.push(padding + " ".repeat(width) + padding);
    }

    lines.push(`|${bodyCells.join("|")}|`);
  }

  return lines.join("\n");
}

/**
 * Generate a simple representation for display in Mermaid (as a note or comment)
 * Since Mermaid doesn't have native table support in most diagram types,
 * this creates a text representation that can be used in notes.
 *
 * @param parsed - Parsed table structure
 * @returns Text representation of the table
 */
export function generateTableText(parsed: ParsedTable): string {
  if (parsed.header.cells.length === 0) {
    return "";
  }

  const lines: string[] = [];

  // Header
  lines.push(parsed.header.cells.map((c) => c.content).join(" | "));

  // Separator
  lines.push(parsed.header.cells.map((c) => "-".repeat(c.content.length)).join("-+-"));

  // Rows
  for (const row of parsed.rows) {
    lines.push(row.cells.map((c) => c.content).join(" | "));
  }

  return lines.join("\n");
}
