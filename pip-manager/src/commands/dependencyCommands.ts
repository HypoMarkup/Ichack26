import * as vscode from 'vscode';
import { DependencyAnalyzer } from '../services/DependencyAnalyzer';
import { PackageItem } from '../providers/PackageTreeProvider';
import { PackageStateManager } from '../services/PackageStateManager';
import { PythonExecutor } from '../services/PythonExecutor';
import { DependencyGraphPanel } from '../views/DependencyGraphPanel';

export async function showDependenciesCommand(
    analyzer: DependencyAnalyzer,
    item: PackageItem,
    stateManager?: PackageStateManager
): Promise<void> {
    const packageName = item.packageName;

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Analyzing dependencies for ${packageName}...`,
            cancellable: false
        }, async () => {
            const info = await analyzer.getPackageInfo(packageName);
            const isUserInstalled = stateManager ? stateManager.isUserInstalled(packageName) : false;

            // Build a readable message
            let message = `**${info.name}** v${info.version}\n\n`;

            if (info.requires.length > 0) {
                message += `**Requires:**\n${info.requires.map((dep: string) => `  - ${dep}`).join('\n')}\n\n`;
            } else {
                message += `**Requires:** None\n\n`;
            }

            if (info.requiredBy.length > 0) {
                message += `**Required by:**\n${info.requiredBy.map((dep: string) => `  - ${dep}`).join('\n')}`;
            } else {
                message += `**Required by:** None (orphan - safe to remove)`;
            }

            // Show in a nice information message
            const panel = vscode.window.createWebviewPanel(
                'packageDependencies',
                `Dependencies: ${packageName}`,
                vscode.ViewColumn.One,
                {}
            );

            panel.webview.html = getWebviewContent(info.name, info.version, info.requires, info.requiredBy, isUserInstalled);
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to analyze dependencies: ${error}`);
    }
}

function getWebviewContent(
    name: string,
    version: string,
    requires: string[],
    requiredBy: string[],
    isUserInstalled: boolean
): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Package Dependencies</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            padding: 20px;
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
        }
        h1 {
            color: var(--vscode-textLink-foreground);
            border-bottom: 1px solid var(--vscode-panel-border);
            padding-bottom: 10px;
        }
        h2 {
            color: var(--vscode-textPreformat-foreground);
            margin-top: 20px;
        }
        ul {
            list-style-type: none;
            padding-left: 0;
        }
        li {
            padding: 5px 0;
            padding-left: 20px;
        }
        li:before {
            content: "→ ";
            color: var(--vscode-textLink-foreground);
            font-weight: bold;
        }
        .version {
            color: var(--vscode-descriptionForeground);
            font-size: 0.9em;
        }
        .empty {
            color: var(--vscode-descriptionForeground);
            font-style: italic;
        }
        .orphan-warning {
            color: var(--vscode-editorWarning-foreground);
            font-weight: bold;
        }
        .install-type {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 3px;
            font-size: 0.8em;
            font-weight: bold;
            margin-left: 10px;
        }
        .user-installed {
            background-color: var(--vscode-textLink-foreground);
            color: var(--vscode-editor-background);
        }
        .auto-installed {
            background-color: var(--vscode-descriptionForeground);
            color: var(--vscode-editor-background);
        }
    </style>
</head>
<body>
    <h1>
        ${name} <span class="version">v${version}</span>
        <span class="install-type ${isUserInstalled ? 'user-installed' : 'auto-installed'}">
            ${isUserInstalled ? 'USER INSTALLED' : 'AUTO INSTALLED'}
        </span>
    </h1>

    <h2>Requires (Dependencies)</h2>
    ${requires.length > 0
        ? `<ul>${requires.map((dep: string) => `<li>${dep}</li>`).join('')}</ul>`
        : '<p class="empty">No dependencies</p>'
    }

    <h2>Required By (Dependents)</h2>
    ${requiredBy.length > 0
        ? `<ul>${requiredBy.map((dep: string) => `<li>${dep}</li>`).join('')}</ul>`
        : '<p class="orphan-warning">No packages depend on this. Safe to remove if unused.</p>'
    }
</body>
</html>`;
}

export async function showDependencyGraphCommand(
    extensionUri: vscode.Uri,
    analyzer: DependencyAnalyzer,
    stateManager: PackageStateManager,
    executor: PythonExecutor
): Promise<void> {
    await DependencyGraphPanel.createOrShow(extensionUri, analyzer, stateManager, executor);
}
