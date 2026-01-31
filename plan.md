# VS Code Python Pip Manager Extension - Implementation Plan

## Project Overview

A comprehensive VS Code extension for managing Python pip packages with intelligent features including virtual environment management, dependency visualization, smart uninstallation, and advanced requirements.txt generation. Designed for ICHack 2026 hackathon.

## Core Features

### Must-Have (Priority 1)
1. ✅ Virtual environment creation and detection
2. ✅ List installed packages in sidebar tree view
3. ✅ Install packages (manual + from imports + from requirements.txt)
4. ✅ Smart uninstall with orphan dependency removal
5. ✅ PyPI package search
6. ✅ Dependency visualization
7. ✅ Generate advanced requirements.txt (with hashes)

### Extended Features (Priority 2)
8. 🔄 Manage global Python installations
9. 🔄 Switch VS Code Python interpreter
10. 🔄 Documentation viewer (embedded webview)

---

## Technical Architecture

### Technology Stack
- **Language**: TypeScript
- **Framework**: VS Code Extension API v1.70+
- **Build Tool**: Webpack
- **APIs**: PyPI JSON API, pip CLI, Python venv module

### Project Structure
```
pip-manager/
├── src/
│   ├── extension.ts                    # Entry point, command registration
│   ├── providers/
│   │   ├── PackageTreeProvider.ts      # Installed packages tree view
│   │   ├── EnvironmentTreeProvider.ts  # Python environments tree view
│   │   └── DependencyTreeProvider.ts   # Dependency graph visualization
│   ├── commands/
│   │   ├── installCommands.ts          # Install, auto-install, batch
│   │   ├── uninstallCommands.ts        # Smart uninstall with orphans
│   │   ├── searchCommands.ts           # PyPI search interface
│   │   ├── environmentCommands.ts      # Venv creation/switching
│   │   └── requirementsCommands.ts     # Generate requirements files
│   ├── services/
│   │   ├── PythonExecutor.ts           # Execute pip/python commands
│   │   ├── DependencyAnalyzer.ts       # Build dependency graphs
│   │   ├── ImportScanner.ts            # Scan Python files for imports
│   │   ├── PyPIClient.ts               # Query PyPI API
│   │   └── EnvironmentDetector.ts      # Detect Python environments
│   ├── views/
│   │   └── DocumentationPanel.ts       # Webview for documentation
│   └── utils/
│       ├── outputChannel.ts            # Extension logging
│       └── types.ts                    # TypeScript interfaces
├── package.json                         # Extension manifest
├── tsconfig.json                        # TypeScript config
└── webpack.config.js                    # Bundler config
```

---

## Implementation Phases

### Phase 1: Project Setup (30 minutes)

**Goal**: Bootstrap the VS Code extension with proper configuration

**Steps**:
1. Initialize extension project:
   ```bash
   npm install -g yo generator-code
   yo code
   # Select: TypeScript, Name: pip-manager, Bundler: webpack
   cd pip-manager
   ```

2. Update `package.json` with extension manifest:
   ```json
   {
     "name": "pip-manager",
     "displayName": "Python Pip Manager",
     "description": "Intelligent pip package management for VS Code",
     "version": "0.1.0",
     "engines": { "vscode": "^1.70.0" },
     "activationEvents": [
       "onCommand:pipManager.createVenv",
       "workspaceContains:**/*.py",
       "workspaceContains:requirements.txt"
     ],
     "main": "./dist/extension.js",
     "contributes": {
       "commands": [
         { "command": "pipManager.createVenv", "title": "Pip: Create Virtual Environment" },
         { "command": "pipManager.installPackage", "title": "Pip: Install Package" },
         { "command": "pipManager.uninstallPackage", "title": "Pip: Uninstall Package" },
         { "command": "pipManager.searchPackage", "title": "Pip: Search PyPI" },
         { "command": "pipManager.autoInstallFromImports", "title": "Pip: Install Missing Imports" },
         { "command": "pipManager.installFromRequirements", "title": "Pip: Install from requirements.txt" },
         { "command": "pipManager.generateRequirements", "title": "Pip: Generate requirements.txt" },
         { "command": "pipManager.switchEnvironment", "title": "Pip: Switch Python Environment" },
         { "command": "pipManager.showDependencies", "title": "Pip: Show Dependencies" },
         { "command": "pipManager.refreshPackages", "title": "Pip: Refresh Package List" }
       ],
       "viewsContainers": {
         "activitybar": [{
           "id": "pip-manager",
           "title": "Pip Manager",
           "icon": "resources/icon.svg"
         }]
       },
       "views": {
         "pip-manager": [
           { "id": "installedPackages", "name": "Installed Packages" },
           { "id": "pythonEnvironments", "name": "Python Environments" },
           { "id": "dependencies", "name": "Dependencies" }
         ]
       },
       "menus": {
         "view/item/context": [
           {
             "command": "pipManager.uninstallPackage",
             "when": "view == installedPackages && viewItem == package"
           },
           {
             "command": "pipManager.showDependencies",
             "when": "view == installedPackages && viewItem == package"
           }
         ]
       },
       "configuration": {
         "title": "Pip Manager",
         "properties": {
           "pipManager.pythonPath": {
             "type": "string",
             "default": "python",
             "description": "Path to Python executable"
           },
           "pipManager.autoDetectVenv": {
             "type": "boolean",
             "default": true,
             "description": "Automatically detect virtual environments"
           }
         }
       }
     }
   }
   ```

3. Configure TypeScript (`tsconfig.json`):
   ```json
   {
     "compilerOptions": {
       "target": "ES2020",
       "module": "Node16",
       "lib": ["ES2020"],
       "outDir": "./dist",
       "rootDir": "./src",
       "strict": true,
       "esModuleInterop": true,
       "sourceMap": true
     },
     "include": ["src"],
     "exclude": ["node_modules"]
   }
   ```

4. Create basic folder structure:
   ```bash
   mkdir -p src/{providers,commands,services,views,utils}
   ```

### Phase 2: Core Services (1 hour)

**Goal**: Implement foundational services for Python/pip interaction

#### File: `src/services/PythonExecutor.ts`

**Purpose**: Execute pip and Python commands via child_process

**Key Implementation**:
```typescript
import { exec } from 'child_process';
import { promisify } from 'util';
import * as vscode from 'vscode';

const execAsync = promisify(exec);

export interface InstalledPackage {
  name: string;
  version: string;
}

export class PythonExecutor {
  private pythonPath: string;
  private outputChannel: vscode.OutputChannel;

  constructor() {
    const config = vscode.workspace.getConfiguration('pipManager');
    this.pythonPath = config.get('pythonPath', 'python');
    this.outputChannel = vscode.window.createOutputChannel('Pip Manager');
  }

  async listPackages(): Promise<InstalledPackage[]> {
    const cmd = `${this.pythonPath} -m pip list --format=json`;
    this.outputChannel.appendLine(`> ${cmd}`);
    const { stdout } = await execAsync(cmd);
    return JSON.parse(stdout);
  }

  async installPackage(packageName: string, version?: string): Promise<void> {
    const spec = version ? `${packageName}==${version}` : packageName;
    const cmd = `${this.pythonPath} -m pip install ${spec}`;
    this.outputChannel.appendLine(`> ${cmd}`);
    const { stdout } = await execAsync(cmd);
    this.outputChannel.appendLine(stdout);
  }

  async uninstallPackage(packageName: string): Promise<void> {
    const cmd = `${this.pythonPath} -m pip uninstall -y ${packageName}`;
    this.outputChannel.appendLine(`> ${cmd}`);
    const { stdout } = await execAsync(cmd);
    this.outputChannel.appendLine(stdout);
  }

  async showPackageInfo(packageName: string): Promise<any> {
    const cmd = `${this.pythonPath} -m pip show ${packageName}`;
    const { stdout } = await execAsync(cmd);

    // Parse pip show output
    const info: any = {};
    stdout.split('\n').forEach(line => {
      const [key, ...valueParts] = line.split(':');
      if (key && valueParts.length) {
        info[key.trim().toLowerCase()] = valueParts.join(':').trim();
      }
    });
    return info;
  }

  async createVenv(venvPath: string): Promise<void> {
    const cmd = `${this.pythonPath} -m venv ${venvPath}`;
    this.outputChannel.appendLine(`> ${cmd}`);
    await execAsync(cmd);
  }
}
```

**Testing**: Create test workspace, run `listPackages()`, verify JSON parsing

#### File: `src/services/EnvironmentDetector.ts`

**Purpose**: Detect Python environments (system + venvs)

**Key Implementation**:
```typescript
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

    // Detect system Python
    try {
      const { stdout } = await execAsync('python --version');
      environments.push({
        name: 'System Python',
        path: 'python',
        version: stdout.trim(),
        type: 'system',
        isActive: false
      });
    } catch {}

    try {
      const { stdout } = await execAsync('python3 --version');
      environments.push({
        name: 'System Python3',
        path: 'python3',
        version: stdout.trim(),
        type: 'system',
        isActive: false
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
            environments.push({
              name: candidate,
              path: venvPath,
              version,
              type: 'venv',
              isActive: true // Check if currently active
            });
          }
        }
      }
    }

    return environments;
  }

  private isValidVenv(venvPath: string): boolean {
    const pyvenvCfg = path.join(venvPath, 'pyvenv.cfg');
    const activateScript = path.join(venvPath, 'bin', 'activate');
    return fs.existsSync(pyvenvCfg) || fs.existsSync(activateScript);
  }

  private async getVenvVersion(venvPath: string): Promise<string> {
    const pythonBin = path.join(venvPath, 'bin', 'python');
    try {
      const { stdout } = await execAsync(`${pythonBin} --version`);
      return stdout.trim();
    } catch {
      return 'Unknown';
    }
  }
}
```

**Testing**: Create `.venv` in workspace, verify detection

#### File: `src/services/PyPIClient.ts`

**Purpose**: Query PyPI JSON API for package search and info

**Key Implementation**:
```typescript
import fetch from 'node-fetch';

export interface PyPIPackageInfo {
  name: string;
  summary: string;
  version: string;
  author: string;
  homePage?: string;
  requires?: string[];
}

export class PyPIClient {
  private readonly PYPI_API = 'https://pypi.org/pypi';

  async getPackageInfo(packageName: string): Promise<PyPIPackageInfo | null> {
    try {
      const response = await fetch(`${this.PYPI_API}/${packageName}/json`);
      if (!response.ok) return null;

      const data = await response.json() as any;
      return {
        name: data.info.name,
        summary: data.info.summary,
        version: data.info.version,
        author: data.info.author,
        homePage: data.info.home_page,
        requires: data.info.requires_dist || []
      };
    } catch {
      return null;
    }
  }

  async searchPackages(query: string): Promise<PyPIPackageInfo[]> {
    // PyPI removed official search API, use simple.pypi.org or limit to exact match
    // For hackathon, we'll do prefix matching from warehouse API
    // Alternative: use third-party search service or just support exact lookup
    try {
      const info = await this.getPackageInfo(query);
      return info ? [info] : [];
    } catch {
      return [];
    }
  }
}
```

**Note**: PyPI search API is deprecated. For hackathon, implement basic exact match. Alternative: scrape or use third-party service.

**Testing**: Query 'requests' package, verify info returned

### Phase 3: Tree View Providers (1 hour)

**Goal**: Display packages and environments in VS Code sidebar

#### File: `src/providers/PackageTreeProvider.ts`

**Purpose**: Show installed packages in tree view with refresh capability

**Key Implementation**:
```typescript
import * as vscode from 'vscode';
import { PythonExecutor, InstalledPackage } from '../services/PythonExecutor';

export class PackageTreeProvider implements vscode.TreeDataProvider<PackageItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<PackageItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private packages: InstalledPackage[] = [];

  constructor(private executor: PythonExecutor) {
    this.refresh();
  }

  refresh(): void {
    this.loadPackages();
    this._onDidChangeTreeData.fire(undefined);
  }

  private async loadPackages(): Promise<void> {
    try {
      this.packages = await this.executor.listPackages();
    } catch (error) {
      vscode.window.showErrorMessage('Failed to load packages');
    }
  }

  getTreeItem(element: PackageItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: PackageItem): Promise<PackageItem[]> {
    if (!element) {
      return this.packages.map(pkg => new PackageItem(pkg.name, pkg.version));
    }
    return [];
  }
}

class PackageItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly version: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = version;
    this.contextValue = 'package';
    this.iconPath = new vscode.ThemeIcon('package');
    this.tooltip = `${label} ${version}`;
  }
}
```

**Testing**: Open extension, verify packages appear in sidebar

#### File: `src/providers/EnvironmentTreeProvider.ts`

**Purpose**: Show Python environments in tree view

**Key Implementation**: Similar to PackageTreeProvider, but for PythonEnvironment objects

**Testing**: Verify system Python and venvs are listed

### Phase 4: Install & Uninstall Commands (1 hour)

**Goal**: Implement basic package installation and removal

#### File: `src/commands/installCommands.ts`

**Key Commands**:

1. **Manual Install**: Prompt user for package name and version
```typescript
export async function installPackageCommand(
  executor: PythonExecutor,
  treeProvider: PackageTreeProvider
) {
  const packageName = await vscode.window.showInputBox({
    prompt: 'Enter package name',
    placeHolder: 'e.g., requests, numpy'
  });

  if (!packageName) return;

  const version = await vscode.window.showInputBox({
    prompt: 'Enter version (optional)',
    placeHolder: 'Leave empty for latest'
  });

  try {
    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: `Installing ${packageName}...`
    }, async () => {
      await executor.installPackage(packageName, version);
    });

    vscode.window.showInformationMessage(`Installed ${packageName}`);
    treeProvider.refresh();
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to install: ${error}`);
  }
}
```

2. **Install from requirements.txt**:
```typescript
export async function installFromRequirementsCommand(executor: PythonExecutor) {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) return;

  const requirementsPath = path.join(workspaceFolder.uri.fsPath, 'requirements.txt');
  if (!fs.existsSync(requirementsPath)) {
    vscode.window.showErrorMessage('requirements.txt not found');
    return;
  }

  await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: 'Installing from requirements.txt...'
  }, async () => {
    const cmd = `pip install -r ${requirementsPath}`;
    await executor.executeCommand(cmd);
  });

  vscode.window.showInformationMessage('Packages installed successfully');
}
```

**Testing**: Install a package, verify it appears in tree view

#### File: `src/commands/uninstallCommands.ts`

**Key Implementation**:
```typescript
export async function uninstallPackageCommand(
  executor: PythonExecutor,
  item: PackageItem,
  treeProvider: PackageTreeProvider
) {
  const packageName = item.label;

  const confirm = await vscode.window.showWarningMessage(
    `Uninstall ${packageName}?`,
    'Yes', 'No'
  );

  if (confirm !== 'Yes') return;

  try {
    await executor.uninstallPackage(packageName);
    vscode.window.showInformationMessage(`Uninstalled ${packageName}`);

    // Check for orphaned dependencies
    const orphans = await findOrphanedPackages(executor);
    if (orphans.length > 0) {
      const removeOrphans = await vscode.window.showInformationMessage(
        `Found ${orphans.length} unused dependencies. Remove them?`,
        'Yes', 'No'
      );

      if (removeOrphans === 'Yes') {
        for (const orphan of orphans) {
          await executor.uninstallPackage(orphan);
        }
      }
    }

    treeProvider.refresh();
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to uninstall: ${error}`);
  }
}

async function findOrphanedPackages(executor: PythonExecutor): Promise<string[]> {
  // Implementation in DependencyAnalyzer
  return [];
}
```

**Testing**: Install and uninstall a package, verify tree updates

### Phase 5: Dependency Analysis (1.5 hours)

**Goal**: Build dependency graph and detect orphaned packages

#### File: `src/services/DependencyAnalyzer.ts`

**Purpose**: Analyze package dependencies and find orphans

**Key Implementation**:
```typescript
import { PythonExecutor } from './PythonExecutor';

interface DependencyGraph {
  [packageName: string]: string[]; // package -> list of dependencies
}

interface ReverseDependencyGraph {
  [packageName: string]: string[]; // package -> list of packages that depend on it
}

export class DependencyAnalyzer {
  constructor(private executor: PythonExecutor) {}

  async buildDependencyGraph(): Promise<DependencyGraph> {
    const packages = await this.executor.listPackages();
    const graph: DependencyGraph = {};

    for (const pkg of packages) {
      const info = await this.executor.showPackageInfo(pkg.name);
      const requires = info.requires ? info.requires.split(',').map((s: string) => s.trim()) : [];
      graph[pkg.name] = requires;
    }

    return graph;
  }

  async buildReverseDependencyGraph(): Promise<ReverseDependencyGraph> {
    const depGraph = await this.buildDependencyGraph();
    const reverseGraph: ReverseDependencyGraph = {};

    // Initialize
    for (const pkg in depGraph) {
      reverseGraph[pkg] = [];
    }

    // Build reverse mapping
    for (const pkg in depGraph) {
      for (const dep of depGraph[pkg]) {
        if (!reverseGraph[dep]) reverseGraph[dep] = [];
        reverseGraph[dep].push(pkg);
      }
    }

    return reverseGraph;
  }

  async findOrphanedPackages(excludePackages: string[] = []): Promise<string[]> {
    const reverseGraph = await this.buildReverseDependencyGraph();
    const orphans: string[] = [];

    for (const pkg in reverseGraph) {
      // Skip if it's in the exclude list or is a top-level package
      if (excludePackages.includes(pkg)) continue;

      // If no packages depend on it, it's an orphan
      if (reverseGraph[pkg].length === 0) {
        orphans.push(pkg);
      }
    }

    return orphans;
  }

  async getPackageDependencies(packageName: string): Promise<string[]> {
    const graph = await this.buildDependencyGraph();
    return graph[packageName] || [];
  }

  async getPackageDependents(packageName: string): Promise<string[]> {
    const reverseGraph = await this.buildReverseDependencyGraph();
    return reverseGraph[packageName] || [];
  }
}
```

**Testing**: Install package with dependencies, uninstall, verify orphans detected

#### File: `src/providers/DependencyTreeProvider.ts`

**Purpose**: Visualize dependency tree for a selected package

**Key Implementation**: Tree view showing package → dependencies → sub-dependencies

**Testing**: Select package, verify dependency tree displayed

### Phase 6: Auto-Install from Imports (1.5 hours)

**Goal**: Scan Python files for imports and suggest missing packages

#### File: `src/services/ImportScanner.ts`

**Purpose**: Parse Python files and extract import statements

**Key Implementation**:
```typescript
import * as vscode from 'vscode';
import * as fs from 'fs';

export interface ImportInfo {
  moduleName: string;
  isFromImport: boolean;
  lineNumber: number;
}

export class ImportScanner {
  // Map of import names to PyPI package names (when they differ)
  private readonly IMPORT_TO_PACKAGE: { [key: string]: string } = {
    'cv2': 'opencv-python',
    'PIL': 'Pillow',
    'sklearn': 'scikit-learn',
    'yaml': 'pyyaml',
    // Add more mappings as needed
  };

  async scanFile(filePath: string): Promise<ImportInfo[]> {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const imports: ImportInfo[] = [];

    const importRegex = /^import\s+([\w.]+)/;
    const fromImportRegex = /^from\s+([\w.]+)\s+import/;

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      let match = importRegex.exec(trimmed);
      if (match) {
        imports.push({
          moduleName: match[1].split('.')[0], // Get top-level module
          isFromImport: false,
          lineNumber: index + 1
        });
        return;
      }

      match = fromImportRegex.exec(trimmed);
      if (match) {
        imports.push({
          moduleName: match[1].split('.')[0],
          isFromImport: true,
          lineNumber: index + 1
        });
      }
    });

    return imports;
  }

  async scanWorkspace(): Promise<ImportInfo[]> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) return [];

    const pythonFiles = await vscode.workspace.findFiles('**/*.py');
    const allImports: ImportInfo[] = [];

    for (const file of pythonFiles) {
      const imports = await this.scanFile(file.fsPath);
      allImports.push(...imports);
    }

    return allImports;
  }

  getPackageName(moduleName: string): string {
    return this.IMPORT_TO_PACKAGE[moduleName] || moduleName;
  }

  async findMissingPackages(
    imports: ImportInfo[],
    installedPackages: string[]
  ): Promise<string[]> {
    const uniqueModules = [...new Set(imports.map(i => i.moduleName))];
    const missing: string[] = [];

    for (const module of uniqueModules) {
      const packageName = this.getPackageName(module);
      if (!installedPackages.includes(packageName) && !this.isStdLib(module)) {
        missing.push(packageName);
      }
    }

    return missing;
  }

  private isStdLib(moduleName: string): boolean {
    // List of common standard library modules
    const stdlibs = [
      'os', 'sys', 'json', 'math', 'random', 'datetime', 'time',
      're', 'pathlib', 'collections', 'itertools', 'functools',
      'typing', 'dataclasses', 'enum', 'abc', 'contextlib'
    ];
    return stdlibs.includes(moduleName);
  }
}
```

**Testing**: Create Python file with imports, scan, verify missing packages detected

#### File: `src/commands/autoInstallCommand.ts`

**Key Implementation**:
```typescript
export async function autoInstallFromImportsCommand(
  executor: PythonExecutor,
  scanner: ImportScanner,
  treeProvider: PackageTreeProvider
) {
  const imports = await scanner.scanWorkspace();
  const installed = (await executor.listPackages()).map(p => p.name);
  const missing = await scanner.findMissingPackages(imports, installed);

  if (missing.length === 0) {
    vscode.window.showInformationMessage('All imports are satisfied!');
    return;
  }

  const selected = await vscode.window.showQuickPick(missing, {
    canPickMany: true,
    placeHolder: `Select packages to install (${missing.length} missing)`
  });

  if (!selected || selected.length === 0) return;

  await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: 'Installing packages...'
  }, async (progress) => {
    for (let i = 0; i < selected.length; i++) {
      progress.report({
        message: `Installing ${selected[i]} (${i + 1}/${selected.length})...`
      });
      await executor.installPackage(selected[i]);
    }
  });

  vscode.window.showInformationMessage(`Installed ${selected.length} packages`);
  treeProvider.refresh();
}
```

**Testing**: Create file with `import requests`, run auto-install, verify installation

### Phase 7: Advanced Requirements Generation (1 hour)

**Goal**: Generate requirements.txt with hashes and extras

#### File: `src/commands/requirementsCommands.ts`

**Key Implementation**:
```typescript
import * as fs from 'fs';
import * as path from 'path';

export async function generateRequirementsCommand(
  executor: PythonExecutor,
  analyzer: DependencyAnalyzer
) {
  const packages = await executor.listPackages();
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) return;

  const options = await vscode.window.showQuickPick([
    { label: 'Simple (package==version)', value: 'simple' },
    { label: 'With hashes (secure)', value: 'hashes' },
    { label: 'With dependency tree (commented)', value: 'tree' }
  ], { placeHolder: 'Select requirements.txt format' });

  if (!options) return;

  let content = '';

  if (options.value === 'simple') {
    content = packages.map(p => `${p.name}==${p.version}`).join('\n');
  } else if (options.value === 'hashes') {
    content = await generateWithHashes(executor, packages);
  } else if (options.value === 'tree') {
    content = await generateWithTree(executor, analyzer, packages);
  }

  const requirementsPath = path.join(workspaceFolder.uri.fsPath, 'requirements.txt');
  fs.writeFileSync(requirementsPath, content);

  vscode.window.showInformationMessage('requirements.txt generated!');
  vscode.workspace.openTextDocument(requirementsPath).then(doc => {
    vscode.window.showTextDocument(doc);
  });
}

async function generateWithHashes(
  executor: PythonExecutor,
  packages: InstalledPackage[]
): Promise<string> {
  // Use pip-compile or pip hash
  const lines: string[] = [];

  for (const pkg of packages) {
    try {
      const hashCmd = `pip hash ${pkg.name}==${pkg.version}`;
      const { stdout } = await executor.executeCommand(hashCmd);
      // Parse hash from output
      lines.push(`${pkg.name}==${pkg.version} --hash=${stdout.trim()}`);
    } catch {
      lines.push(`${pkg.name}==${pkg.version}`);
    }
  }

  return lines.join('\n');
}

async function generateWithTree(
  executor: PythonExecutor,
  analyzer: DependencyAnalyzer,
  packages: InstalledPackage[]
): Promise<string> {
  const depGraph = await analyzer.buildDependencyGraph();
  const lines: string[] = [];

  for (const pkg of packages) {
    lines.push(`${pkg.name}==${pkg.version}`);

    const deps = depGraph[pkg.name] || [];
    if (deps.length > 0) {
      lines.push(`  # Dependencies: ${deps.join(', ')}`);
    }
  }

  return lines.join('\n');
}
```

**Testing**: Generate requirements.txt, verify format and hashes

### Phase 8: Environment Management (1 hour)

**Goal**: Create venvs and switch between environments

#### File: `src/commands/environmentCommands.ts`

**Key Commands**:

1. **Create Virtual Environment**:
```typescript
export async function createVenvCommand(
  executor: PythonExecutor,
  detector: EnvironmentDetector,
  envTreeProvider: EnvironmentTreeProvider
) {
  const venvName = await vscode.window.showInputBox({
    prompt: 'Enter virtual environment name',
    value: '.venv'
  });

  if (!venvName) return;

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) return;

  const venvPath = path.join(workspaceFolder.uri.fsPath, venvName);

  try {
    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: `Creating virtual environment: ${venvName}...`
    }, async () => {
      await executor.createVenv(venvPath);
    });

    vscode.window.showInformationMessage(`Virtual environment created: ${venvName}`);
    envTreeProvider.refresh();

    // Prompt to activate
    const activate = await vscode.window.showInformationMessage(
      'Activate this environment?',
      'Yes', 'No'
    );

    if (activate === 'Yes') {
      await switchEnvironmentCommand(venvPath);
    }
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to create venv: ${error}`);
  }
}
```

2. **Switch Environment**:
```typescript
export async function switchEnvironmentCommand(pythonPath: string) {
  // Update VS Code Python configuration
  await vscode.workspace.getConfiguration('python').update(
    'defaultInterpreterPath',
    pythonPath,
    vscode.ConfigurationTarget.Workspace
  );

  // Reload window to apply changes
  const reload = await vscode.window.showInformationMessage(
    'Environment switched. Reload window to apply changes?',
    'Reload', 'Later'
  );

  if (reload === 'Reload') {
    vscode.commands.executeCommand('workbench.action.reloadWindow');
  }
}
```

**Testing**: Create venv, switch to it, verify packages are isolated

### Phase 9: PyPI Search & Documentation (Optional - 1 hour)

**Goal**: Search packages and view documentation

#### File: `src/commands/searchCommands.ts`

**Key Implementation**:
```typescript
export async function searchPackageCommand(
  pypiClient: PyPIClient,
  executor: PythonExecutor
) {
  const query = await vscode.window.showInputBox({
    prompt: 'Search PyPI packages',
    placeHolder: 'e.g., requests, flask'
  });

  if (!query) return;

  const packageInfo = await pypiClient.getPackageInfo(query);

  if (!packageInfo) {
    vscode.window.showErrorMessage(`Package "${query}" not found`);
    return;
  }

  const action = await vscode.window.showInformationMessage(
    `${packageInfo.name} v${packageInfo.version}\n${packageInfo.summary}`,
    'Install', 'View Details', 'Cancel'
  );

  if (action === 'Install') {
    await executor.installPackage(packageInfo.name);
  } else if (action === 'View Details') {
    // Open documentation panel
  }
}
```

#### File: `src/views/DocumentationPanel.ts`

**Purpose**: Display package documentation in webview

**Key Implementation**: Create webview panel, fetch docs from PyPI/ReadTheDocs, render HTML

**Testing**: Search package, view docs, verify rendering

---

## Main Extension Entry Point

### File: `src/extension.ts`

**Purpose**: Register all commands and activate extension

**Key Implementation**:
```typescript
import * as vscode from 'vscode';
import { PythonExecutor } from './services/PythonExecutor';
import { EnvironmentDetector } from './services/EnvironmentDetector';
import { DependencyAnalyzer } from './services/DependencyAnalyzer';
import { ImportScanner } from './services/ImportScanner';
import { PyPIClient } from './services/PyPIClient';
import { PackageTreeProvider } from './providers/PackageTreeProvider';
import { EnvironmentTreeProvider } from './providers/EnvironmentTreeProvider';
import { installPackageCommand, installFromRequirementsCommand } from './commands/installCommands';
import { uninstallPackageCommand } from './commands/uninstallCommands';
import { autoInstallFromImportsCommand } from './commands/autoInstallCommand';
import { createVenvCommand, switchEnvironmentCommand } from './commands/environmentCommands';
import { generateRequirementsCommand } from './commands/requirementsCommands';
import { searchPackageCommand } from './commands/searchCommands';

export function activate(context: vscode.ExtensionContext) {
  // Initialize services
  const executor = new PythonExecutor();
  const detector = new EnvironmentDetector();
  const analyzer = new DependencyAnalyzer(executor);
  const scanner = new ImportScanner();
  const pypiClient = new PyPIClient();

  // Initialize tree providers
  const packageTreeProvider = new PackageTreeProvider(executor);
  const envTreeProvider = new EnvironmentTreeProvider(detector);

  // Register tree views
  vscode.window.registerTreeDataProvider('installedPackages', packageTreeProvider);
  vscode.window.registerTreeDataProvider('pythonEnvironments', envTreeProvider);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('pipManager.createVenv', () =>
      createVenvCommand(executor, detector, envTreeProvider)
    ),
    vscode.commands.registerCommand('pipManager.installPackage', () =>
      installPackageCommand(executor, packageTreeProvider)
    ),
    vscode.commands.registerCommand('pipManager.uninstallPackage', (item) =>
      uninstallPackageCommand(executor, item, packageTreeProvider)
    ),
    vscode.commands.registerCommand('pipManager.searchPackage', () =>
      searchPackageCommand(pypiClient, executor)
    ),
    vscode.commands.registerCommand('pipManager.autoInstallFromImports', () =>
      autoInstallFromImportsCommand(executor, scanner, packageTreeProvider)
    ),
    vscode.commands.registerCommand('pipManager.installFromRequirements', () =>
      installFromRequirementsCommand(executor)
    ),
    vscode.commands.registerCommand('pipManager.generateRequirements', () =>
      generateRequirementsCommand(executor, analyzer)
    ),
    vscode.commands.registerCommand('pipManager.refreshPackages', () =>
      packageTreeProvider.refresh()
    )
  );

  // Create status bar item
  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.text = '$(package) Pip Manager';
  statusBarItem.command = 'pipManager.refreshPackages';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);
}

export function deactivate() {
  // Cleanup
}
```

---

## Testing Strategy

### Manual Testing Checklist

1. **Basic Installation**:
   - [ ] Load extension in VS Code (F5)
   - [ ] Verify sidebar shows "Pip Manager"
   - [ ] Verify package tree loads

2. **Package Management**:
   - [ ] Install package manually
   - [ ] Uninstall package
   - [ ] Verify tree refreshes

3. **Environment Management**:
   - [ ] Create virtual environment
   - [ ] Switch between environments
   - [ ] Verify packages are isolated

4. **Auto-Install**:
   - [ ] Create Python file with imports
   - [ ] Run auto-install command
   - [ ] Verify missing packages detected

5. **Requirements.txt**:
   - [ ] Generate simple requirements.txt
   - [ ] Generate with hashes
   - [ ] Install from requirements.txt

6. **Dependency Management**:
   - [ ] Install package with dependencies
   - [ ] Uninstall and verify orphan detection
   - [ ] View dependency tree

### Unit Testing

Create tests in `src/test/` directory:
- `importScanner.test.ts`: Test import parsing
- `dependencyAnalyzer.test.ts`: Test graph building
- `environmentDetector.test.ts`: Test venv detection

---

## Critical Implementation Details

### 1. Python Path Detection
Always use `python -m pip` instead of `pip` directly to ensure correct Python version.

### 2. Error Handling
Wrap all executor commands in try-catch and show user-friendly error messages.

### 3. Progress Indicators
Use `vscode.window.withProgress` for long-running operations (install, uninstall).

### 4. Refresh Strategy
Automatically refresh tree views after:
- Package installation
- Package uninstallation
- Environment switch
- Requirements.txt installation

### 5. Orphan Detection Algorithm
1. Build reverse dependency graph
2. After uninstall, find packages with zero dependents
3. Exclude standard library and top-level user packages
4. Prompt user before removing

### 6. Import-to-Package Mapping
Maintain dictionary of import names that differ from package names:
- `cv2` → `opencv-python`
- `PIL` → `Pillow`
- `sklearn` → `scikit-learn`

### 7. Standard Library Detection
Maintain list of standard library modules to avoid false positives in auto-install.

---

## Potential Challenges & Solutions

### Challenge 1: PyPI Search API Deprecated
**Solution**: Use exact package lookup or integrate third-party search service. For hackathon, implement simple exact match.

### Challenge 2: Hash Generation Performance
**Solution**: Make hash generation optional (default off). Use `pip-tools` if available, otherwise skip hashes.

### Challenge 3: Dependency Graph Complexity
**Solution**: Limit depth to 2 levels for performance. Cache graph and invalidate on install/uninstall.

### Challenge 4: Cross-Platform venv Activation
**Solution**: Different paths for Windows vs Unix:
- Unix: `venv/bin/python`
- Windows: `venv\\Scripts\\python.exe`

### Challenge 5: Detecting Active Environment
**Solution**: Check `VIRTUAL_ENV` environment variable or parse VS Code Python extension settings.

### Challenge 6: Large Workspaces
**Solution**: Debounce file scanning, limit to 100 Python files, use background tasks.

---

## Extension Publishing (Post-Hackathon)

1. **Package Extension**:
   ```bash
   npm install -g vsce
   vsce package
   ```

2. **Test `.vsix` file**:
   ```bash
   code --install-extension pip-manager-0.1.0.vsix
   ```

3. **Publish to Marketplace**:
   ```bash
   vsce publish
   ```

---

## Hackathon Presentation Tips

1. **Demo Flow**:
   - Open Python project without venv
   - Show creating venv with one command
   - Create Python file with imports
   - Show auto-install detecting missing packages
   - Show dependency tree
   - Uninstall package and detect orphans
   - Generate requirements.txt with hashes

2. **Key Selling Points**:
   - **Simplicity**: No terminal commands needed
   - **Intelligence**: Auto-detects missing imports
   - **Safety**: Warns about breaking dependencies
   - **Completeness**: Handles entire pip workflow

3. **Sponsor Category Alignment**:
   - **Bending Spoons (Occam Award)**: Simple, clean UI with complex functionality underneath
   - **JetBrains (Easy Agents)**: Could extend with AI agent for package recommendations

---

## Implementation Timeline (Hackathon)

- **Hour 0-1**: Project setup + core services (Phases 1-2)
- **Hour 1-2**: Tree views + basic commands (Phases 3-4)
- **Hour 2-3**: Dependency analysis (Phase 5)
- **Hour 3-4**: Auto-install from imports (Phase 6)
- **Hour 4-5**: Requirements generation (Phase 7)
- **Hour 5-6**: Environment management + polish (Phase 8)
- **Hour 6+**: Documentation viewer (Phase 9, optional)

---

## Critical Files Summary

| File | Purpose | Priority |
|------|---------|----------|
| `extension.ts` | Entry point, command registration | P0 |
| `PythonExecutor.ts` | Execute pip commands | P0 |
| `PackageTreeProvider.ts` | Display packages | P0 |
| `installCommands.ts` | Install functionality | P0 |
| `uninstallCommands.ts` | Uninstall functionality | P0 |
| `DependencyAnalyzer.ts` | Dependency graph | P1 |
| `ImportScanner.ts` | Scan Python imports | P1 |
| `EnvironmentDetector.ts` | Detect Python envs | P1 |
| `requirementsCommands.ts` | Generate requirements | P1 |
| `environmentCommands.ts` | Venv management | P2 |
| `PyPIClient.ts` | PyPI API integration | P2 |
| `DocumentationPanel.ts` | Docs viewer | P3 |

---

## Verification & Testing

After implementing each phase, verify:
1. Extension loads without errors (check Debug Console)
2. Commands appear in Command Palette
3. Tree views populate with data
4. Operations complete successfully
5. UI refreshes after operations
6. Error messages display correctly

**Final Smoke Test**:
1. Create new Python project
2. Create venv
3. Install `requests` package
4. Create `app.py` with `import flask`
5. Run auto-install (should suggest Flask)
6. Generate requirements.txt
7. Uninstall requests
8. Verify orphans detected

---

## Additional Resources

- VS Code Extension API: https://code.visualstudio.com/api
- PyPI JSON API: https://warehouse.pypa.io/api-reference/json.html
- pip documentation: https://pip.pypa.io/en/stable/
- VS Code Extension Samples: https://github.com/microsoft/vscode-extension-samples

---

**END OF PLAN**

This plan is comprehensive, actionable, and ready to be copy-pasted to another Claude instance for implementation. Good luck with your hackathon!
