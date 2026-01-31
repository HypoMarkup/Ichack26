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

    // Common standard library modules (comprehensive list)
    private readonly STDLIB_MODULES = [
        // Core
        'os', 'sys', 'json', 'math', 'random', 'datetime', 'time',
        're', 'pathlib', 'collections', 'itertools', 'functools',
        'typing', 'dataclasses', 'enum', 'abc', 'contextlib',
        // I/O and files
        'io', 'shutil', 'glob', 'tempfile', 'pickle', 'fileinput',
        'linecache', 'configparser', 'filecmp', 'fnmatch',
        // Data structures
        'array', 'bisect', 'heapq', 'queue', 'struct', 'weakref',
        'copy', 'pprint', 'reprlib', 'graphlib',
        // Text processing
        'string', 'textwrap', 'unicodedata', 'stringprep', 'difflib',
        // Binary data
        'codecs', 'base64', 'binhex', 'binascii', 'quopri', 'uu',
        // Networking
        'urllib', 'http', 'socket', 'ssl', 'select', 'selectors',
        'socketserver', 'webbrowser', 'ftplib', 'poplib', 'imaplib',
        'smtplib', 'telnetlib', 'uuid', 'ipaddress',
        // Internet data
        'email', 'mimetypes', 'html', 'xml', 'json',
        // Development
        'unittest', 'doctest', 'pdb', 'timeit', 'trace', 'traceback',
        'inspect', 'dis', 'ast', 'importlib', 'pkgutil', 'modulefinder',
        // System
        'argparse', 'getopt', 'logging', 'subprocess', 'platform',
        'ctypes', 'errno', 'signal', 'atexit', 'sysconfig',
        // Concurrency
        'threading', 'multiprocessing', 'concurrent', 'asyncio',
        '_thread', 'dummy_threading',
        // Data persistence
        'sqlite3', 'shelve', 'dbm', 'marshal',
        // Compression
        'zlib', 'gzip', 'bz2', 'lzma', 'zipfile', 'tarfile',
        // Crypto
        'hashlib', 'hmac', 'secrets',
        // OS specific
        'posix', 'pwd', 'grp', 'termios', 'tty', 'pty', 'fcntl',
        'resource', 'syslog', 'curses', 'msvcrt', 'winreg', 'winsound',
        // Misc
        'warnings', 'operator', 'calendar', 'locale', 'gettext',
        'cmd', 'shlex', 'statistics', 'decimal', 'fractions', 'numbers',
        'cmath', 'token', 'keyword', 'tokenize', 'symbol', 'parser',
        'code', 'codeop', 'formatter', 'msilib', 'distutils', 'venv',
        'ensurepip', 'zipapp', 'pydoc', 'test'
    ];

    async scanFile(filePath: string): Promise<ImportInfo[]> {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');
        const imports: ImportInfo[] = [];

        const importRegex = /^import\s+([\w.]+)/;
        const fromImportRegex = /^from\s+([\w.]+)\s+import/;

        let inBlockComment = false;

        lines.forEach((line, index) => {
            let trimmed = line.trim();

            // Handle block comments (triple quotes)
            if (trimmed.startsWith('"""') || trimmed.startsWith("'''")) {
                inBlockComment = !inBlockComment;
                return;
            }

            // Skip if we're inside a block comment
            if (inBlockComment) {
                return;
            }

            // Skip full-line comments
            if (trimmed.startsWith('#')) {
                return;
            }

            // Strip inline comments (everything after #)
            const commentIndex = trimmed.indexOf('#');
            if (commentIndex !== -1) {
                trimmed = trimmed.substring(0, commentIndex).trim();
            }

            // Skip if nothing left after removing comment
            if (!trimmed) {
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

        // Exclude patterns for directories we don't want to scan
        const excludePattern = '{**/node_modules/**,**/.venv/**,**/venv/**,**/env/**,**/virtualenv/**,**/__pycache__/**,**/site-packages/**,**/.git/**,**/build/**,**/dist/**}';

        // Scan both .py and .ipynb files
        const pythonFiles = await vscode.workspace.findFiles('**/*.py', excludePattern);
        const notebookFiles = await vscode.workspace.findFiles('**/*.ipynb', excludePattern);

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
