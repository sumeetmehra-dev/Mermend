/**
 * Diagram Type Detector
 *
 * Uses scoring-based detection with regex patterns to identify diagram types
 * from raw text input.
 */

import type { DetectionResult, DiagramType, DiagramSubtype } from "./types.js";

// ============================================================================
// Pattern Definitions
// ============================================================================

interface PatternScore {
  pattern: RegExp;
  score: number;
  signal: string;
}

// ASCII Box characters (Unicode)
const UNICODE_BOX_PATTERNS: PatternScore[] = [
  { pattern: /[┌┐└┘]/g, score: 0.3, signal: "unicode-box-corners" },
  { pattern: /[├┤┬┴┼]/g, score: 0.2, signal: "unicode-box-junctions" },
  { pattern: /[─│]/g, score: 0.15, signal: "unicode-box-lines" },
  { pattern: /[═║╔╗╚╝]/g, score: 0.25, signal: "unicode-double-box" },
];

// ASCII Box characters (Simple)
const SIMPLE_BOX_PATTERNS: PatternScore[] = [
  { pattern: /\+[-]+\+/g, score: 0.25, signal: "simple-box-horizontal" },
  { pattern: /\|[^|]+\|/g, score: 0.15, signal: "simple-box-vertical" },
  { pattern: /\+-+\+/g, score: 0.2, signal: "simple-box-corner" },
];

// Arrow patterns
const ARROW_PATTERNS: PatternScore[] = [
  { pattern: /-->/g, score: 0.2, signal: "arrow-standard" },
  { pattern: /->/g, score: 0.15, signal: "arrow-simple" },
  { pattern: /←|→|↑|↓|↔/g, score: 0.2, signal: "arrow-unicode" },
  { pattern: /<--/g, score: 0.15, signal: "arrow-reverse" },
  { pattern: /[v^]/g, score: 0.05, signal: "arrow-ascii-vertical" },
];

// Sequence diagram patterns
const SEQUENCE_PATTERNS: PatternScore[] = [
  { pattern: /\bparticipant\b/gi, score: 0.4, signal: "sequence-participant" },
  { pattern: /\bactor\b/gi, score: 0.4, signal: "sequence-actor" },
  { pattern: /->>/g, score: 0.35, signal: "sequence-async-arrow" },
  { pattern: /-->>|-->/g, score: 0.25, signal: "sequence-dashed-arrow" },
  { pattern: /:\s*[A-Za-z]/g, score: 0.1, signal: "sequence-message-colon" },
];

// Markdown table patterns
const TABLE_PATTERNS: PatternScore[] = [
  { pattern: /^\s*\|.+\|/gm, score: 0.3, signal: "table-pipe-row" },
  { pattern: /\|[-:]+\|/g, score: 0.4, signal: "table-separator" },
  { pattern: /\|\s*:?-+:?\s*\|/g, score: 0.35, signal: "table-alignment" },
];

// Mermaid-specific patterns (including common AI errors)
const MERMAID_PATTERNS: PatternScore[] = [
  { pattern: /^(graph|flowchart)\s+(TD|TB|LR|RL|BT)/gm, score: 0.5, signal: "mermaid-directive" },
  { pattern: /^sequenceDiagram/gm, score: 0.5, signal: "mermaid-sequence" },
  { pattern: /^classDiagram/gm, score: 0.5, signal: "mermaid-class" },
  { pattern: /^gantt/gm, score: 0.5, signal: "mermaid-gantt" },
  { pattern: /^erDiagram/gm, score: 0.5, signal: "mermaid-er" },
  { pattern: /^pie/gm, score: 0.5, signal: "mermaid-pie" },
  { pattern: /\[\[.+?\]\]/g, score: 0.15, signal: "mermaid-malformed-brackets" },
  { pattern: /----+>/g, score: 0.2, signal: "mermaid-malformed-arrow" },
  { pattern: /subgraph\s+/g, score: 0.3, signal: "mermaid-subgraph" },
];

// ============================================================================
// Detection Logic
// ============================================================================

interface ScoreAccumulator {
  score: number;
  signals: string[];
  matchCount: number;
}

function calculatePatternScore(
  input: string,
  patterns: PatternScore[]
): ScoreAccumulator {
  const result: ScoreAccumulator = { score: 0, signals: [], matchCount: 0 };

  for (const { pattern, score, signal } of patterns) {
    // Reset regex state
    pattern.lastIndex = 0;
    const matches = input.match(pattern);
    if (matches && matches.length > 0) {
      // Diminishing returns for multiple matches
      const matchScore = score * Math.min(matches.length, 5) * 0.3;
      result.score += score + matchScore;
      result.signals.push(`${signal}(${matches.length})`);
      result.matchCount += matches.length;
    }
  }

  return result;
}

function detectSubtype(
  type: DiagramType,
  signals: string[]
): DiagramSubtype {
  const signalStr = signals.join(",");

  switch (type) {
    case "ascii-flowchart":
      if (signalStr.includes("unicode-box")) return "unicode-box";
      if (signalStr.includes("simple-box")) return "simple-box";
      return "arrow-based";

    case "sequence-diagram":
      if (signalStr.includes("sequence-participant")) return "participant-based";
      if (signalStr.includes("sequence-actor")) return "actor-based";
      return "arrow-sequence";

    case "markdown-table":
      return "pipe-table";

    case "mermaid":
      if (signalStr.includes("mermaid-malformed")) return "mermaid-malformed";
      if (signalStr.includes("mermaid-sequence")) return "mermaid-sequence";
      if (signalStr.includes("mermaid-directive")) return "mermaid-flowchart";
      return "mermaid-flowchart";

    default:
      return null;
  }
}

/**
 * Detect the type of diagram from raw text input
 *
 * @param input - Raw text that may contain a diagram
 * @returns Detection result with type, subtype, confidence, and signals
 */
export function detect(input: string): DetectionResult {
  if (!input || input.trim().length === 0) {
    return {
      type: "unknown",
      subtype: null,
      confidence: 0,
      signals: ["empty-input"],
    };
  }

  // Calculate scores for each category
  const unicodeBoxScore = calculatePatternScore(input, UNICODE_BOX_PATTERNS);
  const simpleBoxScore = calculatePatternScore(input, SIMPLE_BOX_PATTERNS);
  const arrowScore = calculatePatternScore(input, ARROW_PATTERNS);
  const sequenceScore = calculatePatternScore(input, SEQUENCE_PATTERNS);
  const tableScore = calculatePatternScore(input, TABLE_PATTERNS);
  const mermaidScore = calculatePatternScore(input, MERMAID_PATTERNS);

  // Combine box scores for flowchart detection
  const flowchartScore: ScoreAccumulator = {
    score:
      unicodeBoxScore.score +
      simpleBoxScore.score +
      arrowScore.score * 0.5, // Arrows contribute less on their own
    signals: [
      ...unicodeBoxScore.signals,
      ...simpleBoxScore.signals,
      ...arrowScore.signals,
    ],
    matchCount:
      unicodeBoxScore.matchCount +
      simpleBoxScore.matchCount +
      arrowScore.matchCount,
  };

  // Build candidates with their scores
  const candidates: Array<{
    type: DiagramType;
    score: number;
    signals: string[];
  }> = [
    { type: "ascii-flowchart", score: flowchartScore.score, signals: flowchartScore.signals },
    { type: "sequence-diagram", score: sequenceScore.score, signals: sequenceScore.signals },
    { type: "markdown-table", score: tableScore.score, signals: tableScore.signals },
    { type: "mermaid", score: mermaidScore.score, signals: mermaidScore.signals },
  ];

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  const best = candidates[0];
  const secondBest = candidates[1];

  // If no significant patterns found
  if (!best || best.score < 0.15) {
    return {
      type: "unknown",
      subtype: null,
      confidence: 0,
      signals: ["no-significant-patterns"],
    };
  }

  // Calculate confidence based on score and gap to second place
  const scoreGap = secondBest ? best.score - secondBest.score : best.score;
  const confidence = Math.min(
    (best.score * 0.5 + scoreGap * 0.5) / 1.5,
    1
  );

  return {
    type: best.type,
    subtype: detectSubtype(best.type, best.signals),
    confidence: Math.round(confidence * 100) / 100,
    signals: best.signals,
  };
}

/**
 * Check if the input looks like it might be Mermaid with errors
 * (useful for deciding whether to fix vs convert)
 */
export function isMalformedMermaid(input: string): boolean {
  const mermaidScore = calculatePatternScore(input, MERMAID_PATTERNS);
  return (
    mermaidScore.signals.some((s) => s.includes("mermaid-malformed")) ||
    (mermaidScore.score > 0.3 && mermaidScore.signals.some((s) => s.includes("mermaid-")))
  );
}

/**
 * Check if input appears to be valid Mermaid (not malformed)
 */
export function isValidMermaidSyntax(input: string): boolean {
  const result = detect(input);
  return (
    result.type === "mermaid" &&
    result.subtype !== "mermaid-malformed" &&
    result.confidence > 0.4
  );
}
