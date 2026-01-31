import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { PythonExecutor } from '../services/PythonExecutor';
import { PackageTreeProvider } from '../providers/PackageTreeProvider';

export async function installPackageCommand(
    executor: PythonExecutor,
    treeProvider: PackageTreeProvider
): Promise<void> {
    const packageName = await vscode.window.showInputBox({
        prompt: 'Enter package name to install',
        placeHolder: 'e.g., requests, numpy, flask'
    });

    if (!packageName) {
        return;
    }

    const version = await vscode.window.showInputBox({
        prompt: 'Enter version (optional, leave empty for latest)',
        placeHolder: 'e.g., 2.28.0 or leave empty'
    });

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Installing ${packageName}...`,
            cancellable: false
        }, async () => {
            await executor.installPackage(packageName, version || undefined);
        });

        vscode.window.showInformationMessage(` Successfully installed ${packageName}`);
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to install ${packageName}: ${error}`);
        executor.showOutput();
    }
}

export async function installFromRequirementsCommand(
    executor: PythonExecutor,
    treeProvider: PackageTreeProvider
): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showWarningMessage('No workspace folder open');
        return;
    }

    const requirementsPath = path.join(workspaceFolder.uri.fsPath, 'requirements.txt');
    if (!fs.existsSync(requirementsPath)) {
        vscode.window.showWarningMessage('requirements.txt not found in workspace');
        return;
    }

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Installing packages from requirements.txt...',
            cancellable: false
        }, async () => {
            // Use the executor's python path (which auto-detects venv)
            const { exec } = require('child_process');
            const { promisify } = require('util');
            const execAsync = promisify(exec);

            const pythonPath = (executor as any).pythonPath;
            const cmd = `"${pythonPath}" -m pip install -r "${requirementsPath}"`;

            await execAsync(cmd);
        });

        vscode.window.showInformationMessage(' Successfully installed packages from requirements.txt');
        treeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to install from requirements.txt: ${error}`);
        executor.showOutput();
    }
}
