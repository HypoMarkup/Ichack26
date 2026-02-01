import * as vscode from 'vscode';
import { PyPIClient } from '../services/PyPIClient';
import { PythonExecutor } from '../services/PythonExecutor';
import { PackageTreeProvider } from '../providers/PackageTreeProvider';
import { PackageStateManager } from '../services/PackageStateManager';

export async function searchPackageCommand(
    pypiClient: PyPIClient,
    executor: PythonExecutor,
    treeProvider: PackageTreeProvider,
    stateManager: PackageStateManager
): Promise<void> {
    const query = await vscode.window.showInputBox({
        prompt: 'Search PyPI packages',
        placeHolder: 'e.g., requests, flask, numpy'
    });

    if (!query) {
        return;
    }

    try {
        let searchResults: any[] = [];
        let error: any = null;

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Searching PyPI for "${query}"...`,
            cancellable: false
        }, async () => {
            try {
                searchResults = await pypiClient.searchPackages(query);
            } catch (e) {
                error = e;
                console.error('Search failed:', e);
            }
        });

        if (error) {
            vscode.window.showErrorMessage(`Search failed: ${error.message || error}`);
            return;
        }

        if (searchResults.length === 0) {
            vscode.window.showErrorMessage(`No packages found matching "${query}". Package may not exist or is not in the top 100 popular packages.`);
            return;
        }

        // Show search results in QuickPick
        const items = searchResults.map(result => ({
            label: result.name,
            description: result.version,
            detail: result.summary,
            packageName: result.name
        }));

        const placeholder = searchResults.length === 1 && searchResults[0].name.toLowerCase() !== query.toLowerCase()
            ? `Did you mean "${searchResults[0].name}"?`
            : `Found ${searchResults.length} package(s). Select one to view details or install`;

        const selected = await vscode.window.showQuickPick(items, {
            placeHolder: placeholder,
            matchOnDescription: true,
            matchOnDetail: true
        });

        if (!selected) {
            return;
        }

        // Get full package info
        const packageInfo = await pypiClient.getPackageInfo(selected.packageName);

        if (!packageInfo) {
            vscode.window.showErrorMessage(`Failed to get details for ${selected.packageName}`);
            return;
        }

        // Show package information and actions
        const action = await vscode.window.showInformationMessage(
            `${packageInfo.name} v${packageInfo.version}\n\n${packageInfo.summary}\n\nAuthor: ${packageInfo.author}`,
            { modal: true, detail: `Home: ${packageInfo.homePage || 'N/A'}` },
            'Install',
            'Cancel'
        );

        if (action === 'Install') {
            await installPackageFromSearch(packageInfo.name, executor, treeProvider, stateManager);
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to search PyPI: ${error}`);
    }
}

async function installPackageFromSearch(
    packageName: string,
    executor: PythonExecutor,
    treeProvider: PackageTreeProvider,
    stateManager: PackageStateManager
): Promise<void> {
    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Installing ${packageName}...`,
            cancellable: false
        }, async () => {
            await executor.installPackage(packageName);
        });

        // Mark as user-installed
        stateManager.markAsUserInstalled(packageName);

        vscode.window.showInformationMessage(`Successfully installed ${packageName}`);
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to install ${packageName}: ${error}`);
        executor.showOutput();
    }
}
