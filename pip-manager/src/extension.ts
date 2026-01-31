import * as vscode from 'vscode';
import { PythonExecutor } from './services/PythonExecutor';
import { EnvironmentDetector } from './services/EnvironmentDetector';
import { ImportScanner } from './services/ImportScanner';
import { PackageTreeProvider } from './providers/PackageTreeProvider';
import { EnvironmentTreeProvider } from './providers/EnvironmentTreeProvider';
import { installPackageCommand, installFromRequirementsCommand } from './commands/installCommands';
import { uninstallPackageCommand } from './commands/uninstallCommands';
import { autoInstallFromImportsCommand } from './commands/autoInstallCommand';

export function activate(context: vscode.ExtensionContext) {
    console.log('Pip Manager extension is now active!');

    // Initialize services
    const executor = new PythonExecutor();
    const detector = new EnvironmentDetector();
    const scanner = new ImportScanner();

    // Initialize tree providers
    const packageTreeProvider = new PackageTreeProvider(executor);
    const envTreeProvider = new EnvironmentTreeProvider(detector);

    // Register tree views
    vscode.window.registerTreeDataProvider('installedPackages', packageTreeProvider);
    vscode.window.registerTreeDataProvider('pythonEnvironments', envTreeProvider);

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('pipManager.refreshPackages', () => {
            const oldPath = (executor as any).pythonPath;
            executor.refreshPythonPath();
            const newPath = (executor as any).pythonPath;

            // If Python path changed, clear cache before refreshing
            if (oldPath !== newPath) {
                packageTreeProvider.clearCache();
            }

            packageTreeProvider.refresh();
            envTreeProvider.refresh();
            vscode.window.showInformationMessage('Package list refreshed!');
        }),
        vscode.commands.registerCommand('pipManager.installPackage', () => {
            installPackageCommand(executor, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pipManager.installFromRequirements', () => {
            installFromRequirementsCommand(executor, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pipManager.uninstallPackage', (item) => {
            uninstallPackageCommand(executor, item, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pipManager.autoInstallFromImports', () => {
            autoInstallFromImportsCommand(executor, scanner, packageTreeProvider);
        })
    );

    // Create status bar item
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100
    );
    statusBarItem.text = '$(package) Pip Manager';
    statusBarItem.command = 'pipManager.refreshPackages';
    statusBarItem.tooltip = 'Click to refresh package list';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

export function deactivate() {
    console.log('Pip Manager extension is now deactivated');
}
