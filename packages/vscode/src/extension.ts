/**
 * Mermend VS Code Extension
 *
 * Provides commands and UI for fixing diagrams directly in VS Code.
 */

import * as vscode from "vscode";
import { fix, detect, validateMermaid } from "@mermend/core";

// ============================================================================
// Extension Activation
// ============================================================================

export function activate(context: vscode.ExtensionContext): void {
  console.log("Mermend extension activated");

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand("mermend.fixSelection", fixSelectionCommand),
    vscode.commands.registerCommand("mermend.fixDocument", fixDocumentCommand),
    vscode.commands.registerCommand("mermend.detectType", detectTypeCommand),
    vscode.commands.registerCommand("mermend.preview", previewCommand)
  );

  // Register code action provider
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      ["markdown", "plaintext", "mermaid"],
      new MermendCodeActionProvider(),
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
    )
  );
}

export function deactivate(): void {
  console.log("Mermend extension deactivated");
}

// ============================================================================
// Commands
// ============================================================================

async function fixSelectionCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("No active editor");
    return;
  }

  const selection = editor.selection;
  if (selection.isEmpty) {
    vscode.window.showWarningMessage("No text selected. Select a diagram to fix.");
    return;
  }

  const selectedText = editor.document.getText(selection);

  try {
    const result = fix(selectedText);

    // Show detection info
    const confidence = Math.round(result.detection.confidence * 100);
    const message = `Detected: ${result.detection.type} (${confidence}% confidence)`;

    if (result.detection.type === "unknown") {
      vscode.window.showWarningMessage(`Could not detect diagram type. ${message}`);
      return;
    }

    // Replace selection with fixed content
    await editor.edit((editBuilder) => {
      editBuilder.replace(selection, result.mermaid);
    });

    // Show success message
    const fixCount = result.fixes?.length ?? 0;
    if (fixCount > 0) {
      vscode.window.showInformationMessage(`${message}. Applied ${fixCount} fix(es).`);
    } else {
      vscode.window.showInformationMessage(message);
    }
  } catch (error) {
    vscode.window.showErrorMessage(
      `Error fixing diagram: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

async function fixDocumentCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("No active editor");
    return;
  }

  const document = editor.document;
  const fullText = document.getText();

  try {
    const result = fix(fullText);

    if (result.detection.type === "unknown") {
      vscode.window.showWarningMessage("Could not detect diagram type in document.");
      return;
    }

    // Replace entire document
    const fullRange = new vscode.Range(
      document.positionAt(0),
      document.positionAt(fullText.length)
    );

    await editor.edit((editBuilder) => {
      editBuilder.replace(fullRange, result.mermaid);
    });

    const confidence = Math.round(result.detection.confidence * 100);
    const fixCount = result.fixes?.length ?? 0;
    vscode.window.showInformationMessage(
      `Fixed document as ${result.detection.type} (${confidence}% confidence). ${fixCount} fix(es) applied.`
    );
  } catch (error) {
    vscode.window.showErrorMessage(
      `Error fixing document: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

async function detectTypeCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("No active editor");
    return;
  }

  const selection = editor.selection;
  const text = selection.isEmpty
    ? editor.document.getText()
    : editor.document.getText(selection);

  try {
    const result = detect(text);
    const confidence = Math.round(result.confidence * 100);

    const details = [
      `Type: ${result.type}`,
      result.subtype ? `Subtype: ${result.subtype}` : null,
      `Confidence: ${confidence}%`,
      `Signals: ${result.signals.join(", ")}`,
    ]
      .filter(Boolean)
      .join("\n");

    vscode.window.showInformationMessage(
      `Detected: ${result.type} (${confidence}% confidence)`,
      { modal: false, detail: details }
    );
  } catch (error) {
    vscode.window.showErrorMessage(
      `Error detecting type: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

async function previewCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("No active editor");
    return;
  }

  const selection = editor.selection;
  const text = selection.isEmpty
    ? editor.document.getText()
    : editor.document.getText(selection);

  try {
    const result = fix(text);

    // Create webview panel for preview
    const panel = vscode.window.createWebviewPanel(
      "mermendPreview",
      "Mermend Preview",
      vscode.ViewColumn.Beside,
      { enableScripts: true }
    );

    panel.webview.html = getPreviewHtml(result.mermaid, result.detection.type);
  } catch (error) {
    vscode.window.showErrorMessage(
      `Error generating preview: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

// ============================================================================
// Code Action Provider
// ============================================================================

class MermendCodeActionProvider implements vscode.CodeActionProvider {
  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection
  ): vscode.CodeAction[] {
    const actions: vscode.CodeAction[] = [];

    // Only provide actions if there's a selection
    if (range.isEmpty) {
      return actions;
    }

    const selectedText = document.getText(range);

    // Quick check if this looks like a diagram
    const result = detect(selectedText);
    if (result.type === "unknown" || result.confidence < 0.2) {
      return actions;
    }

    // Add "Fix Diagram" action
    const fixAction = new vscode.CodeAction(
      `Fix ${result.type} diagram`,
      vscode.CodeActionKind.QuickFix
    );
    fixAction.command = {
      command: "mermend.fixSelection",
      title: "Fix Diagram",
    };
    actions.push(fixAction);

    return actions;
  }
}

// ============================================================================
// Preview HTML
// ============================================================================

function getPreviewHtml(mermaidCode: string, diagramType: string): string {
  const escapedCode = mermaidCode
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mermend Preview</title>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
    }
    .header {
      margin-bottom: 20px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    .header h2 {
      margin: 0 0 5px 0;
    }
    .header .type {
      opacity: 0.7;
      font-size: 0.9em;
    }
    .diagram {
      background: white;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 20px;
    }
    .code {
      background: var(--vscode-textBlockQuote-background);
      padding: 15px;
      border-radius: 4px;
      overflow-x: auto;
    }
    .code pre {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .section-title {
      font-size: 0.85em;
      text-transform: uppercase;
      opacity: 0.6;
      margin-bottom: 10px;
    }
  </style>
</head>
<body>
  <div class="header">
    <h2>Mermend Preview</h2>
    <div class="type">Detected: ${diagramType}</div>
  </div>

  <div class="section-title">Rendered Diagram</div>
  <div class="diagram">
    <div class="mermaid">
${escapedCode}
    </div>
  </div>

  <div class="section-title">Mermaid Code</div>
  <div class="code">
    <pre>${escapedCode}</pre>
  </div>

  <script>
    mermaid.initialize({ startOnLoad: true, theme: 'default' });
  </script>
</body>
</html>`;
}
