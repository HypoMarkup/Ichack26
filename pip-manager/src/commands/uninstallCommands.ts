import * as vscode from 'vscode';
import { PythonExecutor } from '../services/PythonExecutor';
import { PackageTreeProvider, PackageItem } from '../providers/PackageTreeProvider';
import { DependencyAnalyzer } from '../services/DependencyAnalyzer';
import { PackageStateManager } from '../services/PackageStateManager';

export async function uninstallPackageCommand(
    executor: PythonExecutor,
    item: PackageItem,
    treeProvider: PackageTreeProvider,
    analyzer?: DependencyAnalyzer,
    stateManager?: PackageStateManager
): Promise<void> {
    const packageName = item.packageName;

    const confirm = await vscode.window.showWarningMessage(
        `Are you sure you want to uninstall ${packageName}?`,
        { modal: true },
        'Yes',
        'No'
    );

    if (confirm !== 'Yes') {
        return;
    }

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Uninstalling ${packageName}...`,
            cancellable: false
        }, async () => {
            await executor.uninstallPackage(packageName);
        });

        // Remove from state manager
        if (stateManager) {
            stateManager.removePackage(packageName);
        }

        vscode.window.showInformationMessage(`Successfully uninstalled ${packageName}`);
        treeProvider.refresh();

        // Check for orphaned dependencies if analyzer is available
        if (analyzer) {
            await checkAndRemoveOrphans(executor, analyzer, treeProvider, stateManager);
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to uninstall ${packageName}: ${error}`);
        executor.showOutput();
    }
}

async function checkAndRemoveOrphans(
    executor: PythonExecutor,
    analyzer: DependencyAnalyzer,
    treeProvider: PackageTreeProvider,
    stateManager?: PackageStateManager
): Promise<void> {
    try {
        // Recursively find and remove orphans until no more are found
        let totalRemoved = 0;
        let iterationCount = 0;
        const maxIterations = 10; // Safety limit to prevent infinite loops

        // Get user-installed packages to exclude from orphan detection
        const userInstalled = stateManager ? stateManager.getUserInstalledPackages() : [];

        while (iterationCount < maxIterations) {
            const orphans = await analyzer.findOrphanedPackages(userInstalled);

            if (orphans.length === 0) {
                break;
            }

            // On first iteration, ask user
            if (iterationCount === 0) {
                const removeOrphans = await vscode.window.showInformationMessage(
                    `Found ${orphans.length} unused package(s): ${orphans.join(', ')}. Remove them?`,
                    'Yes',
                    'No'
                );

                if (removeOrphans !== 'Yes') {
                    return;
                }
            }

            // Remove orphans
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: `Removing orphaned packages (pass ${iterationCount + 1})...`,
                cancellable: false
            }, async (progress) => {
                for (let i = 0; i < orphans.length; i++) {
                    progress.report({
                        message: `Removing ${orphans[i]} (${i + 1}/${orphans.length})...`,
                        increment: (100 / orphans.length)
                    });
                    await executor.uninstallPackage(orphans[i]);
                    // Remove from state manager if present
                    if (stateManager) {
                        stateManager.removePackage(orphans[i]);
                    }
                    totalRemoved++;
                }
            });

            iterationCount++;
        }

        if (totalRemoved > 0) {
            vscode.window.showInformationMessage(`Removed ${totalRemoved} orphaned package(s)`);
            treeProvider.refresh();
        }
    } catch (error) {
        // Silently fail orphan detection - not critical
        console.error('Failed to check for orphans:', error);
    }
}
