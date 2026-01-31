import * as https from 'https';

export interface PyPIPackageInfo {
    name: string;
    summary: string;
    version: string;
    author: string;
    homePage?: string;
    requires: string[];
}

export interface PyPISearchResult {
    name: string;
    summary: string;
    version: string;
}

export class PyPIClient {
    private readonly PYPI_API = 'https://pypi.org/pypi';

    // Top 100 most popular Python packages
    private readonly POPULAR_PACKAGES = [
        'requests', 'numpy', 'pandas', 'matplotlib', 'scipy', 'flask', 'django',
        'beautifulsoup4', 'selenium', 'pytest', 'pillow', 'scikit-learn', 'torch',
        'tensorflow', 'opencv-python', 'sqlalchemy', 'pyyaml', 'click', 'redis',
        'celery', 'boto3', 'asyncio', 'aiohttp', 'fastapi', 'uvicorn', 'pydantic',
        'black', 'flake8', 'mypy', 'pylint', 'isort', 'pytest-cov', 'coverage',
        'tox', 'sphinx', 'jupyterlab', 'notebook', 'ipython', 'poetry', 'pip',
        'setuptools', 'wheel', 'twine', 'virtualenv', 'pipenv', 'conda',
        'lxml', 'cryptography', 'paramiko', 'fabric', 'ansible', 'docker',
        'kubernetes', 'pika', 'kafka-python', 'pymongo', 'psycopg2', 'mysql-connector-python',
        'elasticsearch', 'redis-py', 'jinja2', 'werkzeug', 'gunicorn', 'uwsgi',
        'httpx', 'urllib3', 'certifi', 'chardet', 'idna', 'pytz', 'dateutil',
        'six', 'attrs', 'more-itertools', 'pluggy', 'py', 'packaging', 'pyparsing',
        'toml', 'colorama', 'tqdm', 'rich', 'typer', 'loguru', 'structlog',
        'marshmallow', 'schema', 'jsonschema', 'pint', 'arrow', 'pendulum',
        'faker', 'hypothesis', 'factory-boy', 'responses', 'vcrpy', 'freezegun'
    ];

    async searchPackages(query: string): Promise<PyPISearchResult[]> {
        const results: PyPISearchResult[] = [];
        const lower = query.toLowerCase();

        // Try exact match first
        console.log(`Trying exact match for: ${query}`);
        const exactMatch = await this.getPackageInfo(query);
        if (exactMatch) {
            console.log(`Found exact match: ${exactMatch.name}`);
            return [{
                name: exactMatch.name,
                summary: exactMatch.summary,
                version: exactMatch.version
            }];
        }

        // Fuzzy match against popular packages
        console.log(`No exact match, doing fuzzy search on popular packages`);
        const matches = this.fuzzyMatch(lower, this.POPULAR_PACKAGES);

        console.log(`Found ${matches.length} fuzzy matches`);

        // Get package info for each match
        for (const packageName of matches.slice(0, 10)) {
            const packageInfo = await this.getPackageInfo(packageName);
            if (packageInfo) {
                results.push({
                    name: packageInfo.name,
                    summary: packageInfo.summary,
                    version: packageInfo.version
                });
            }
        }

        return results;
    }

    private fuzzyMatch(query: string, packages: string[]): string[] {
        const matches: Array<{name: string, score: number}> = [];

        for (const pkg of packages) {
            const score = this.calculateSimilarity(query, pkg);
            if (score > 0.4) { // Threshold for similarity
                matches.push({ name: pkg, score });
            }
        }

        // Sort by score descending
        matches.sort((a, b) => b.score - a.score);
        return matches.map(m => m.name);
    }

    private calculateSimilarity(str1: string, str2: string): number {
        // Simple fuzzy matching using Levenshtein-like approach
        const s1 = str1.toLowerCase();
        const s2 = str2.toLowerCase();

        // Exact match
        if (s1 === s2) return 1.0;

        // Contains match
        if (s2.includes(s1) || s1.includes(s2)) return 0.9;

        // Calculate edit distance
        const distance = this.levenshteinDistance(s1, s2);
        const maxLen = Math.max(s1.length, s2.length);
        return 1 - (distance / maxLen);
    }

    private levenshteinDistance(str1: string, str2: string): number {
        const matrix: number[][] = [];

        for (let i = 0; i <= str2.length; i++) {
            matrix[i] = [i];
        }

        for (let j = 0; j <= str1.length; j++) {
            matrix[0][j] = j;
        }

        for (let i = 1; i <= str2.length; i++) {
            for (let j = 1; j <= str1.length; j++) {
                if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1,
                        matrix[i][j - 1] + 1,
                        matrix[i - 1][j] + 1
                    );
                }
            }
        }

        return matrix[str2.length][str1.length];
    }

    async getPackageInfo(packageName: string): Promise<PyPIPackageInfo | null> {
        try {
            const data = await this.fetchJSON(`${this.PYPI_API}/${packageName}/json`);

            if (!data || !data.info) {
                return null;
            }

            return {
                name: data.info.name,
                summary: data.info.summary || 'No description available',
                version: data.info.version,
                author: data.info.author || 'Unknown',
                homePage: data.info.home_page || data.info.project_url,
                requires: data.info.requires_dist || []
            };
        } catch (error) {
            return null;
        }
    }


    private fetchJSON(url: string): Promise<any> {
        return new Promise((resolve, reject) => {
            https.get(url, (res) => {
                let data = '';

                res.on('data', (chunk) => {
                    data += chunk;
                });

                res.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    } catch (error) {
                        reject(error);
                    }
                });
            }).on('error', (error) => {
                reject(error);
            });
        });
    }
}
