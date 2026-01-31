import * as vscode from 'vscode';
import * as path from 'path';
import { PythonExecutor } from '../services/PythonExecutor';
import { EnvironmentDetector, PythonEnvironment } from '../services/EnvironmentDetector';
import { EnvironmentTreeProvider } from '../providers/EnvironmentTreeProvider';
import { PackageTreeProvider } from '../providers/PackageTreeProvider';

export async function createVenvCommand(
    executor: PythonExecutor,
    detector: EnvironmentDetector,
    envTreeProvider: EnvironmentTreeProvider,
    packageTreeProvider: PackageTreeProvider
): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showWarningMessage('No workspace folder open');
        return;
    }

    const venvName = await vscode.window.showInputBox({
        prompt: 'Enter virtual environment name',
        value: '.venv',
        placeHolder: '.venv, venv, env'
    });

    if (!venvName) {
        return;
    }

    const venvPath = path.join(workspaceFolder.uri.fsPath, venvName);

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Creating virtual environment: ${venvName}...`,
            cancellable: false
        }, async () => {
            await executor.createVenv(venvPath);
        });

        vscode.window.showInformationMessage(`Virtual environment created: ${venvName}`);
        await envTreeProvider.refresh();

        // Prompt to activate
        const activate = await vscode.window.showInformationMessage(
            'Activate this environment?',
            'Yes',
            'No'
        );

        if (activate === 'Yes') {
            await activateEnvironment(venvPath, executor, packageTreeProvider);
        }
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to create virtual environment: ${error}`);
        executor.showOutput();
    }
}

export async function switchEnvironmentCommand(
    executor: PythonExecutor,
    detector: EnvironmentDetector,
    packageTreeProvider: PackageTreeProvider
): Promise<void> {
    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Detecting Python environments...',
            cancellable: false
        }, async () => {
            // Just show progress
        });

        const environments = await detector.detectEnvironments();

        if (environments.length === 0) {
            vscode.window.showWarningMessage('No Python environments found');
            return;
        }

        const items = environments.map(env => ({
            label: env.name,
            description: env.version,
            detail: env.path,
            env: env
        }));

        const selected = await vscode.window.showQuickPick(items, {
            placeHolder: 'Select Python environment'
        });

        if (!selected) {
            return;
        }

        await activateEnvironment(selected.env.path, executor, packageTreeProvider);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to switch environment: ${error}`);
    }
}

async function activateEnvironment(
    pythonPath: string,
    executor: PythonExecutor,
    packageTreeProvider: PackageTreeProvider
): Promise<void> {
    // Determine the actual python executable path
    let executablePath = pythonPath;

    // If it's a venv directory, append the python executable
    if (!pythonPath.includes('python')) {
        if (process.platform === 'win32') {
            executablePath = path.join(pythonPath, 'Scripts', 'python.exe');
        } else {
            executablePath = path.join(pythonPath, 'bin', 'python');
        }
    }

    // Update VS Code Python configuration
    await vscode.workspace.getConfiguration('python').update(
        'defaultInterpreterPath',
        executablePath,
        vscode.ConfigurationTarget.Workspace
    );

    // Update executor's python path
    executor.refreshPythonPath();

    // Clear package cache and refresh
    packageTreeProvider.clearCache();
    packageTreeProvider.refresh();

    vscode.window.showInformationMessage(`Switched to: ${pythonPath}`);

    // Prompt to reload window
    const reload = await vscode.window.showInformationMessage(
        'Reload window to fully apply environment changes?',
        'Reload',
        'Later'
    );

    if (reload === 'Reload') {
        vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
}
