/**
 * Mermaid Flowchart Generator
 *
 * Converts parsed flowchart structures to valid Mermaid syntax.
 */

import type { ParsedFlowchart, FlowchartNode, FlowchartEdge } from "../types.js";

// ============================================================================
// Node Shape Syntax
// ============================================================================

interface ShapeSyntax {
  open: string;
  close: string;
}

const SHAPE_SYNTAX: Record<FlowchartNode["shape"], ShapeSyntax> = {
  rectangle: { open: "[", close: "]" },
  rounded: { open: "(", close: ")" },
  diamond: { open: "{", close: "}" },
  circle: { open: "((", close: "))" },
  stadium: { open: "([", close: "])" },
};

// ============================================================================
// Edge Syntax
// ============================================================================

function getEdgeSyntax(edge: FlowchartEdge): string {
  const { style, arrow } = edge;

  // Base connector
  let connector = "--";

  if (style === "dotted") {
    connector = "-.";
  } else if (style === "thick") {
    connector = "==";
  }

  // Arrow head
  if (arrow === "arrow") {
    if (style === "dotted") {
      connector += "->";
    } else if (style === "thick") {
      connector += ">";
    } else {
      connector += ">";
    }
  } else if (arrow === "none") {
    if (style === "dotted") {
      connector += "-";
    } else if (style === "thick") {
      connector += "=";
    } else {
      connector += "-";
    }
  } else if (arrow === "circle") {
    connector += "o";
  } else if (arrow === "cross") {
    connector += "x";
  }

  return connector;
}

// ============================================================================
// Label Escaping
// ============================================================================

function escapeLabel(label: string): string {
  // Escape special characters that would break Mermaid syntax
  let escaped = label
    // Handle quotes - wrap in quotes if needed
    .replace(/"/g, "#quot;")
    // Escape special markdown/mermaid characters
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // If label contains special chars or spaces, may need quotes
  if (escaped.includes("|") || escaped.includes("[") || escaped.includes("]")) {
    // Use the escaped version directly, Mermaid handles it
    escaped = escaped.replace(/\|/g, "#124;");
    escaped = escaped.replace(/\[/g, "#91;");
    escaped = escaped.replace(/\]/g, "#93;");
  }

  return escaped;
}

function sanitizeId(id: string): string {
  // Mermaid node IDs can't have spaces or special characters
  return id
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    || "node";
}

// ============================================================================
// Generator Options
// ============================================================================

export interface FlowchartGeneratorOptions {
  /** Override the detected direction */
  direction?: ParsedFlowchart["direction"];
  /** Add comments for readability */
  addComments?: boolean;
  /** Use subgraph for grouping (future feature) */
  useSubgraphs?: boolean;
}

// ============================================================================
// Main Generator
// ============================================================================

/**
 * Generate Mermaid flowchart syntax from a parsed structure
 *
 * @param parsed - Parsed flowchart structure
 * @param options - Generation options
 * @returns Valid Mermaid flowchart code
 */
export function generateFlowchart(
  parsed: ParsedFlowchart,
  options: FlowchartGeneratorOptions = {}
): string {
  const { direction = parsed.direction, addComments = false } = options;

  const lines: string[] = [];

  // Directive
  lines.push(`flowchart ${direction}`);

  if (parsed.nodes.length === 0 && parsed.edges.length === 0) {
    // Empty diagram
    lines.push("    %% Empty diagram");
    return lines.join("\n");
  }

  // Build a set of node IDs that appear in edges
  const nodesInEdges = new Set<string>();
  for (const edge of parsed.edges) {
    nodesInEdges.add(edge.from);
    nodesInEdges.add(edge.to);
  }

  // Create a map for quick node lookup
  const nodeMap = new Map<string, FlowchartNode>();
  for (const node of parsed.nodes) {
    nodeMap.set(node.id, node);
  }

  // Track which nodes have been defined
  const definedNodes = new Set<string>();

  // Add comments section for nodes if requested
  if (addComments && parsed.nodes.length > 0) {
    lines.push("    %% Nodes");
  }

  // Define standalone nodes (not in any edge)
  for (const node of parsed.nodes) {
    if (!nodesInEdges.has(node.id)) {
      const safeId = sanitizeId(node.id);
      const shape = SHAPE_SYNTAX[node.shape];
      const label = escapeLabel(node.label);
      lines.push(`    ${safeId}${shape.open}${label}${shape.close}`);
      definedNodes.add(node.id);
    }
  }

  // Add comments section for edges if requested
  if (addComments && parsed.edges.length > 0) {
    lines.push("    %% Connections");
  }

  // Generate edges with inline node definitions
  for (const edge of parsed.edges) {
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);

    const fromId = sanitizeId(edge.from);
    const toId = sanitizeId(edge.to);

    // Build from node part
    let fromPart = fromId;
    if (fromNode && !definedNodes.has(edge.from)) {
      const shape = SHAPE_SYNTAX[fromNode.shape];
      const label = escapeLabel(fromNode.label);
      fromPart = `${fromId}${shape.open}${label}${shape.close}`;
      definedNodes.add(edge.from);
    }

    // Build to node part
    let toPart = toId;
    if (toNode && !definedNodes.has(edge.to)) {
      const shape = SHAPE_SYNTAX[toNode.shape];
      const label = escapeLabel(toNode.label);
      toPart = `${toId}${shape.open}${label}${shape.close}`;
      definedNodes.add(edge.to);
    }

    // Build edge
    const connector = getEdgeSyntax(edge);

    if (edge.label) {
      // Edge with label
      const edgeLabel = escapeLabel(edge.label);
      lines.push(`    ${fromPart} ${connector}|${edgeLabel}| ${toPart}`);
    } else {
      lines.push(`    ${fromPart} ${connector} ${toPart}`);
    }
  }

  return lines.join("\n");
}
