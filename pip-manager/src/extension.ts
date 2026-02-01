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
import { createVenvCommand, switchEnvironmentCommand, deleteVenvCommand, activateEnvironmentCommand } from './commands/environmentCommands';
import { searchPackageCommand } from './commands/searchCommands';

export function activate(context: vscode.ExtensionContext) {
    console.log('PipPal extension is now active!');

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
        vscode.commands.registerCommand('pippal.refreshPackages', async () => {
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
        vscode.commands.registerCommand('pippal.installPackage', () => {
            installPackageCommand(executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pippal.installFromRequirements', () => {
            installFromRequirementsCommand(executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pippal.uninstallPackage', (item) => {
            uninstallPackageCommand(executor, item, packageTreeProvider, analyzer, stateManager);
        }),
        vscode.commands.registerCommand('pippal.autoInstallFromImports', () => {
            autoInstallFromImportsCommand(executor, scanner, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pippal.showDependencies', (item) => {
            showDependenciesCommand(analyzer, item, stateManager);
        }),
        vscode.commands.registerCommand('pippal.showDependencyGraph', () => {
            showDependencyGraphCommand(context.extensionUri, analyzer, stateManager, executor);
        }),
        vscode.commands.registerCommand('pippal.generateRequirements', () => {
            generateRequirementsCommand(executor, analyzer, stateManager);
        }),
        vscode.commands.registerCommand('pippal.createVenv', () => {
            createVenvCommand(executor, detector, envTreeProvider, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pippal.switchEnvironment', () => {
            switchEnvironmentCommand(executor, detector, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pippal.searchPackage', () => {
            searchPackageCommand(pypiClient, executor, packageTreeProvider, stateManager);
        }),
        vscode.commands.registerCommand('pippal.deleteVenv', (item) => {
            deleteVenvCommand(item, envTreeProvider, packageTreeProvider);
        }),
        vscode.commands.registerCommand('pippal.selectEnvironment', (item) => {
            activateEnvironmentCommand(item, executor, packageTreeProvider, envTreeProvider);
        })
    );

    // Create status bar item
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100
    );
    statusBarItem.text = '$(package) PipPal';
    statusBarItem.command = 'pippal.refreshPackages';
    statusBarItem.tooltip = 'Click to refresh package list';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

export function deactivate() {
    console.log('PipPal extension is now deactivated');
}
