import * as vscode from 'vscode';
import { DependencyAnalyzer } from '../services/DependencyAnalyzer';
import { PackageStateManager } from '../services/PackageStateManager';
import { PythonExecutor } from '../services/PythonExecutor';

export class DependencyGraphPanel {
    public static currentPanel: DependencyGraphPanel | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private _disposables: vscode.Disposable[] = [];

    private constructor(
        panel: vscode.WebviewPanel,
        private analyzer: DependencyAnalyzer,
        private stateManager: PackageStateManager,
        private executor: PythonExecutor
    ) {
        this._panel = panel;
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
        this._update();
    }

    public static async createOrShow(
        extensionUri: vscode.Uri,
        analyzer: DependencyAnalyzer,
        stateManager: PackageStateManager,
        executor: PythonExecutor
    ) {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        if (DependencyGraphPanel.currentPanel) {
            DependencyGraphPanel.currentPanel._panel.reveal(column);
            DependencyGraphPanel.currentPanel._update();
            return;
        }

        const panel = vscode.window.createWebviewPanel(
            'pipDependencyGraph',
            'Dependency Graph',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [extensionUri]
            }
        );

        DependencyGraphPanel.currentPanel = new DependencyGraphPanel(
            panel,
            analyzer,
            stateManager,
            executor
        );
    }

    private async _update() {
        this._panel.webview.html = await this._getHtmlForWebview();
    }

    private async _getHtmlForWebview(): Promise<string> {
        // Get dependency data
        const packages = await this.executor.listPackages();
        const depGraph = await this.analyzer.buildDependencyGraph();
        const userInstalled = this.stateManager.getUserInstalledPackages();

        console.log('DependencyGraph Debug:', {
            packagesCount: packages.length,
            depGraphKeys: Object.keys(depGraph).length,
            userInstalledCount: userInstalled.length
        });

        // Build nodes and edges for visualization
        const nodes: any[] = [];
        const edges: any[] = [];

        // Create edges first to determine which packages have dependents
        const packagesWithDependents = new Set<string>();
        for (const [pkg, deps] of Object.entries(depGraph)) {
            for (const dep of deps) {
                // Only create edge if the dependency exists in our package list
                if (packages.find(p => p.name === dep)) {
                    edges.push({
                        from: pkg,
                        to: dep,
                        arrows: 'to',
                        color: { color: '#666666', opacity: 0.6 },
                        width: 2
                    });
                    packagesWithDependents.add(dep); // Mark this package as having something depend on it
                }
            }
        }

        // Create nodes
        for (const pkg of packages) {
            const isUserInstalled = userInstalled.includes(pkg.name);

            nodes.push({
                id: pkg.name,
                label: `${pkg.name}\n${pkg.version}`,
                color: isUserInstalled ? '#4CAF50' : '#9E9E9E',
                font: {
                    color: '#ffffff',
                    size: 14
                },
                shape: 'box',
                margin: 10,
                borderWidth: 2,
                borderWidthSelected: 4
            });
        }

        const graphData = {
            nodes,
            edges
        };

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dependency Graph</title>
    <script src="https://unpkg.com/vis-network@9.1.2/dist/vis-network.min.js"></script>
    <style>
        body {
            margin: 0;
            padding: 0;
            overflow: hidden;
            background-color: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
        }
        #network {
            width: 100vw;
            height: 100vh;
        }
        .controls {
            position: absolute;
            top: 10px;
            left: 10px;
            background: var(--vscode-editor-background);
            padding: 10px;
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            z-index: 1000;
        }
        .legend {
            position: absolute;
            top: 10px;
            right: 10px;
            background: var(--vscode-editor-background);
            padding: 10px;
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            z-index: 1000;
        }
        .legend-item {
            display: flex;
            align-items: center;
            margin-bottom: 5px;
        }
        .legend-box {
            width: 20px;
            height: 20px;
            margin-right: 8px;
            border-radius: 2px;
        }
        button {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            padding: 6px 12px;
            margin: 2px;
            cursor: pointer;
            border-radius: 2px;
        }
        button:hover {
            background: var(--vscode-button-hoverBackground);
        }
        .stats {
            position: absolute;
            bottom: 10px;
            left: 10px;
            background: var(--vscode-editor-background);
            padding: 10px;
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div class="legend">
        <h3 style="margin-top: 0;">Legend</h3>
        <div class="legend-item">
            <div class="legend-box" style="background: #4CAF50;"></div>
            <span>User-installed</span>
        </div>
        <div class="legend-item">
            <div class="legend-box" style="background: #9E9E9E;"></div>
            <span>Dependency</span>
        </div>
    </div>

    <div class="controls">
        <button onclick="fitView()">Fit All</button>
        <button onclick="togglePhysics()">Toggle Physics</button>
    </div>

    <div class="stats">
        <div><strong>Total Packages:</strong> ${nodes.length}</div>
        <div><strong>User-installed:</strong> ${userInstalled.length}</div>
        <div><strong>Dependencies:</strong> ${nodes.length - userInstalled.length}</div>
        <div><strong>Connections:</strong> ${edges.length}</div>
    </div>

    <div id="network"></div>

    <script>
        const graphData = ${JSON.stringify(graphData)};

        const container = document.getElementById('network');

        const options = {
            nodes: {
                shape: 'box',
                margin: 10,
                widthConstraint: {
                    maximum: 200
                },
                font: {
                    color: '#ffffff',
                    size: 14
                },
                borderWidth: 2,
                shadow: true
            },
            edges: {
                arrows: {
                    to: {
                        enabled: true,
                        scaleFactor: 0.5
                    }
                },
                smooth: {
                    type: 'cubicBezier',
                    forceDirection: 'vertical',
                    roundness: 0.4
                },
                color: {
                    color: '#666666',
                    opacity: 0.6
                },
                width: 2
            },
            layout: {
                hierarchical: {
                    enabled: true,
                    direction: 'UD',
                    sortMethod: 'directed',
                    nodeSpacing: 150,
                    levelSeparation: 200,
                    blockShifting: true,
                    edgeMinimization: true,
                    parentCentralization: true
                }
            },
            physics: {
                enabled: true,
                hierarchicalRepulsion: {
                    nodeDistance: 120,
                    centralGravity: 0.0,
                    springLength: 100,
                    springConstant: 0.01,
                    damping: 0.09
                }
            },
            interaction: {
                dragNodes: true,
                dragView: true,
                zoomView: true,
                navigationButtons: true,
                keyboard: true
            }
        };

        const network = new vis.Network(container, graphData, options);

        // Fit the network on load
        setTimeout(() => {
            network.fit({
                animation: {
                    duration: 1000,
                    easingFunction: 'easeInOutQuad'
                }
            });
        }, 100);

        function fitView() {
            network.fit({
                animation: {
                    duration: 500,
                    easingFunction: 'easeInOutQuad'
                }
            });
        }

        let physicsEnabled = true;
        function togglePhysics() {
            physicsEnabled = !physicsEnabled;
            network.setOptions({
                physics: {
                    enabled: physicsEnabled
                }
            });
        }

        // Handle node click
        network.on('click', function(params) {
            if (params.nodes.length > 0) {
                const nodeId = params.nodes[0];
                console.log('Clicked node:', nodeId);

                // Highlight connected nodes
                const connectedNodes = network.getConnectedNodes(nodeId);
                const connectedEdges = network.getConnectedEdges(nodeId);

                // You could add more interactions here
            }
        });

        // Double click to focus on node and its dependencies
        network.on('doubleClick', function(params) {
            if (params.nodes.length > 0) {
                const nodeId = params.nodes[0];
                network.focus(nodeId, {
                    scale: 1.5,
                    animation: {
                        duration: 500,
                        easingFunction: 'easeInOutQuad'
                    }
                });
            }
        });
    </script>
</body>
</html>`;
    }

    public dispose() {
        DependencyGraphPanel.currentPanel = undefined;
        this._panel.dispose();

        while (this._disposables.length) {
            const disposable = this._disposables.pop();
            if (disposable) {
                disposable.dispose();
            }
        }
    }
}
