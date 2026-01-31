import * as vscode from 'vscode';
import { PythonExecutor } from '../services/PythonExecutor';
import { ImportScanner } from '../services/ImportScanner';
import { PackageTreeProvider } from '../providers/PackageTreeProvider';

export async function autoInstallFromImportsCommand(
    executor: PythonExecutor,
    scanner: ImportScanner,
    treeProvider: PackageTreeProvider
): Promise<void> {
    try {
        // Scan workspace for imports
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Scanning Python files for imports...',
            cancellable: false
        }, async () => {
            // Just show progress, actual scanning happens after
        });

        const imports = await scanner.scanWorkspace();

        if (imports.length === 0) {
            vscode.window.showInformationMessage('No Python files found in workspace');
            return;
        }

        // Get installed packages
        const installed = (await executor.listPackages()).map(p => p.name);

        // Find missing packages
        const missing = await scanner.findMissingPackages(imports, installed);

        if (missing.length === 0) {
            vscode.window.showInformationMessage('All imports are satisfied! No missing packages.');
            return;
        }

        // Let user select which packages to install
        const selected = await vscode.window.showQuickPick(missing, {
            canPickMany: true,
            placeHolder: `Select packages to install (${missing.length} missing)`,
            title: 'Missing Package Dependencies'
        });

        if (!selected || selected.length === 0) {
            return;
        }

        // Install selected packages
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Installing packages...',
            cancellable: false
        }, async (progress) => {
            for (let i = 0; i < selected.length; i++) {
                progress.report({
                    message: `Installing ${selected[i]} (${i + 1}/${selected.length})...`,
                    increment: (100 / selected.length)
                });
                await executor.installPackage(selected[i]);
            }
        });

        vscode.window.showInformationMessage(`Successfully installed ${selected.length} package(s)`);
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to auto-install packages: ${error}`);
        executor.showOutput();
    }
}
