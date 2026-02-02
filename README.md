# Mermend

**AI-Generated Diagram Fixer** - Fix broken ASCII diagrams, malformed Mermaid syntax, and misaligned tables.

[![npm version](https://badge.fury.io/js/@mermend%2Fcore.svg)](https://www.npmjs.com/package/@mermend/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![CI](https://github.com/sumeetmehra/mermend/actions/workflows/ci.yml/badge.svg)](https://github.com/sumeetmehra/mermend/actions)

---

## The Problem

AI models frequently generate broken diagrams:

```
┌─────────┐     ┌─────────┐
│  Start  │────>│   End   │
└─────────┘     └─────────┘
```

Or malformed Mermaid with common errors:

```mermaid
[[A]] ----> [[B]]  // Wrong brackets, too many dashes
```

**Mermend** automatically detects and fixes these issues, producing valid, renderable Mermaid diagrams.

---

## Features

- **Smart Detection** - Automatically identifies ASCII flowcharts, sequence diagrams, tables, and Mermaid syntax
- **ASCII Art Parsing** - Converts box-and-arrow ASCII art to Mermaid flowcharts
- **Syntax Fixing** - Corrects common AI mistakes (extra dashes, wrong brackets, missing directives)
- **Multi-Platform** - Available as CLI, VS Code extension, and MCP server
- **TypeScript** - Full type safety and excellent IDE support

---

## Quick Start

### Installation

```bash
# Core library
npm install @mermend/core

# CLI tool
npm install -g @mermend/cli

# Or use directly with npx
npx @mermend/cli fix diagram.txt
```

### Basic Usage

```typescript
import { fix } from '@mermend/core';

// Fix ASCII flowchart
const result = fix(`
  ┌─────────┐     ┌─────────┐
  │  Start  │────>│   End   │
  └─────────┘     └─────────┘
`);

console.log(result.mermaid);
// flowchart LR
//     Start[Start] --> End[End]
```

### CLI Usage

```bash
# Fix a diagram file
mermend fix diagram.txt -o output.mmd

# Fix from stdin
echo "[Box1] --> [Box2]" | mermend fix

# Detect diagram type
mermend detect mystery.txt

# Validate Mermaid syntax
mermend validate chart.mmd

# Output as JSON
mermend fix diagram.txt --json
```

### MCP Server (for Claude)

Add to your Claude configuration:

```json
{
  "mcpServers": {
    "mermend": {
      "command": "npx",
      "args": ["-y", "@mermend/mcp"]
    }
  }
}
```

Available tools:
- `fix_diagram` - Convert broken diagrams to valid Mermaid
- `detect_diagram_type` - Identify diagram type and confidence
- `validate_mermaid` - Check Mermaid syntax validity
- `fix_mermaid_syntax` - Auto-fix Mermaid syntax errors

### VS Code Extension

Install from the VS Code Marketplace (coming soon) or build locally:

```bash
cd packages/vscode
pnpm run package
code --install-extension mermend-vscode-0.0.1.vsix
```

Commands:
- `Mermend: Fix Selection` (`Cmd+Shift+M` / `Ctrl+Shift+M`)
- `Mermend: Fix Document`
- `Mermend: Detect Diagram Type`
- `Mermend: Preview Diagram`

---

## Packages

| Package | Description | Status |
|---------|-------------|--------|
| `@mermend/core` | Core parsing and generation logic | ✅ Complete |
| `@mermend/cli` | Command-line interface | ✅ Complete |
| `mermend-vscode` | VS Code extension | ✅ Complete |
| `@mermend/mcp` | MCP server for Claude | ✅ Complete |

---

## Supported Diagram Types

### ASCII Flowcharts

Mermend recognizes both Unicode and simple ASCII box characters:

**Unicode boxes:**
```
┌───────┐     ┌───────┐
│ Node1 │────>│ Node2 │
└───────┘     └───────┘
```

**Simple ASCII boxes:**
```
+-------+     +-------+
| Node1 |---->| Node2 |
+-------+     +-------+
```

**Arrow-based notation:**
```
[Start] --> [Process] --> [End]
```

### Sequence Diagrams

```
participant Client
participant Server

Client ->> Server: Request
Server -->> Client: Response
```

### Markdown Tables

```
| Header 1 | Header 2 |
|----------|----------|
| Cell 1   | Cell 2   |
```

### Malformed Mermaid

Mermend fixes common AI-generated errors:

| Error | Fixed |
|-------|-------|
| `---->` | `-->` |
| `[[text]]` | `[text]` |
| Missing `flowchart TD` | Added automatically |
| Spaces in node IDs | Converted to underscores |
| `flowchar TD` (typo) | `flowchart TD` |

---

## API Reference

### Core Functions

#### `fix(input, options?)`

Main entry point for fixing diagrams.

```typescript
import { fix } from '@mermend/core';

const result = fix(input, {
  inputType: 'ascii-flowchart',  // Force specific type
  direction: 'LR',               // Override flow direction
  validate: true,                // Validate output
  fixMermaid: true,              // Apply syntax fixes
});

// Result contains:
// - mermaid: string       (the fixed output)
// - detection: object     (type detection details)
// - parsed?: object       (parsed structure)
// - fixes?: array         (list of fixes applied)
// - validation?: object   (validation results)
```

#### `detect(input)`

Detect diagram type from raw text.

```typescript
import { detect } from '@mermend/core';

const result = detect(input);
// { type: 'ascii-flowchart', subtype: 'unicode-box', confidence: 0.85, signals: [...] }
```

#### `validateMermaid(input)`

Validate Mermaid syntax.

```typescript
import { validateMermaid } from '@mermend/core';

const result = validateMermaid(mermaidCode);
// { valid: boolean, issues: ValidationIssue[] }
```

#### `fixMermaidSyntax(input, options?)`

Fix syntax errors in existing Mermaid code.

```typescript
import { fixMermaidSyntax } from '@mermend/core';

const result = fixMermaidSyntax(brokenMermaid);
// { output: string, fixes: AppliedFix[], changed: boolean }
```

### Parser Functions

```typescript
import {
  parseAsciiFlowchart,
  parseSequenceDiagram,
  parseMarkdownTable,
} from '@mermend/core';

// Parse specific diagram types
const flowchart = parseAsciiFlowchart(asciiArt);
const sequence = parseSequenceDiagram(sequenceText);
const table = parseMarkdownTable(tableText);
```

### Generator Functions

```typescript
import {
  generateFlowchart,
  generateSequenceDiagram,
  generateTable,
} from '@mermend/core';

// Generate Mermaid from parsed structures
const mermaid = generateFlowchart(parsedFlowchart, { direction: 'LR' });
const seqMermaid = generateSequenceDiagram(parsedSequence);
const markdown = generateTable(parsedTable);
```

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     @mermend/core                        │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌─────────┐ │
│  │ Detector │→ │ Parsers  │→ │Generators│→ │Validator│ │
│  └──────────┘  └──────────┘  └──────────┘  └─────────┘ │
└─────────────────────────────────────────────────────────┘
         ↓                ↓                ↓
    ┌─────────┐     ┌──────────┐     ┌─────────┐
    │   CLI   │     │  VS Code │     │   MCP   │
    │ (npm)   │     │Extension │     │ Server  │
    └─────────┘     └──────────┘     └─────────┘
```

The core library provides:
- **Detector** - Pattern-based diagram type detection with confidence scoring
- **Parsers** - Convert ASCII/text to structured data (flowcharts, sequences, tables)
- **Generators** - Convert structures to valid Mermaid syntax
- **Validator** - Check Mermaid syntax validity with detailed error reporting
- **Fixers** - Automatically correct common AI-generated errors

---

## Development

### Setup

```bash
# Clone the repository
git clone https://github.com/sumeetmehra/mermend.git
cd mermend

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test
```

### Project Structure

```
mermend/
├── packages/
│   ├── core/           # Core parsing and generation logic
│   │   └── src/
│   │       ├── detector.ts
│   │       ├── parsers/
│   │       ├── generators/
│   │       ├── validators/
│   │       └── fixers/
│   ├── cli/            # Command-line interface
│   ├── vscode/         # VS Code extension
│   └── mcp/            # MCP server for Claude
├── tests/
│   └── fixtures/       # Input/expected output test cases
├── .github/
│   └── workflows/      # CI/CD pipelines
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

### Scripts

```bash
pnpm build       # Build all packages
pnpm test        # Run tests
pnpm dev         # Development mode with watch
pnpm lint        # Run linter
pnpm typecheck   # TypeScript type checking
pnpm clean       # Clean all build artifacts
```

---

## Roadmap

- [x] **Phase 1**: Project foundation (monorepo setup, TypeScript config)
- [x] **Phase 2**: Core library (detection, parsers, generators, validators)
- [x] **Phase 3**: CLI tool
- [x] **Phase 4**: VS Code extension
- [x] **Phase 5**: MCP server
- [x] **Phase 6**: Tests, CI/CD, documentation

### Future Enhancements

- [ ] Additional diagram types (class diagrams, ER diagrams, Gantt charts)
- [ ] Improved ASCII art recognition using computer vision
- [ ] Web playground for interactive diagram fixing
- [ ] GitHub Action for CI/CD integration
- [ ] Neovim plugin

---

## Contributing

Contributions are welcome! Please read our contributing guidelines before submitting PRs.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines

- Write tests for new features
- Follow the existing code style
- Update documentation for API changes
- Add fixtures for new diagram types

---

## License

MIT License - see [LICENSE](LICENSE) for details.

---

## Acknowledgments

- Inspired by the need to fix AI-generated diagrams
- Built with [Mermaid](https://mermaid.js.org/) syntax as the target output
- Uses [remark](https://github.com/remarkjs/remark) for markdown parsing
- MCP integration powered by [@modelcontextprotocol/sdk](https://github.com/modelcontextprotocol/sdk)
