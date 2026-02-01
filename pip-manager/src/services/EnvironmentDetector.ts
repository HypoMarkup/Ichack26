import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface PythonEnvironment {
    name: string;
    path: string;
    version: string;
    type: 'system' | 'venv' | 'conda';
    isActive: boolean;
}

export class EnvironmentDetector {
    private readonly VENV_CANDIDATES = ['.venv', 'venv', 'env', 'virtualenv'];

    async detectEnvironments(): Promise<PythonEnvironment[]> {
        const environments: PythonEnvironment[] = [];
        
        // Get the currently configured Python path to determine which env is active
        const configuredPath = this.getConfiguredPythonPath();

        // Detect system Python
        try {
            const { stdout } = await execAsync('python3 --version');
            const isActive = this.isPathActive('python3', configuredPath);
            environments.push({
                name: 'System Python3',
                path: 'python3',
                version: stdout.trim(),
                type: 'system',
                isActive
            });
        } catch {}

        try {
            const { stdout } = await execAsync('python --version');
            const isActive = this.isPathActive('python', configuredPath);
            environments.push({
                name: 'System Python',
                path: 'python',
                version: stdout.trim(),
                type: 'system',
                isActive
            });
        } catch {}

        // Detect workspace venvs
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders) {
            for (const folder of workspaceFolders) {
                for (const candidate of this.VENV_CANDIDATES) {
                    const venvPath = path.join(folder.uri.fsPath, candidate);
                    if (this.isValidVenv(venvPath)) {
                        const version = await this.getVenvVersion(venvPath);
                        const isActive = this.isPathActive(venvPath, configuredPath);
                        environments.push({
                            name: candidate,
                            path: venvPath,
                            version,
                            type: 'venv',
                            isActive
                        });
                    }
                }
            }
        }

        return environments;
    }

    private getConfiguredPythonPath(): string {
        // Check VS Code Python extension config first
        const pythonConfig = vscode.workspace.getConfiguration('python');
        const interpreterPath = pythonConfig.get<string>('defaultInterpreterPath');
        if (interpreterPath) {
            return interpreterPath;
        }

        // Fall back to pippal config
        const pippalConfig = vscode.workspace.getConfiguration('pippal');
        return pippalConfig.get<string>('pythonPath', 'python3');
    }

    private isPathActive(envPath: string, configuredPath: string): boolean {
        // Normalize paths for comparison
        const normalizedEnvPath = path.normalize(envPath).toLowerCase();
        const normalizedConfigPath = path.normalize(configuredPath).toLowerCase();
        
        // Check if configured path contains this environment path (for venvs)
        // or if they match exactly (for system python)
        return normalizedConfigPath.includes(normalizedEnvPath) ||
               normalizedEnvPath.includes(normalizedConfigPath) ||
               normalizedConfigPath === normalizedEnvPath;
    }

    private isValidVenv(venvPath: string): boolean {
        const pyvenvCfg = path.join(venvPath, 'pyvenv.cfg');
        const activateScript = path.join(venvPath, 'bin', 'activate');
        const activateScriptWindows = path.join(venvPath, 'Scripts', 'activate');
        return fs.existsSync(pyvenvCfg) || fs.existsSync(activateScript) || fs.existsSync(activateScriptWindows);
    }

    private async getVenvVersion(venvPath: string): Promise<string> {
        const pythonBin = path.join(venvPath, 'bin', 'python');
        const pythonBinWindows = path.join(venvPath, 'Scripts', 'python.exe');

        const pythonPath = fs.existsSync(pythonBin) ? pythonBin : pythonBinWindows;

        try {
            const { stdout } = await execAsync(`"${pythonPath}" --version`);
            return stdout.trim();
        } catch {
            return 'Unknown';
        }
    }
}
