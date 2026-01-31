import * as vscode from 'vscode';
import { PythonExecutor } from '../services/PythonExecutor';
import { PackageTreeProvider, PackageItem } from '../providers/PackageTreeProvider';

export async function uninstallPackageCommand(
    executor: PythonExecutor,
    item: PackageItem,
    treeProvider: PackageTreeProvider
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

        vscode.window.showInformationMessage(` Successfully uninstalled ${packageName}`);
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to uninstall ${packageName}: ${error}`);
        executor.showOutput();
    }
}
