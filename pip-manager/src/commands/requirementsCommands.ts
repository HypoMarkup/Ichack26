import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { PythonExecutor, InstalledPackage } from '../services/PythonExecutor';
import { DependencyAnalyzer } from '../services/DependencyAnalyzer';
import { PackageStateManager } from '../services/PackageStateManager';

export async function generateRequirementsCommand(
    executor: PythonExecutor,
    analyzer: DependencyAnalyzer,
    stateManager: PackageStateManager
): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showWarningMessage('No workspace folder open');
        return;
    }

    const options = await vscode.window.showQuickPick([
        {
            label: 'Simple (package==version)',
            description: 'Basic requirements format',
            value: 'simple'
        },
        {
            label: 'User packages only',
            description: 'Only packages explicitly installed by user',
            value: 'user-only'
        },
        {
            label: 'With dependency comments',
            description: 'Includes comments showing what each package requires',
            value: 'tree'
        }
    ], {
        placeHolder: 'Select requirements.txt format'
    });

    if (!options) {
        return;
    }

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Generating requirements.txt...',
            cancellable: false
        }, async () => {
            let content = '';
            const packages = await executor.listPackages();

            if (options.value === 'simple') {
                content = await generateSimple(packages);
            } else if (options.value === 'user-only') {
                content = await generateUserOnly(packages, stateManager);
            } else if (options.value === 'tree') {
                content = await generateWithTree(packages, analyzer, stateManager);
            }

            const requirementsPath = path.join(workspaceFolder.uri.fsPath, 'requirements.txt');
            fs.writeFileSync(requirementsPath, content);

            vscode.window.showInformationMessage('requirements.txt generated successfully');

            // Open the file
            const doc = await vscode.workspace.openTextDocument(requirementsPath);
            await vscode.window.showTextDocument(doc);
        });
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to generate requirements.txt: ${error}`);
    }
}

async function generateSimple(packages: InstalledPackage[]): Promise<string> {
    const lines = packages.map(pkg => `${pkg.name}==${pkg.version}`);
    return lines.join('\n') + '\n';
}

async function generateUserOnly(
    packages: InstalledPackage[],
    stateManager: PackageStateManager
): Promise<string> {
    const userInstalled = stateManager.getUserInstalledPackages();
    const userPackages = packages.filter(pkg => userInstalled.includes(pkg.name));

    const lines = [
        '# User-installed packages only',
        '# Dependencies will be installed automatically',
        ''
    ];

    lines.push(...userPackages.map(pkg => `${pkg.name}==${pkg.version}`));

    return lines.join('\n') + '\n';
}

async function generateWithTree(
    packages: InstalledPackage[],
    analyzer: DependencyAnalyzer,
    stateManager: PackageStateManager
): Promise<string> {
    const lines = ['# Requirements with dependency information', ''];
    const depGraph = await analyzer.buildDependencyGraph();
    const reverseGraph = await analyzer.buildReverseDependencyGraph();
    const userInstalled = stateManager.getUserInstalledPackages();

    // Separate user-installed and auto-installed packages
    const userPackages = packages.filter(pkg => userInstalled.includes(pkg.name));
    const autoPackages = packages.filter(pkg => !userInstalled.includes(pkg.name));

    if (userPackages.length > 0) {
        lines.push('# User-installed packages');
        for (const pkg of userPackages) {
            lines.push(`${pkg.name}==${pkg.version}`);

            const deps = depGraph[pkg.name] || [];
            if (deps.length > 0) {
                lines.push(`  # requires: ${deps.join(', ')}`);
            }

            const dependents = reverseGraph[pkg.name] || [];
            if (dependents.length > 0 && dependents.length < 5) {
                lines.push(`  # required by: ${dependents.join(', ')}`);
            }
        }
        lines.push('');
    }

    if (autoPackages.length > 0) {
        lines.push('# Auto-installed dependencies');
        for (const pkg of autoPackages) {
            lines.push(`${pkg.name}==${pkg.version}`);

            const dependents = reverseGraph[pkg.name] || [];
            if (dependents.length > 0 && dependents.length < 5) {
                lines.push(`  # required by: ${dependents.join(', ')}`);
            }
        }
    }

    return lines.join('\n') + '\n';
}
