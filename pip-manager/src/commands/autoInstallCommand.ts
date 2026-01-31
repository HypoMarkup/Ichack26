import * as vscode from 'vscode';
import { PythonExecutor } from '../services/PythonExecutor';
import { ImportScanner } from '../services/ImportScanner';
import { PackageTreeProvider } from '../providers/PackageTreeProvider';
import { PackageStateManager } from '../services/PackageStateManager';

export async function autoInstallFromImportsCommand(
    executor: PythonExecutor,
    scanner: ImportScanner,
    treeProvider: PackageTreeProvider,
    stateManager: PackageStateManager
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

        // Show confirmation to install all missing packages
        const confirm = await vscode.window.showInformationMessage(
            `Found ${missing.length} missing package(s): ${missing.join(', ')}. Install all?`,
            'Install All',
            'Select Packages',
            'Cancel'
        );

        if (confirm === 'Cancel' || !confirm) {
            return;
        }

        let packagesToInstall: string[];

        if (confirm === 'Select Packages') {
            // Let user select which packages to install
            const selected = await vscode.window.showQuickPick(missing, {
                canPickMany: true,
                placeHolder: `Select packages to install (${missing.length} missing)`,
                title: 'Missing Package Dependencies'
            });

            if (!selected || selected.length === 0) {
                return;
            }
            packagesToInstall = selected;
        } else {
            // Install all
            packagesToInstall = missing;
        }

        // Install packages
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Installing packages...',
            cancellable: false
        }, async (progress) => {
            for (let i = 0; i < packagesToInstall.length; i++) {
                progress.report({
                    message: `Installing ${packagesToInstall[i]} (${i + 1}/${packagesToInstall.length})...`,
                    increment: (100 / packagesToInstall.length)
                });
                await executor.installPackage(packagesToInstall[i]);
                // Mark as user-installed since user explicitly ran the command
                stateManager.markAsUserInstalled(packagesToInstall[i]);
            }
        });

        vscode.window.showInformationMessage(`Successfully installed ${packagesToInstall.length} package(s)`);
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to auto-install packages: ${error}`);
        executor.showOutput();
    }
}
