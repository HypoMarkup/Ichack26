import * as vscode from 'vscode';
import { EnvironmentDetector, PythonEnvironment } from '../services/EnvironmentDetector';

export class EnvironmentTreeProvider implements vscode.TreeDataProvider<EnvironmentItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<EnvironmentItem | undefined | null>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    private environments: PythonEnvironment[] = [];

    constructor(private detector: EnvironmentDetector) {
        this.refresh();
    }

    async refresh(): Promise<void> {
        await this.loadEnvironments();
        this._onDidChangeTreeData.fire(undefined);
    }

    private async loadEnvironments(): Promise<void> {
        try {
            this.environments = await this.detector.detectEnvironments();
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to detect environments: ${error}`);
            this.environments = [];
        }
    }

    getTreeItem(element: EnvironmentItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: EnvironmentItem): Promise<EnvironmentItem[]> {
        if (!element) {
            if (this.environments.length === 0) {
                await this.loadEnvironments();
            }
            return this.environments.map(env => new EnvironmentItem(env));
        }
        return [];
    }

    getParent(): vscode.ProviderResult<EnvironmentItem> {
        return null;
    }
}

export class EnvironmentItem extends vscode.TreeItem {
    constructor(public readonly environment: PythonEnvironment) {
        super(environment.name, vscode.TreeItemCollapsibleState.None);
        this.description = environment.version;
        this.contextValue = 'environment';

        // Different icons for different types
        if (environment.type === 'venv') {
            this.iconPath = new vscode.ThemeIcon('folder');
        } else {
            this.iconPath = new vscode.ThemeIcon('symbol-namespace');
        }

        this.tooltip = `${environment.path}\n${environment.version}`;
    }
}
