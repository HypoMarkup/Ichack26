import * as vscode from 'vscode';
import { PythonExecutor, InstalledPackage } from '../services/PythonExecutor';

export class PackageTreeProvider implements vscode.TreeDataProvider<PackageItem | InfoItem | LoadingItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<PackageItem | InfoItem | LoadingItem | undefined | null>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    private packages: InstalledPackage[] = [];
    private isLoading: boolean = true;

    constructor(private executor: PythonExecutor) {
        this.refresh();
    }

    getPythonPath(): string {
        return (this.executor as any).pythonPath;
    }

    refresh(): void {
        this.isLoading = true;
        this._onDidChangeTreeData.fire(undefined);
        this.loadPackages();
    }

    clearCache(): void {
        this.packages = [];
        this.isLoading = true;
        this._onDidChangeTreeData.fire(undefined);
    }

    private async loadPackages(): Promise<void> {
        try {
            this.packages = await this.executor.listPackages();
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to load packages: ${error}`);
            this.packages = [];
        } finally {
            this.isLoading = false;
            this._onDidChangeTreeData.fire(undefined);
        }
    }

    getTreeItem(element: PackageItem | InfoItem | LoadingItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: PackageItem | InfoItem | LoadingItem): Promise<(PackageItem | InfoItem | LoadingItem)[]> {
        if (!element) {
            // Show loading message while fetching packages
            if (this.isLoading) {
                return [new LoadingItem()];
            }

            if (this.packages.length === 0) {
                await this.loadPackages();
            }

            // Add info item at the top showing active Python
            const pythonPath = this.getPythonPath();
            const infoItem = new InfoItem(pythonPath);

            // Return info item followed by packages
            return [infoItem, ...this.packages.map(pkg => new PackageItem(pkg.name, pkg.version))];
        }
        return [];
    }

    getParent(): vscode.ProviderResult<PackageItem> {
        return null;
    }
}

export class PackageItem extends vscode.TreeItem {
    constructor(
        public readonly packageName: string,
        public readonly version: string
    ) {
        super(packageName, vscode.TreeItemCollapsibleState.None);
        this.description = version;
        this.contextValue = 'package';
        this.iconPath = new vscode.ThemeIcon('package');
        this.tooltip = `${packageName} ${version}`;
    }
}

export class InfoItem extends vscode.TreeItem {
    constructor(pythonPath: string) {
        // Show just the venv name or "System Python"
        const displayName = pythonPath.includes('venv') || pythonPath.includes('.venv') || pythonPath.includes('env')
            ? `Using: ${pythonPath.split('/').slice(-3, -1).join('/')}`
            : 'Using: System Python';

        super(displayName, vscode.TreeItemCollapsibleState.None);
        this.contextValue = 'info';
        this.iconPath = new vscode.ThemeIcon('info');
        this.tooltip = `Python path: ${pythonPath}`;
        this.description = '';
    }
}

export class LoadingItem extends vscode.TreeItem {
    constructor() {
        super('Loading packages...', vscode.TreeItemCollapsibleState.None);
        this.contextValue = 'loading';
        this.iconPath = new vscode.ThemeIcon('sync~spin');
        this.description = '';
    }
}
