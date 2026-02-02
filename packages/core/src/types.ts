/**
 * Core types for Mermend diagram parsing and generation
 */

// ============================================================================
// Diagram Detection Types
// ============================================================================

/**
 * Supported diagram types that Mermend can detect and process
 */
export type DiagramType =
  | "ascii-flowchart"
  | "sequence-diagram"
  | "markdown-table"
  | "mermaid"
  | "unknown";

/**
 * Subtypes for more specific diagram identification
 */
export type DiagramSubtype =
  | "unicode-box" // Uses ┌┐└┘ characters
  | "simple-box" // Uses +---+ characters
  | "arrow-based" // Uses --> or -> without boxes
  | "participant-based" // Sequence with participant keyword
  | "actor-based" // Sequence with actor keyword
  | "arrow-sequence" // Sequence with ->> arrows
  | "pipe-table" // Standard |...| tables
  | "mermaid-flowchart"
  | "mermaid-sequence"
  | "mermaid-malformed"
  | null;

/**
 * Result of diagram type detection
 */
export interface DetectionResult {
  /** The detected diagram type */
  type: DiagramType;
  /** More specific subtype if identifiable */
  subtype: DiagramSubtype;
  /** Confidence score from 0 to 1 */
  confidence: number;
  /** Detected issues or patterns that influenced the detection */
  signals: string[];
}

// ============================================================================
// Parsed Diagram Structures
// ============================================================================

/**
 * A node in a flowchart diagram
 */
export interface FlowchartNode {
  /** Unique identifier for the node */
  id: string;
  /** Display label/text for the node */
  label: string;
  /** Node shape type */
  shape: "rectangle" | "rounded" | "diamond" | "circle" | "stadium";
  /** Original position in the source (for debugging) */
  position?: {
    row: number;
    col: number;
    width: number;
    height: number;
  };
}

/**
 * An edge connecting two nodes in a flowchart
 */
export interface FlowchartEdge {
  /** Source node ID */
  from: string;
  /** Target node ID */
  to: string;
  /** Optional label on the edge */
  label?: string;
  /** Edge style */
  style: "solid" | "dotted" | "thick";
  /** Arrow type */
  arrow: "arrow" | "none" | "circle" | "cross";
}

/**
 * Flow direction for flowcharts
 */
export type FlowDirection = "TD" | "TB" | "LR" | "RL" | "BT";

/**
 * Parsed flowchart structure
 */
export interface ParsedFlowchart {
  /** All nodes in the flowchart */
  nodes: FlowchartNode[];
  /** All edges connecting nodes */
  edges: FlowchartEdge[];
  /** Detected flow direction */
  direction: FlowDirection;
}

/**
 * A participant/actor in a sequence diagram
 */
export interface SequenceParticipant {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Type of participant */
  type: "participant" | "actor";
}

/**
 * A message in a sequence diagram
 */
export interface SequenceMessage {
  /** Sender participant ID */
  from: string;
  /** Receiver participant ID */
  to: string;
  /** Message text */
  message: string;
  /** Arrow/line type */
  type: "solid" | "dashed" | "async";
  /** Whether arrow has open or closed head */
  arrowHead: "filled" | "open";
}

/**
 * Parsed sequence diagram structure
 */
export interface ParsedSequenceDiagram {
  /** All participants in order of appearance */
  participants: SequenceParticipant[];
  /** All messages in order */
  messages: SequenceMessage[];
}

/**
 * A cell in a markdown table
 */
export interface TableCell {
  /** Cell content */
  content: string;
  /** Text alignment */
  align: "left" | "center" | "right" | null;
}

/**
 * A row in a markdown table
 */
export interface TableRow {
  /** Cells in the row */
  cells: TableCell[];
}

/**
 * Parsed markdown table structure
 */
export interface ParsedTable {
  /** Header row */
  header: TableRow;
  /** Alignment row indicators */
  alignments: ("left" | "center" | "right" | null)[];
  /** Body rows */
  rows: TableRow[];
}

// ============================================================================
// Processing Results
// ============================================================================

/**
 * Result of parsing any diagram type
 */
export type ParseResult =
  | { type: "flowchart"; data: ParsedFlowchart }
  | { type: "sequence"; data: ParsedSequenceDiagram }
  | { type: "table"; data: ParsedTable }
  | { type: "error"; error: string };

/**
 * Validation issue found in Mermaid syntax
 */
export interface ValidationIssue {
  /** Issue severity */
  severity: "error" | "warning";
  /** Human-readable message */
  message: string;
  /** Line number (1-indexed) if applicable */
  line?: number;
  /** Column number (1-indexed) if applicable */
  column?: number;
  /** The problematic text snippet */
  snippet?: string;
  /** Suggested fix if available */
  suggestion?: string;
}

/**
 * Result of Mermaid validation
 */
export interface ValidationResult {
  /** Whether the syntax is valid */
  valid: boolean;
  /** List of issues found */
  issues: ValidationIssue[];
}

/**
 * A fix applied to Mermaid syntax
 */
export interface AppliedFix {
  /** What was fixed */
  description: string;
  /** Original text */
  original: string;
  /** Replacement text */
  replacement: string;
  /** Line number where fix was applied */
  line?: number;
}

/**
 * Result of fixing Mermaid syntax
 */
export interface FixResult {
  /** The corrected Mermaid code */
  output: string;
  /** List of fixes that were applied */
  fixes: AppliedFix[];
  /** Whether any changes were made */
  changed: boolean;
}

// ============================================================================
// Main API Types
// ============================================================================

/**
 * Options for the fix operation
 */
export interface FixOptions {
  /** Force a specific input type (skip detection) */
  inputType?: DiagramType;
  /** Force a specific output direction for flowcharts */
  direction?: FlowDirection;
  /** Whether to validate the output */
  validate?: boolean;
  /** Whether to apply syntax fixes to existing Mermaid */
  fixMermaid?: boolean;
}

/**
 * Complete result of the fix operation
 */
export interface MermendResult {
  /** The generated Mermaid code */
  mermaid: string;
  /** Detection results */
  detection: DetectionResult;
  /** Parse result (if applicable) */
  parsed?: ParseResult;
  /** Fixes applied (if any) */
  fixes?: AppliedFix[];
  /** Validation result (if validation was enabled) */
  validation?: ValidationResult;
}
