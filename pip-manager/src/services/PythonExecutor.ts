import { exec } from 'child_process';
import { promisify } from 'util';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

const execAsync = promisify(exec);

export interface InstalledPackage {
    name: string;
    version: string;
}

export class PythonExecutor {
    private pythonPath: string;
    private outputChannel: vscode.OutputChannel;

    constructor() {
        this.outputChannel = vscode.window.createOutputChannel('PipPal');
        this.pythonPath = this.detectPythonPath();
        this.outputChannel.appendLine(`Using Python: ${this.pythonPath}`);
    }

    refreshPythonPath(): string {
        const oldPath = this.pythonPath;
        this.pythonPath = this.detectPythonPath();

        if (oldPath !== this.pythonPath) {
            this.outputChannel.appendLine(`Python path changed: ${oldPath} -> ${this.pythonPath}`);
            vscode.window.showInformationMessage(`Python environment changed to: ${this.getEnvironmentName()}`);
        }

        return this.pythonPath;
    }

    private getEnvironmentName(): string {
        if (this.pythonPath.includes('.venv') || this.pythonPath.includes('venv') || this.pythonPath.includes('/env/')) {
            return this.pythonPath.split('/').slice(-3, -1).join('/');
        }
        return 'System Python';
    }

    private detectPythonPath(): string {
        // First check if user has explicitly selected an interpreter via VS Code Python extension
        const pythonConfig = vscode.workspace.getConfiguration('python');
        const defaultInterpreterPath = pythonConfig.get<string>('defaultInterpreterPath');
        if (defaultInterpreterPath) {
            // If it's a global command like 'python' or 'python3', use it directly
            if (defaultInterpreterPath === 'python' || defaultInterpreterPath === 'python3') {
                return defaultInterpreterPath;
            }
            // If it's an absolute path, verify it exists
            if (fs.existsSync(defaultInterpreterPath)) {
                return defaultInterpreterPath;
            }
        }

        // Check for workspace venv 
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (workspaceFolder) {
            const venvCandidates = ['.venv', 'venv', 'env', 'virtualenv'];

            for (const candidate of venvCandidates) {
                const venvPath = path.join(workspaceFolder.uri.fsPath, candidate);

                // Check Unix path
                const unixPython = path.join(venvPath, 'bin', 'python');
                if (fs.existsSync(unixPython)) {
                    return unixPython;
                }

                // Check Windows path
                const windowsPython = path.join(venvPath, 'Scripts', 'python.exe');
                if (fs.existsSync(windowsPython)) {
                    return windowsPython;
                }
            }
        }

        // Fall back to config or system Python
        const config = vscode.workspace.getConfiguration('pippal');
        return config.get('pythonPath', 'python3');
    }

    async listPackages(): Promise<InstalledPackage[]> {
        try {
            // Check if Python path still exists
            if (!fs.existsSync(this.pythonPath)) {
                this.outputChannel.appendLine(`Python path no longer exists: ${this.pythonPath}`);
                this.refreshPythonPath();
            }

            const cmd = `${this.pythonPath} -m pip list --format=json`;
            this.outputChannel.appendLine(`> ${cmd}`);
            const { stdout } = await execAsync(cmd);
            this.outputChannel.appendLine(stdout);
            return JSON.parse(stdout);
        } catch (error) {
            this.outputChannel.appendLine(`Error: ${error}`);
            // Try refreshing Python path and retry once
            this.refreshPythonPath();
            throw new Error(`Failed to list packages: ${error}`);
        }
    }

    async installPackage(packageName: string, version?: string): Promise<void> {
        try {
            const spec = version ? `${packageName}==${version}` : packageName;
            const cmd = `${this.pythonPath} -m pip install ${spec}`;
            this.outputChannel.appendLine(`> ${cmd}`);
            const { stdout, stderr } = await execAsync(cmd);
            this.outputChannel.appendLine(stdout);
            if (stderr) {
                this.outputChannel.appendLine(stderr);
            }
        } catch (error) {
            this.outputChannel.appendLine(`Error: ${error}`);
            throw new Error(`Failed to install ${packageName}: ${error}`);
        }
    }

    async uninstallPackage(packageName: string): Promise<void> {
        try {
            const cmd = `${this.pythonPath} -m pip uninstall -y ${packageName}`;
            this.outputChannel.appendLine(`> ${cmd}`);
            const { stdout, stderr } = await execAsync(cmd);
            this.outputChannel.appendLine(stdout);
            if (stderr) {
                this.outputChannel.appendLine(stderr);
            }
        } catch (error) {
            this.outputChannel.appendLine(`Error: ${error}`);
            throw new Error(`Failed to uninstall ${packageName}: ${error}`);
        }
    }

    async showPackageInfo(packageName: string): Promise<any> {
        try {
            const cmd = `${this.pythonPath} -m pip show ${packageName}`;
            const { stdout } = await execAsync(cmd);

            // Parse pip show output
            const info: any = {};
            stdout.split('\n').forEach(line => {
                const colonIndex = line.indexOf(':');
                if (colonIndex > 0) {
                    const key = line.substring(0, colonIndex).trim().toLowerCase();
                    const value = line.substring(colonIndex + 1).trim();
                    info[key] = value;
                }
            });
            return info;
        } catch (error) {
            throw new Error(`Failed to get info for ${packageName}: ${error}`);
        }
    }

    async createVenv(venvPath: string): Promise<void> {
        try {
            const cmd = `${this.pythonPath} -m venv ${venvPath}`;
            this.outputChannel.appendLine(`> ${cmd}`);
            await execAsync(cmd);
            this.outputChannel.appendLine(`Virtual environment created at ${venvPath}`);
        } catch (error) {
            this.outputChannel.appendLine(`Error: ${error}`);
            throw new Error(`Failed to create venv: ${error}`);
        }
    }

    showOutput(): void {
        this.outputChannel.show();
    }
}
