/**
 * Sequence Diagram Parser
 *
 * Parses ASCII sequence diagrams into a structured format.
 * Handles various ASCII representations of sequence diagrams.
 */

import type {
  ParsedSequenceDiagram,
  SequenceParticipant,
  SequenceMessage,
} from "../types.js";

// ============================================================================
// Pattern Definitions
// ============================================================================

// Message patterns
const MESSAGE_PATTERNS = [
  // Standard: A ->> B: message or A -->> B: message
  /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(--?>>?|->|-->|→|⟶)\s*([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/gm,
  // Without message: A -> B
  /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(--?>>?|->|-->|→|⟶)\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/gm,
  // With brackets: [A] --> [B]: message
  /^\s*\[([^\]]+)\]\s*(--?>>?|->|-->|→|⟶)\s*\[([^\]]+)\]\s*:?\s*(.*)$/gm,
];

// Arrow type detection
const ARROW_TYPES: Record<string, { type: SequenceMessage["type"]; arrowHead: SequenceMessage["arrowHead"] }> = {
  "->>": { type: "solid", arrowHead: "filled" },
  "-->>": { type: "dashed", arrowHead: "filled" },
  "->": { type: "solid", arrowHead: "open" },
  "-->": { type: "dashed", arrowHead: "open" },
  "→": { type: "solid", arrowHead: "filled" },
  "⟶": { type: "solid", arrowHead: "filled" },
};

// ============================================================================
// Helper Functions
// ============================================================================

function normalizeParticipantId(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function getArrowType(arrow: string): { type: SequenceMessage["type"]; arrowHead: SequenceMessage["arrowHead"] } {
  return ARROW_TYPES[arrow] || { type: "solid", arrowHead: "filled" };
}

// ============================================================================
// ASCII Grid-Based Parsing
// ============================================================================

interface ColumnInfo {
  name: string;
  id: string;
  startCol: number;
  endCol: number;
}

function detectColumnBasedSequence(input: string): ParsedSequenceDiagram | null {
  const lines = input.split("\n");
  if (lines.length < 3) return null;

  // Look for participant boxes or names at the top
  const firstLines = lines.slice(0, 5).join("\n");

  // Check for box-style participants: ┌─────┐ or +-----+
  const boxPattern = /[┌+][-─]+[┐+]/g;
  const boxes = firstLines.match(boxPattern);

  if (!boxes || boxes.length < 2) return null;

  // Extract participant names from boxes
  const participants: SequenceParticipant[] = [];
  const columns: ColumnInfo[] = [];

  // Find the line with names (usually after the top border)
  let nameLineIndex = -1;
  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const line = lines[i] ?? "";
    if (line.includes("|") || line.includes("│")) {
      nameLineIndex = i;
      break;
    }
  }

  if (nameLineIndex === -1) return null;

  const nameLine = lines[nameLineIndex] ?? "";
  // Extract names between | or │
  const namePattern = /[|│]\s*([^|│]+?)\s*(?=[|│])/g;
  let match;
  let colIndex = 0;

  while ((match = namePattern.exec(nameLine)) !== null) {
    const name = match[1]?.trim();
    if (name && name.length > 0 && !name.match(/^[-─]+$/)) {
      const id = normalizeParticipantId(name);
      participants.push({
        id: id || `participant${colIndex}`,
        name,
        type: "participant",
      });
      columns.push({
        name,
        id: id || `participant${colIndex}`,
        startCol: match.index,
        endCol: match.index + match[0].length,
      });
      colIndex++;
    }
  }

  if (participants.length < 2) return null;

  // Now scan for messages (lines with arrows)
  const messages: SequenceMessage[] = [];

  for (let i = nameLineIndex + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";

    // Look for arrows in the line
    const arrowMatch = line.match(/([<\-─→>]+)/);
    if (!arrowMatch) continue;

    const arrowPos = line.indexOf(arrowMatch[0]);
    const arrowEnd = arrowPos + arrowMatch[0].length;

    // Determine direction based on arrow characters
    const arrow = arrowMatch[0];
    const isLeftward = arrow.includes("<") || arrow.includes("←");

    // Find which columns the arrow spans
    let fromCol: ColumnInfo | undefined;
    let toCol: ColumnInfo | undefined;

    for (const col of columns) {
      const colCenter = (col.startCol + col.endCol) / 2;
      if (Math.abs(arrowPos - colCenter) < 15) {
        fromCol = col;
      }
      if (Math.abs(arrowEnd - colCenter) < 15) {
        toCol = col;
      }
    }

    if (fromCol && toCol && fromCol.id !== toCol.id) {
      // Try to extract message text
      let messageText = "";
      const afterArrow = line.substring(arrowEnd).trim();
      if (afterArrow.startsWith(":")) {
        messageText = afterArrow.substring(1).trim();
      } else if (afterArrow.length > 0 && !afterArrow.match(/^[|│]/)) {
        messageText = afterArrow;
      }

      // Check the next line for message text too
      const nextLine = lines[i + 1];
      if (!messageText && nextLine) {
        const trimmed = nextLine.trim();
        if (trimmed && !trimmed.match(/^[|│┌┐└┘+\-─]/)) {
          messageText = trimmed;
        }
      }

      const actualFrom = isLeftward ? toCol : fromCol;
      const actualTo = isLeftward ? fromCol : toCol;

      messages.push({
        from: actualFrom.id,
        to: actualTo.id,
        message: messageText || "message",
        type: arrow.includes("--") ? "dashed" : "solid",
        arrowHead: "filled",
      });
    }
  }

  if (messages.length === 0) return null;

  return { participants, messages };
}

// ============================================================================
// Text-Based Parsing
// ============================================================================

function parseTextBasedSequence(input: string): ParsedSequenceDiagram {
  const participants = new Map<string, SequenceParticipant>();
  const messages: SequenceMessage[] = [];

  // First pass: find explicit participant/actor declarations
  const participantRegex = /^\s*(participant|actor)\s+["']?([^"'\n]+?)["']?\s*$/gim;
  let match;

  while ((match = participantRegex.exec(input)) !== null) {
    const type = match[1]?.toLowerCase() as "participant" | "actor";
    const name = match[2]?.trim();
    if (name) {
      const id = normalizeParticipantId(name);
      if (!participants.has(id)) {
        participants.set(id, { id, name, type: type || "participant" });
      }
    }
  }

  // Second pass: find messages and implicit participants
  const lines = input.split("\n");

  for (const line of lines) {
    // Try each message pattern
    for (const pattern of MESSAGE_PATTERNS) {
      pattern.lastIndex = 0;
      const msgMatch = pattern.exec(line);

      if (msgMatch) {
        const fromName = msgMatch[1]?.trim() ?? "";
        const arrow = msgMatch[2] ?? "->";
        const toName = msgMatch[3]?.trim() ?? "";
        const message = msgMatch[4]?.trim() || "";

        const fromId = normalizeParticipantId(fromName);
        const toId = normalizeParticipantId(toName);

        // Add implicit participants
        if (fromId && !participants.has(fromId)) {
          participants.set(fromId, {
            id: fromId,
            name: fromName,
            type: "participant",
          });
        }
        if (toId && !participants.has(toId)) {
          participants.set(toId, {
            id: toId,
            name: toName,
            type: "participant",
          });
        }

        if (fromId && toId) {
          const arrowType = getArrowType(arrow);
          messages.push({
            from: fromId,
            to: toId,
            message: message || "message",
            ...arrowType,
          });
        }

        break; // Only match one pattern per line
      }
    }
  }

  return {
    participants: Array.from(participants.values()),
    messages,
  };
}

// ============================================================================
// Main Parser
// ============================================================================

/**
 * Parse an ASCII sequence diagram into a structured format
 *
 * @param input - ASCII sequence diagram text
 * @returns Parsed sequence diagram structure
 */
export function parseSequenceDiagram(input: string): ParsedSequenceDiagram {
  // First, try column-based ASCII art parsing
  const columnResult = detectColumnBasedSequence(input);
  if (columnResult && columnResult.participants.length >= 2) {
    return columnResult;
  }

  // Fall back to text-based parsing
  return parseTextBasedSequence(input);
}
