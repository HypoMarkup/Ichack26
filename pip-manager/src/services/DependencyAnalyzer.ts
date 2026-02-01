import { PythonExecutor } from './PythonExecutor';

interface DependencyGraph {
    [packageName: string]: string[]; // package -> list of dependencies
}

interface ReverseDependencyGraph {
    [packageName: string]: string[]; // package -> list of packages that depend on it
}

export interface PackageInfo {
    name: string;
    version: string;
    requires: string[];
    requiredBy: string[];
}

export class DependencyAnalyzer {
    constructor(private executor: PythonExecutor) {}

    async buildDependencyGraph(): Promise<DependencyGraph> {
        const packages = await this.executor.listPackages();
        const graph: DependencyGraph = {};

        for (const pkg of packages) {
            try {
                const info = await this.executor.showPackageInfo(pkg.name);

                // Parse the "Requires" field from pip show output
                const requires = info.requires
                    ? info.requires.split(',').map((s: string) => {
                        // Extract package name (remove version specifiers)
                        return s.trim().split(/[<>=!]/)[0].trim();
                    }).filter((s: string) => s.length > 0)
                    : [];

                graph[pkg.name] = requires;
            } catch (error) {
                // If we can't get info for a package, assume no dependencies
                graph[pkg.name] = [];
            }
        }

        return graph;
    }

    async buildReverseDependencyGraph(): Promise<ReverseDependencyGraph> {
        const depGraph = await this.buildDependencyGraph();
        const reverseGraph: ReverseDependencyGraph = {};

        // Initialize all packages with empty arrays
        for (const pkg in depGraph) {
            reverseGraph[pkg] = [];
        }

        // Build reverse mapping
        for (const pkg in depGraph) {
            for (const dep of depGraph[pkg]) {
                if (!reverseGraph[dep]) {
                    reverseGraph[dep] = [];
                }
                reverseGraph[dep].push(pkg);
            }
        }

        return reverseGraph;
    }

    async findOrphanedPackages(excludePackages: string[] = []): Promise<string[]> {
        const reverseGraph = await this.buildReverseDependencyGraph();
        const orphans: string[] = [];

        // Common packages that should never be considered orphans (pip metadata packages)
        const systemPackages = ['pip', 'setuptools', 'wheel'];

        for (const pkg in reverseGraph) {
            // Skip if it's in the exclude list, is a system package, or has dependents
            if (excludePackages.includes(pkg) || systemPackages.includes(pkg)) {
                continue;
            }

            // If no packages depend on it, it's potentially an orphan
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

    async getPackageInfo(packageName: string): Promise<PackageInfo> {
        const dependencies = await this.getPackageDependencies(packageName);
        const dependents = await this.getPackageDependents(packageName);
        const info = await this.executor.showPackageInfo(packageName);

        return {
            name: packageName,
            version: info.version || 'unknown',
            requires: dependencies,
            requiredBy: dependents
        };
    }

    async getFullDependencyTree(packageName: string, depth: number = 2): Promise<any> {
        const visited = new Set<string>();

        const buildTree = async (pkg: string, currentDepth: number): Promise<any> => {
            if (currentDepth > depth || visited.has(pkg)) {
                return { name: pkg, children: [] };
            }

            visited.add(pkg);
            const deps = await this.getPackageDependencies(pkg);

            const children = currentDepth < depth
                ? await Promise.all(deps.map((dep: string) => buildTree(dep, currentDepth + 1)))
                : [];

            return {
                name: pkg,
                children: children
            };
        };

        return buildTree(packageName, 0);
    }
}
