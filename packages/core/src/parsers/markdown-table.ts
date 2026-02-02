/**
 * Markdown Table Parser
 *
 * Parses markdown tables (including malformed ones) into a structured format.
 * Uses remark for robust parsing with fallback to manual parsing.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { ParsedTable, TableRow } from "../types.js";

// ============================================================================
// Types for remark AST
// ============================================================================

interface MdastNode {
  type: string;
  children?: MdastNode[];
  value?: string;
  align?: Array<"left" | "center" | "right" | null>;
}

interface TableNode extends MdastNode {
  type: "table";
  align: Array<"left" | "center" | "right" | null>;
  children: TableRowNode[];
}

interface TableRowNode extends MdastNode {
  type: "tableRow";
  children: TableCellNode[];
}

interface TableCellNode extends MdastNode {
  type: "tableCell";
  children: MdastNode[];
}

// ============================================================================
// Remark-Based Parsing
// ============================================================================

function extractTextFromNode(node: MdastNode): string {
  if (node.value) return node.value;
  if (node.children) {
    return node.children.map(extractTextFromNode).join("");
  }
  return "";
}

function findTableInAst(node: MdastNode): TableNode | null {
  if (node.type === "table") {
    return node as TableNode;
  }
  if (node.children) {
    for (const child of node.children) {
      const result = findTableInAst(child);
      if (result) return result;
    }
  }
  return null;
}

function parseWithRemark(input: string): ParsedTable | null {
  try {
    const processor = unified().use(remarkParse).use(remarkGfm);
    const ast = processor.parse(input) as MdastNode;

    const tableNode = findTableInAst(ast);
    if (!tableNode) {
      return null;
    }

    const tableChildren: TableRowNode[] = tableNode.children;
    if (tableChildren.length < 2) {
      return null;
    }

    const alignments: Array<"left" | "center" | "right" | null> = tableNode.align || [];

    // First row is header
    const headerRow = tableChildren[0];
    if (!headerRow) return null;

    const headerChildren: TableCellNode[] = headerRow.children || [];
    const header: TableRow = {
      cells: headerChildren.map((cell: MdastNode, i: number) => ({
        content: extractTextFromNode(cell),
        align: alignments[i] ?? null,
      })),
    };

    // Rest are body rows
    const rows: TableRow[] = tableChildren.slice(1).map((row: TableRowNode) => {
      const rowChildren: TableCellNode[] = row.children || [];
      return {
        cells: rowChildren.map((cell: MdastNode, i: number) => ({
          content: extractTextFromNode(cell),
          align: alignments[i] ?? null,
        })),
      };
    });

    return {
      header,
      alignments,
      rows,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// Manual Fallback Parser
// ============================================================================

function detectAlignment(separator: string): "left" | "center" | "right" | null {
  const trimmed = separator.trim();

  const leftColon = trimmed.startsWith(":");
  const rightColon = trimmed.endsWith(":");

  if (leftColon && rightColon) return "center";
  if (rightColon) return "right";
  if (leftColon) return "left";
  return null;
}

function parseCellsFromLine(line: string): string[] {
  // Remove leading/trailing pipes and split
  const trimmed = line.trim();
  const withoutOuter = trimmed.replace(/^\||\|$/g, "");
  return withoutOuter.split("|").map((cell) => cell.trim());
}

function parseManually(input: string): ParsedTable | null {
  const lines = input
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // Need at least header, separator, and one data row
  if (lines.length < 2) return null;

  // Find separator line (contains mostly dashes)
  let separatorIndex = -1;
  for (let i = 0; i < Math.min(3, lines.length); i++) {
    const line = lines[i] ?? "";
    if (line.match(/^\|?[\s:]*-+[\s:|-]*\|?$/)) {
      separatorIndex = i;
      break;
    }
  }

  // If no separator found, this might not be a valid table
  // but we can try to parse it anyway
  if (separatorIndex === -1) {
    // Check if all lines look like table rows
    const allLooksLikeRows = lines.every((l) => l.includes("|"));
    if (!allLooksLikeRows) return null;
    separatorIndex = 1; // Assume second line is separator
  }

  const headerLine = lines[separatorIndex - 1] || lines[0];
  const separatorLine = lines[separatorIndex];

  if (!headerLine || !separatorLine) return null;

  // Parse alignments from separator
  const separatorCells = parseCellsFromLine(separatorLine);
  const alignments = separatorCells.map(detectAlignment);

  // Parse header
  const headerCells = parseCellsFromLine(headerLine);
  const header: TableRow = {
    cells: headerCells.map((content, i) => ({
      content,
      align: alignments[i] ?? null,
    })),
  };

  // Parse body rows
  const bodyLines = lines.slice(separatorIndex + 1);
  const rows: TableRow[] = bodyLines
    .filter((line) => line.includes("|") && !line.match(/^[\s|:-]+$/))
    .map((line) => {
      const cells = parseCellsFromLine(line);
      return {
        cells: cells.map((content, i) => ({
          content,
          align: alignments[i] ?? null,
        })),
      };
    });

  return {
    header,
    alignments,
    rows,
  };
}

// ============================================================================
// Malformed Table Recovery
// ============================================================================

function attemptMalformedRecovery(input: string): ParsedTable | null {
  // Try to fix common malformed table issues

  // Issue 1: Missing pipe at start/end of lines
  let fixed = input
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.length === 0) return line;

      // If line contains | but doesn't start with one
      if (trimmed.includes("|") && !trimmed.startsWith("|")) {
        return "| " + trimmed;
      }
      return line;
    })
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.length === 0) return line;

      // If line contains | but doesn't end with one
      if (trimmed.includes("|") && !trimmed.endsWith("|")) {
        return trimmed + " |";
      }
      return line;
    })
    .join("\n");

  // Issue 2: Missing separator line
  const lines = fixed.split("\n").filter((l) => l.trim().length > 0);
  const hasSeparator = lines.some((l) => l.match(/\|[\s:]*-+[\s:|-]*\|/));

  if (!hasSeparator && lines.length >= 1) {
    // Insert a separator after the first line
    const firstLine = lines[0] ?? "";
    const pipeCount = (firstLine.match(/\|/g) || []).length;
    const separator =
      "|" + Array(Math.max(pipeCount - 1, 1)).fill(" --- ").join("|") + "|";
    lines.splice(1, 0, separator);
    fixed = lines.join("\n");
  }

  return parseManually(fixed);
}

// ============================================================================
// Whitespace-Aligned Table Parser
// ============================================================================

function parseWhitespaceAlignedTable(input: string): ParsedTable | null {
  const lines = input.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  // Detect column boundaries by finding consistent whitespace gaps
  // This is for tables that use spaces for alignment instead of pipes

  const firstLine = lines[0] ?? "";

  // Find positions where multiple spaces occur (column boundaries)
  const boundaries: number[] = [0];
  let inGap = false;
  let gapStart = 0;

  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];
    if (char === " " || char === "\t") {
      if (!inGap) {
        inGap = true;
        gapStart = i;
      }
    } else {
      if (inGap && i - gapStart >= 2) {
        // Found a significant gap
        boundaries.push(gapStart + Math.floor((i - gapStart) / 2));
      }
      inGap = false;
    }
  }
  boundaries.push(firstLine.length);

  // Need at least 2 columns
  if (boundaries.length < 3) return null;

  // Extract cells using boundaries
  const extractCells = (line: string): string[] => {
    const cells: string[] = [];
    for (let i = 0; i < boundaries.length - 1; i++) {
      const start = boundaries[i] ?? 0;
      const end = boundaries[i + 1] ?? line.length;
      cells.push(line.substring(start, end).trim());
    }
    return cells;
  };

  // Check if second line looks like a separator
  const secondLine = lines[1] ?? "";
  const isSeparator = secondLine.match(/^[\s-=]+$/);

  const headerCells = extractCells(firstLine);
  const startRow = isSeparator ? 2 : 1;

  const header: TableRow = {
    cells: headerCells.map((content) => ({ content, align: null })),
  };

  const rows: TableRow[] = lines.slice(startRow).map((line) => ({
    cells: extractCells(line).map((content) => ({ content, align: null })),
  }));

  return {
    header,
    alignments: headerCells.map(() => null),
    rows,
  };
}

// ============================================================================
// Main Parser
// ============================================================================

/**
 * Parse a markdown table into a structured format
 *
 * @param input - Markdown table text
 * @returns Parsed table structure
 */
export function parseMarkdownTable(input: string): ParsedTable {
  // Try remark first (handles well-formed tables)
  const remarkResult = parseWithRemark(input);
  if (remarkResult && remarkResult.header.cells.length > 0) {
    return remarkResult;
  }

  // Try manual parsing (handles slightly malformed tables)
  const manualResult = parseManually(input);
  if (manualResult && manualResult.header.cells.length > 0) {
    return manualResult;
  }

  // Try malformed recovery
  const recoveredResult = attemptMalformedRecovery(input);
  if (recoveredResult && recoveredResult.header.cells.length > 0) {
    return recoveredResult;
  }

  // Try whitespace-aligned tables
  const whitespaceResult = parseWhitespaceAlignedTable(input);
  if (whitespaceResult && whitespaceResult.header.cells.length > 0) {
    return whitespaceResult;
  }

  // Return empty table as fallback
  return {
    header: { cells: [] },
    alignments: [],
    rows: [],
  };
}
