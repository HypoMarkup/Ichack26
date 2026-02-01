import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { PythonExecutor } from '../services/PythonExecutor';
import { EnvironmentDetector, PythonEnvironment } from '../services/EnvironmentDetector';
import { EnvironmentTreeProvider, EnvironmentItem } from '../providers/EnvironmentTreeProvider';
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
            await activateEnvironment(venvPath, executor, packageTreeProvider, envTreeProvider);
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

export async function activateEnvironmentCommand(
    item: EnvironmentItem,
    executor: PythonExecutor,
    packageTreeProvider: PackageTreeProvider,
    envTreeProvider: EnvironmentTreeProvider
): Promise<void> {
    await activateEnvironment(item.environment.path, executor, packageTreeProvider, envTreeProvider);
}

async function activateEnvironment(
    pythonPath: string,
    executor: PythonExecutor,
    packageTreeProvider: PackageTreeProvider,
    envTreeProvider?: EnvironmentTreeProvider
): Promise<void> {
    // Determine the actual python executable path
    let executablePath = pythonPath;

    // If it's a global Python command (python3, python), use it as-is
    // Otherwise, if it's a venv directory, append the python executable
    if (pythonPath !== 'python' && pythonPath !== 'python3' && !pythonPath.includes('python')) {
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

    // Refresh environment tree to update active state
    if (envTreeProvider) {
        await envTreeProvider.refresh();
    }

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

export async function deleteVenvCommand(
    item: EnvironmentItem,
    envTreeProvider: EnvironmentTreeProvider,
    packageTreeProvider: PackageTreeProvider
): Promise<void> {
    const env = item.environment;

    // Safety check 1: Only allow deleting venv type environments
    if (env.type !== 'venv') {
        vscode.window.showErrorMessage('Can only delete virtual environments, not system Python installations');
        return;
    }

    // Safety check 2: Verify the path is valid and safe to delete
    if (!isSafeToDelete(env.path)) {
        vscode.window.showErrorMessage('Cannot delete this environment - path is not safe or not a valid venv');
        return;
    }

    // Safety check 3: Verify it's actually a venv by checking for venv markers
    if (!isValidVenv(env.path)) {
        vscode.window.showErrorMessage('This does not appear to be a valid virtual environment');
        return;
    }

    // Get the venv directory name for display
    const venvName = path.basename(env.path);

    // Show confirmation dialog with warning
    const confirmation = await vscode.window.showWarningMessage(
        `Delete virtual environment "${venvName}"?`,
        {
            modal: true,
            detail: `This will permanently delete:\n${env.path}\n\nThis action cannot be undone.`
        },
        'Delete',
        'Cancel'
    );

    if (confirmation !== 'Delete') {
        return;
    }

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Deleting virtual environment: ${venvName}...`,
            cancellable: false
        }, async () => {
            // Recursively delete the venv directory
            await fs.promises.rm(env.path, { recursive: true, force: true });
        });

        vscode.window.showInformationMessage(`Successfully deleted virtual environment: ${venvName}`);

        // Refresh the environment tree
        await envTreeProvider.refresh();

        // If the deleted venv was active, refresh packages too
        packageTreeProvider.refresh();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to delete virtual environment: ${error}`);
    }
}

function isSafeToDelete(venvPath: string): boolean {
    // Safety check 1: Path must be absolute and reasonable length
    if (!path.isAbsolute(venvPath) || venvPath.length < 10) {
        return false;
    }

    // Safety check 2: Path must not be a root directory or system directory
    const normalizedPath = path.normalize(venvPath);
    const systemPaths = ['/', '/usr', '/bin', '/etc', '/var', '/opt', '/home',
                         'C:\\', 'C:\\Windows', 'C:\\Program Files', 'C:\\Users'];

    for (const systemPath of systemPaths) {
        if (normalizedPath === systemPath || normalizedPath === path.normalize(systemPath)) {
            return false;
        }
    }

    // Safety check 3: Path must contain venv-like names
    const venvNames = ['venv', '.venv', 'env', 'virtualenv'];
    const pathLower = venvPath.toLowerCase();
    const hasVenvName = venvNames.some(name => pathLower.includes(name));

    if (!hasVenvName) {
        return false;
    }

    // Safety check 4: Must be within a workspace folder
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        return false;
    }

    const isInWorkspace = workspaceFolders.some(folder =>
        venvPath.startsWith(folder.uri.fsPath)
    );

    return isInWorkspace;
}

function isValidVenv(venvPath: string): boolean {
    // Check for venv marker files
    const pyvenvCfg = path.join(venvPath, 'pyvenv.cfg');
    const activateScript = path.join(venvPath, 'bin', 'activate');
    const activateScriptWindows = path.join(venvPath, 'Scripts', 'activate');
    const activateBat = path.join(venvPath, 'Scripts', 'activate.bat');

    return fs.existsSync(pyvenvCfg) ||
           fs.existsSync(activateScript) ||
           fs.existsSync(activateScriptWindows) ||
           fs.existsSync(activateBat);
}
