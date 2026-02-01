import * as vscode from 'vscode';

export class PackageStateManager {
    private static readonly USER_INSTALLED_KEY = 'userInstalledPackages';

    constructor(private context: vscode.ExtensionContext) {}

    markAsUserInstalled(packageName: string): void {
        const userInstalled = this.getUserInstalledPackages();
        if (!userInstalled.includes(packageName)) {
            userInstalled.push(packageName);
            this.context.workspaceState.update(
                PackageStateManager.USER_INSTALLED_KEY,
                userInstalled
            );
        }
    }

    markAsAutoInstalled(packageName: string): void {
        // Auto-installed packages are just not in the user-installed list
        // No need to explicitly track them
    }

    isUserInstalled(packageName: string): boolean {
        const userInstalled = this.getUserInstalledPackages();
        return userInstalled.includes(packageName);
    }

    getUserInstalledPackages(): string[] {
        return this.context.workspaceState.get<string[]>(
            PackageStateManager.USER_INSTALLED_KEY,
            []
        );
    }

    removePackage(packageName: string): void {
        const userInstalled = this.getUserInstalledPackages();
        const filtered = userInstalled.filter(pkg => pkg !== packageName);
        this.context.workspaceState.update(
            PackageStateManager.USER_INSTALLED_KEY,
            filtered
        );
    }

    clearAll(): void {
        this.context.workspaceState.update(
            PackageStateManager.USER_INSTALLED_KEY,
            []
        );
    }
}
