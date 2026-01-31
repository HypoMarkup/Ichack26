import * as vscode from 'vscode';
import * as fs from 'fs';

export interface ImportInfo {
    moduleName: string;
    isFromImport: boolean;
    lineNumber: number;
    filePath: string;
}

export class ImportScanner {
    // Map of import names to PyPI package names (when they differ)
    private readonly IMPORT_TO_PACKAGE: { [key: string]: string } = {
        'cv2': 'opencv-python',
        'PIL': 'Pillow',
        'sklearn': 'scikit-learn',
        'yaml': 'pyyaml',
        'bs4': 'beautifulsoup4',
        'dotenv': 'python-dotenv',
    };

    // Common standard library modules (partial list)
    private readonly STDLIB_MODULES = [
        'os', 'sys', 'json', 'math', 'random', 'datetime', 'time',
        're', 'pathlib', 'collections', 'itertools', 'functools',
        'typing', 'dataclasses', 'enum', 'abc', 'contextlib',
        'argparse', 'logging', 'subprocess', 'threading', 'multiprocessing',
        'asyncio', 'unittest', 'csv', 'html', 'xml', 'email',
        'urllib', 'http', 'socket', 'ssl', 'hashlib', 'secrets',
        'io', 'shutil', 'glob', 'tempfile', 'pickle', 'sqlite3',
        'warnings', 'traceback', 'inspect', 'copy', 'operator'
    ];

    async scanFile(filePath: string): Promise<ImportInfo[]> {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');
        const imports: ImportInfo[] = [];

        const importRegex = /^import\s+([\w.]+)/;
        const fromImportRegex = /^from\s+([\w.]+)\s+import/;

        lines.forEach((line, index) => {
            const trimmed = line.trim();

            // Skip comments
            if (trimmed.startsWith('#')) {
                return;
            }

            let match = importRegex.exec(trimmed);
            if (match) {
                imports.push({
                    moduleName: match[1].split('.')[0], // Get top-level module
                    isFromImport: false,
                    lineNumber: index + 1,
                    filePath
                });
                return;
            }

            match = fromImportRegex.exec(trimmed);
            if (match) {
                imports.push({
                    moduleName: match[1].split('.')[0],
                    isFromImport: true,
                    lineNumber: index + 1,
                    filePath
                });
            }
        });

        return imports;
    }

    async scanWorkspace(): Promise<ImportInfo[]> {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            return [];
        }

        // Scan both .py and .ipynb files
        const pythonFiles = await vscode.workspace.findFiles('**/*.py', '**/node_modules/**');
        const notebookFiles = await vscode.workspace.findFiles('**/*.ipynb', '**/node_modules/**');

        const allImports: ImportInfo[] = [];

        // Scan Python files
        for (const file of pythonFiles) {
            const imports = await this.scanFile(file.fsPath);
            allImports.push(...imports);
        }

        // Scan notebook files
        for (const file of notebookFiles) {
            const imports = await this.scanNotebook(file.fsPath);
            allImports.push(...imports);
        }

        return allImports;
    }

    async scanNotebook(filePath: string): Promise<ImportInfo[]> {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const notebook = JSON.parse(content);
            const allImports: ImportInfo[] = [];

            // Extract code cells
            if (notebook.cells && Array.isArray(notebook.cells)) {
                for (let cellIndex = 0; cellIndex < notebook.cells.length; cellIndex++) {
                    const cell = notebook.cells[cellIndex];

                    // Only process code cells
                    if (cell.cell_type === 'code' && cell.source) {
                        // cell.source can be a string or array of strings
                        const sourceLines = Array.isArray(cell.source)
                            ? cell.source
                            : [cell.source];

                        const codeText = sourceLines.join('');
                        const lines = codeText.split('\n');

                        const importRegex = /^import\s+([\w.]+)/;
                        const fromImportRegex = /^from\s+([\w.]+)\s+import/;

                        lines.forEach((line: string, lineIndex: number) => {
                            const trimmed = line.trim();

                            if (trimmed.startsWith('#')) {
                                return;
                            }

                            let match = importRegex.exec(trimmed);
                            if (match) {
                                allImports.push({
                                    moduleName: match[1].split('.')[0],
                                    isFromImport: false,
                                    lineNumber: lineIndex + 1,
                                    filePath: `${filePath}#cell${cellIndex + 1}`
                                });
                                return;
                            }

                            match = fromImportRegex.exec(trimmed);
                            if (match) {
                                allImports.push({
                                    moduleName: match[1].split('.')[0],
                                    isFromImport: true,
                                    lineNumber: lineIndex + 1,
                                    filePath: `${filePath}#cell${cellIndex + 1}`
                                });
                            }
                        });
                    }
                }
            }

            return allImports;
        } catch (error) {
            // If parsing fails, just return empty array
            return [];
        }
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

            // Skip if it's stdlib or already installed
            if (!this.isStdLib(module) && !installedPackages.includes(packageName)) {
                missing.push(packageName);
            }
        }

        return missing;
    }

    private isStdLib(moduleName: string): boolean {
        return this.STDLIB_MODULES.includes(moduleName);
    }
}
