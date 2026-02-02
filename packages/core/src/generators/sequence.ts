/**
 * Mermaid Sequence Diagram Generator
 *
 * Converts parsed sequence diagram structures to valid Mermaid syntax.
 */

import type {
  ParsedSequenceDiagram,
  SequenceParticipant,
  SequenceMessage,
} from "../types.js";

// ============================================================================
// Arrow Syntax
// ============================================================================

function getArrowSyntax(message: SequenceMessage): string {
  const { type, arrowHead } = message;

  // Solid vs dashed
  const lineStyle = type === "dashed" ? "--" : "-";

  // Arrow head style
  const head = arrowHead === "filled" ? ">>" : ">";

  return `${lineStyle}${head}`;
}

// ============================================================================
// Escaping
// ============================================================================

function escapeParticipantName(name: string): string {
  // If name contains spaces or special chars, it needs quoting
  if (name.match(/[\s"':;,<>]/)) {
    // Escape internal quotes
    const escaped = name.replace(/"/g, '\\"');
    return `"${escaped}"`;
  }
  return name;
}

function sanitizeParticipantId(id: string): string {
  // Ensure valid identifier
  return id
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .replace(/^[0-9]/, "_$&") // Can't start with number
    || "participant";
}

function escapeMessage(message: string): string {
  // Messages can contain most characters, but we escape some
  return message
    .replace(/\n/g, " ")
    .trim();
}

// ============================================================================
// Generator Options
// ============================================================================

export interface SequenceGeneratorOptions {
  /** Always include explicit participant declarations */
  explicitParticipants?: boolean;
  /** Add autonumber to messages */
  autonumber?: boolean;
  /** Title for the diagram */
  title?: string;
}

// ============================================================================
// Main Generator
// ============================================================================

/**
 * Generate Mermaid sequence diagram syntax from a parsed structure
 *
 * @param parsed - Parsed sequence diagram structure
 * @param options - Generation options
 * @returns Valid Mermaid sequence diagram code
 */
export function generateSequenceDiagram(
  parsed: ParsedSequenceDiagram,
  options: SequenceGeneratorOptions = {}
): string {
  const {
    explicitParticipants = true,
    autonumber = false,
    title,
  } = options;

  const lines: string[] = [];

  // Directive
  lines.push("sequenceDiagram");

  // Title if provided
  if (title) {
    lines.push(`    title ${title}`);
  }

  // Autonumber if requested
  if (autonumber) {
    lines.push("    autonumber");
  }

  // Empty diagram check
  if (parsed.participants.length === 0 && parsed.messages.length === 0) {
    lines.push("    %% Empty diagram");
    return lines.join("\n");
  }

  // Create ID to name mapping for participants
  const idToParticipant = new Map<string, SequenceParticipant>();
  for (const p of parsed.participants) {
    idToParticipant.set(p.id, p);
  }

  // Participant declarations
  if (explicitParticipants && parsed.participants.length > 0) {
    for (const participant of parsed.participants) {
      const safeId = sanitizeParticipantId(participant.id);
      const displayName = escapeParticipantName(participant.name);

      // Use 'actor' or 'participant' keyword based on type
      const keyword = participant.type === "actor" ? "actor" : "participant";

      // If the ID differs from display name, use 'as' syntax
      if (safeId !== participant.name && !participant.name.match(/[\s"':;,<>]/)) {
        lines.push(`    ${keyword} ${safeId} as ${displayName}`);
      } else if (safeId !== participant.name) {
        lines.push(`    ${keyword} ${safeId} as ${displayName}`);
      } else {
        lines.push(`    ${keyword} ${safeId}`);
      }
    }

    // Add blank line after participants
    if (parsed.messages.length > 0) {
      lines.push("");
    }
  }

  // Messages
  for (const message of parsed.messages) {
    const fromId = sanitizeParticipantId(message.from);
    const toId = sanitizeParticipantId(message.to);
    const arrow = getArrowSyntax(message);
    const msgText = escapeMessage(message.message);

    lines.push(`    ${fromId}${arrow}${toId}: ${msgText}`);
  }

  return lines.join("\n");
}
