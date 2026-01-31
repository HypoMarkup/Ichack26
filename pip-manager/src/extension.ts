import * as vscode from 'vscode';
import { PythonExecutor } from './services/PythonExecutor';
import { EnvironmentDetector } from './services/EnvironmentDetector';
import { ImportScanner } from './services/ImportScanner';
import { DependencyAnalyzer } from './services/DependencyAnalyzer';
import { PackageStateManager } from './services/PackageStateManager';
import { PyPIClient } from './services/PyPIClient';
import { PackageTreeProvider } from './providers/PackageTreeProvider';
import { EnvironmentTreeProvider } from './providers/EnvironmentTreeProvider';
import { installPackageCommand, installFromRequirementsCommand } from './commands/installCommands';
import { uninstallPackageCommand } from './commands/uninstallCommands';
import { autoInstallFromImportsCommand } from './commands/autoInstallCommand';
import { showDependenciesCommand, showDependencyGraphCommand } from './commands/dependencyCommands';
import { generateRequirementsCommand } from './commands/requirementsCommands';
import { createVenvCommand, switchEnvironmentCommand, deleteVenvCommand } from './commands/environmentCommands';
import { searchPackageCommand } from './commands/searchCommands';

export function activate(context: vscode.ExtensionContext) {
    console.log('Pip Manager extension is now active!');

    // Initialize services
    const executor = new PythonExecutor();
    const detector = new EnvironmentDetector();
    const scanner = new ImportScanner();
    const stateManager = new PackageStateManager(context);
    const analyzer = new DependencyAnalyzer(executor);
    const pypiClient = new PyPIClient();

    // Initialize tree providers
    const packageTreeProvider = new PackageTreeProvider(executor, stateManager);
    const envTreeProvider = new EnvironmentTreeProvider(detector);

    // Register tree views and listen for visibility changes
    const packageTreeView = vscode.window.createTreeView('installedPackages', {
        treeDataProvider: packageTreeProvider
    });

    const envTreeView = vscode.window.createTreeView('pythonEnvironments', {
        treeDataProvider: envTreeProvider
    });

    // Refresh when views become visible
    packageTreeView.onDidChangeVisibility(e => {
        if (e.visible) {
            packageTreeProvider.refresh();
        }
    });

    envTreeView.onDidChangeVisibility(e => {
        if (e.visible) {
            envTreeProvider.refresh(); // Fire and forget - async refresh
        }
    });

    context.subscriptions.push(packageTreeView, envTreeView);

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('pipManager.refreshPackages', async () => {
            const oldPath = (executor as any).pythonPath;
            executor.refreshPythonPath();
            const newPath = (executor as any).pythonPath;

            // If Python path changed, clear cache before refreshing
            if (oldPath !== newPath) {
                packageTreeProvider.clearCache();
            }

            packageTreeProvider.refresh();
            await envTreeProvider.refresh();
            vscode.window.showInformationMessage('Package list refreshed!');
        }),
        vscode.commands.registerCommand('pipManager.installPackage', () => {
            installPackageCommand(executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.installFromRequirements', () => {
            installFromRequirementsCommand(executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.uninstallPackage', (item) => {
            uninstallPackageCommand(executor, item, packageTreeProvider, analyzer, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.autoInstallFromImports', () => {
            autoInstallFromImportsCommand(executor, scanner, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.showDependencies', (item) => {
            showDependenciesCommand(analyzer, item, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.showDependencyGraph', () => {
            showDependencyGraphCommand(context.extensionUri, analyzer, stateManager, executor);
        }),
        vscode.commands.registerCommand('pipManager.generateRequirements', () => {
            generateRequirementsCommand(executor, analyzer, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.createVenv', () => {
            createVenvCommand(executor, detector, envTreeProvider, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pipManager.switchEnvironment', () => {
            switchEnvironmentCommand(executor, detector, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pipManager.searchPackage', () => {
            searchPackageCommand(pypiClient, executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pipManager.deleteVenv', (item) => {
            deleteVenvCommand(item, envTreeProvider, packageTreeProvider);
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
