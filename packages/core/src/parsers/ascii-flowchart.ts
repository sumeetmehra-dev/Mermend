/**
 * ASCII Flowchart Parser
 *
 * Parses ASCII art flowcharts into a structured format.
 *
 * Pipeline:
 * 1. Grid normalization (2D char array)
 * 2. Box detection (corner chars → flood-fill → extract text)
 * 3. Edge detection (trace lines between boxes)
 * 4. Relationship mapping (build adjacency list)
 * 5. Direction inference (dominant arrow orientation)
 */

import type {
  ParsedFlowchart,
  FlowchartNode,
  FlowchartEdge,
  FlowDirection,
} from "../types.js";

// ============================================================================
// Types
// ============================================================================

interface Position {
  row: number;
  col: number;
}

interface Box {
  topLeft: Position;
  bottomRight: Position;
  text: string;
  id: string;
}

interface GridCell {
  char: string;
  visited: boolean;
  boxId: string | null;
}

// ============================================================================
// Character Classifications
// ============================================================================

// Unicode box drawing characters
const UNICODE_CORNERS = new Set(["┌", "┐", "└", "┘", "╔", "╗", "╚", "╝"]);
const UNICODE_HORIZONTAL = new Set(["─", "═", "━"]);
const UNICODE_VERTICAL = new Set(["│", "║", "┃"]);
const UNICODE_JUNCTIONS = new Set(["├", "┤", "┬", "┴", "┼", "╠", "╣", "╦", "╩", "╬"]);

// Simple ASCII box characters
const SIMPLE_CORNER = "+";
const SIMPLE_HORIZONTAL = "-";
const SIMPLE_VERTICAL = "|";

// Arrow characters
const RIGHT_ARROWS = new Set([">", "→", "▶"]);
const LEFT_ARROWS = new Set(["<", "←", "◀"]);
const DOWN_ARROWS = new Set(["v", "V", "↓", "▼"]);
const UP_ARROWS = new Set(["^", "↑", "▲"]);

function isCorner(char: string): boolean {
  return UNICODE_CORNERS.has(char) || char === SIMPLE_CORNER;
}

function isHorizontalLine(char: string): boolean {
  return UNICODE_HORIZONTAL.has(char) || char === SIMPLE_HORIZONTAL || char === "=";
}

function isVerticalLine(char: string): boolean {
  return UNICODE_VERTICAL.has(char) || char === SIMPLE_VERTICAL;
}

function isArrow(char: string): boolean {
  return (
    RIGHT_ARROWS.has(char) ||
    LEFT_ARROWS.has(char) ||
    DOWN_ARROWS.has(char) ||
    UP_ARROWS.has(char)
  );
}

function getArrowDirection(char: string): "right" | "left" | "down" | "up" | null {
  if (RIGHT_ARROWS.has(char)) return "right";
  if (LEFT_ARROWS.has(char)) return "left";
  if (DOWN_ARROWS.has(char)) return "down";
  if (UP_ARROWS.has(char)) return "up";
  return null;
}

// ============================================================================
// Grid Operations
// ============================================================================

function createGrid(input: string): GridCell[][] {
  const lines = input.split("\n");
  const maxWidth = Math.max(...lines.map((l) => l.length));

  return lines.map((line) => {
    const cells: GridCell[] = [];
    for (let i = 0; i < maxWidth; i++) {
      cells.push({
        char: line[i] || " ",
        visited: false,
        boxId: null,
      });
    }
    return cells;
  });
}

function getCell(grid: GridCell[][], row: number, col: number): GridCell | null {
  if (row < 0 || row >= grid.length) return null;
  const rowData = grid[row];
  if (!rowData || col < 0 || col >= rowData.length) return null;
  return rowData[col] ?? null;
}

function getChar(grid: GridCell[][], row: number, col: number): string {
  const cell = getCell(grid, row, col);
  return cell?.char ?? " ";
}

// ============================================================================
// Box Detection
// ============================================================================

function findTopLeftCorner(
  grid: GridCell[][],
  startRow: number,
  startCol: number
): Position | null {
  const char = getChar(grid, startRow, startCol);

  // Check for Unicode top-left corners
  if (char === "┌" || char === "╔") {
    return { row: startRow, col: startCol };
  }

  // Check for simple + corner (needs context to verify it's top-left)
  if (char === SIMPLE_CORNER) {
    // Must have horizontal line to the right and vertical line below
    const rightChar = getChar(grid, startRow, startCol + 1);
    const belowChar = getChar(grid, startRow + 1, startCol);

    if (isHorizontalLine(rightChar) && isVerticalLine(belowChar)) {
      return { row: startRow, col: startCol };
    }
  }

  return null;
}

function traceBoxBoundary(
  grid: GridCell[][],
  topLeft: Position
): Box | null {
  const { row: startRow, col: startCol } = topLeft;

  // Trace right to find top-right corner
  let col = startCol + 1;
  while (col < (grid[startRow]?.length ?? 0)) {
    const char = getChar(grid, startRow, col);
    if (isCorner(char)) break;
    if (!isHorizontalLine(char)) return null;
    col++;
  }
  const topRightCol = col;

  // Trace down to find bottom-right corner
  let row = startRow + 1;
  while (row < grid.length) {
    const char = getChar(grid, row, topRightCol);
    if (isCorner(char)) break;
    if (!isVerticalLine(char)) return null;
    row++;
  }
  const bottomRow = row;

  // Verify bottom-left corner exists
  const bottomLeftChar = getChar(grid, bottomRow, startCol);
  if (!isCorner(bottomLeftChar)) return null;

  // Extract text from inside the box
  const textLines: string[] = [];
  for (let r = startRow + 1; r < bottomRow; r++) {
    let lineText = "";
    for (let c = startCol + 1; c < topRightCol; c++) {
      lineText += getChar(grid, r, c);
    }
    textLines.push(lineText.trim());
  }

  const text = textLines.filter((l) => l.length > 0).join(" ");

  return {
    topLeft: { row: startRow, col: startCol },
    bottomRight: { row: bottomRow, col: topRightCol },
    text: text || `Node_${startRow}_${startCol}`,
    id: "",
  };
}

function detectBoxes(grid: GridCell[][]): Box[] {
  const boxes: Box[] = [];
  let boxCounter = 0;

  for (let row = 0; row < grid.length; row++) {
    const rowData = grid[row];
    if (!rowData) continue;

    for (let col = 0; col < rowData.length; col++) {
      const cell = rowData[col];
      if (!cell || cell.visited || cell.boxId) continue;

      const topLeft = findTopLeftCorner(grid, row, col);
      if (!topLeft) continue;

      const box = traceBoxBoundary(grid, topLeft);
      if (!box) continue;

      // Generate ID from text or use counter
      const sanitizedText = box.text
        .replace(/[^a-zA-Z0-9]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "")
        .substring(0, 20);

      box.id = sanitizedText || `node${boxCounter}`;
      boxCounter++;

      // Mark cells as belonging to this box
      for (let r = box.topLeft.row; r <= box.bottomRight.row; r++) {
        for (let c = box.topLeft.col; c <= box.bottomRight.col; c++) {
          const gridCell = getCell(grid, r, c);
          if (gridCell) {
            gridCell.boxId = box.id;
            gridCell.visited = true;
          }
        }
      }

      boxes.push(box);
    }
  }

  return boxes;
}

// ============================================================================
// Edge Detection
// ============================================================================

interface TracedEdge {
  fromBox: Box;
  toBox: Box;
  label: string;
  direction: "right" | "left" | "down" | "up";
}

function traceEdgeFrom(
  grid: GridCell[][],
  startRow: number,
  startCol: number,
  boxes: Box[],
  sourceBox: Box
): TracedEdge | null {
  const visited = new Set<string>();
  const queue: Array<{ row: number; col: number; direction: "right" | "left" | "down" | "up" | null }> = [];

  // Initial directions to try based on position relative to box
  const initialDirections: Array<{ dr: number; dc: number; dir: "right" | "left" | "down" | "up" }> = [
    { dr: 0, dc: 1, dir: "right" },
    { dr: 0, dc: -1, dir: "left" },
    { dr: 1, dc: 0, dir: "down" },
    { dr: -1, dc: 0, dir: "up" },
  ];

  for (const { dr, dc, dir } of initialDirections) {
    queue.push({ row: startRow + dr, col: startCol + dc, direction: dir });
  }

  let lastArrowDir: "right" | "left" | "down" | "up" | null = null;

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;

    const { row, col, direction } = current;
    const key = `${row},${col}`;

    if (visited.has(key)) continue;
    visited.add(key);

    const cell = getCell(grid, row, col);
    if (!cell) continue;

    const char = cell.char;

    // Check if we hit another box
    if (cell.boxId && cell.boxId !== sourceBox.id) {
      const targetBox = boxes.find((b) => b.id === cell.boxId);
      if (targetBox) {
        return {
          fromBox: sourceBox,
          toBox: targetBox,
          label: "",
          direction: lastArrowDir || direction || "right",
        };
      }
    }

    // Check for arrow
    const arrowDir = getArrowDirection(char);
    if (arrowDir) {
      lastArrowDir = arrowDir;
    }

    // Continue tracing if on a line or arrow
    if (isHorizontalLine(char) || isVerticalLine(char) || isArrow(char) || char === SIMPLE_CORNER) {
      // Add neighbors based on line direction
      if (isHorizontalLine(char) || arrowDir === "right" || arrowDir === "left") {
        queue.push({ row, col: col + 1, direction: "right" });
        queue.push({ row, col: col - 1, direction: "left" });
      }
      if (isVerticalLine(char) || arrowDir === "down" || arrowDir === "up") {
        queue.push({ row: row + 1, col, direction: "down" });
        queue.push({ row: row - 1, col, direction: "up" });
      }
      // Corners can go any direction
      if (char === SIMPLE_CORNER || UNICODE_JUNCTIONS.has(char)) {
        queue.push({ row, col: col + 1, direction: "right" });
        queue.push({ row, col: col - 1, direction: "left" });
        queue.push({ row: row + 1, col, direction: "down" });
        queue.push({ row: row - 1, col, direction: "up" });
      }
    }
  }

  return null;
}

function detectEdges(grid: GridCell[][], boxes: Box[]): TracedEdge[] {
  const edges: TracedEdge[] = [];
  const foundPairs = new Set<string>();

  for (const box of boxes) {
    // Check cells adjacent to the box boundary
    const { topLeft, bottomRight } = box;

    // Points to check around the box
    const checkPoints: Position[] = [];

    // Right edge
    for (let r = topLeft.row; r <= bottomRight.row; r++) {
      checkPoints.push({ row: r, col: bottomRight.col + 1 });
    }
    // Left edge
    for (let r = topLeft.row; r <= bottomRight.row; r++) {
      checkPoints.push({ row: r, col: topLeft.col - 1 });
    }
    // Bottom edge
    for (let c = topLeft.col; c <= bottomRight.col; c++) {
      checkPoints.push({ row: bottomRight.row + 1, col: c });
    }
    // Top edge
    for (let c = topLeft.col; c <= bottomRight.col; c++) {
      checkPoints.push({ row: topLeft.row - 1, col: c });
    }

    for (const point of checkPoints) {
      const char = getChar(grid, point.row, point.col);
      if (isHorizontalLine(char) || isVerticalLine(char) || isArrow(char)) {
        const edge = traceEdgeFrom(grid, point.row, point.col, boxes, box);
        if (edge) {
          const pairKey = `${edge.fromBox.id}->${edge.toBox.id}`;
          if (!foundPairs.has(pairKey)) {
            foundPairs.add(pairKey);
            edges.push(edge);
          }
        }
      }
    }
  }

  return edges;
}

// ============================================================================
// Direction Inference
// ============================================================================

function inferDirection(edges: TracedEdge[]): FlowDirection {
  let horizontal = 0;
  let vertical = 0;

  for (const edge of edges) {
    if (edge.direction === "right" || edge.direction === "left") {
      horizontal++;
    } else {
      vertical++;
    }
  }

  // Default to TD if no clear winner
  if (horizontal > vertical) {
    return "LR";
  }
  return "TD";
}

// ============================================================================
// Node Shape Detection
// ============================================================================

function detectNodeShape(box: Box, grid: GridCell[][]): FlowchartNode["shape"] {
  const topLeftChar = getChar(grid, box.topLeft.row, box.topLeft.col);

  // Check for rounded corners (could be indicated by specific chars)
  if (topLeftChar === "╭" || topLeftChar === "(" || box.text.startsWith("(")) {
    return "rounded";
  }

  // Check for diamond shape (usually centered text with < > boundaries)
  if (box.text.startsWith("<") && box.text.endsWith(">")) {
    return "diamond";
  }

  // Check for stadium shape
  if (box.text.includes("[[") || box.text.includes("]]")) {
    return "stadium";
  }

  // Default to rectangle
  return "rectangle";
}

// ============================================================================
// Simple Arrow-Based Parsing (Fallback)
// ============================================================================

function parseSimpleArrowSyntax(input: string): ParsedFlowchart | null {
  // Match patterns like [Box1] --> [Box2] or Box1 -> Box2
  const arrowPattern = /\[?([^\[\]>\-]+?)\]?\s*(-{1,3}>|→)\s*\[?([^\[\]>\-]+?)\]?/g;
  const matches: Array<{ from: string; to: string }> = [];

  let match;
  while ((match = arrowPattern.exec(input)) !== null) {
    const from = match[1]?.trim();
    const to = match[3]?.trim();
    if (from && to) {
      matches.push({ from, to });
    }
  }

  if (matches.length === 0) return null;

  // Collect unique nodes
  const nodeMap = new Map<string, FlowchartNode>();
  let nodeCounter = 0;

  for (const { from, to } of matches) {
    if (!nodeMap.has(from)) {
      const id = from.replace(/[^a-zA-Z0-9]/g, "_") || `node${nodeCounter++}`;
      nodeMap.set(from, {
        id,
        label: from,
        shape: "rectangle",
      });
    }
    if (!nodeMap.has(to)) {
      const id = to.replace(/[^a-zA-Z0-9]/g, "_") || `node${nodeCounter++}`;
      nodeMap.set(to, {
        id,
        label: to,
        shape: "rectangle",
      });
    }
  }

  const nodes = Array.from(nodeMap.values());
  const edges: FlowchartEdge[] = matches.map(({ from, to }) => ({
    from: nodeMap.get(from)!.id,
    to: nodeMap.get(to)!.id,
    style: "solid" as const,
    arrow: "arrow" as const,
  }));

  return {
    nodes,
    edges,
    direction: "TD",
  };
}

// ============================================================================
// Main Parser
// ============================================================================

/**
 * Parse an ASCII flowchart into a structured format
 *
 * @param input - ASCII art flowchart text
 * @returns Parsed flowchart structure
 */
export function parseAsciiFlowchart(input: string): ParsedFlowchart {
  const grid = createGrid(input);

  // First, try box-based detection
  const boxes = detectBoxes(grid);

  if (boxes.length >= 2) {
    // We found boxes, detect edges between them
    const tracedEdges = detectEdges(grid, boxes);
    const direction = inferDirection(tracedEdges);

    const nodes: FlowchartNode[] = boxes.map((box) => ({
      id: box.id,
      label: box.text,
      shape: detectNodeShape(box, grid),
      position: {
        row: box.topLeft.row,
        col: box.topLeft.col,
        width: box.bottomRight.col - box.topLeft.col,
        height: box.bottomRight.row - box.topLeft.row,
      },
    }));

    const edges: FlowchartEdge[] = tracedEdges.map((te) => ({
      from: te.fromBox.id,
      to: te.toBox.id,
      label: te.label || undefined,
      style: "solid",
      arrow: "arrow",
    }));

    return { nodes, edges, direction };
  }

  // Fallback: try simple arrow-based syntax
  const simpleResult = parseSimpleArrowSyntax(input);
  if (simpleResult) {
    return simpleResult;
  }

  // Last resort: return empty structure
  return {
    nodes: [],
    edges: [],
    direction: "TD",
  };
}
