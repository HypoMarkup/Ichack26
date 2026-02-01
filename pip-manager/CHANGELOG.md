# Changelog

All notable changes to PipPal will be documented in this file.

## [0.1.0] - 2026-01-31

### Added
- Initial release of PipPal
- Virtual environment creation and detection
- Package installation with version control
- Smart package uninstallation with orphan detection
- PyPI package search integration
- Auto-install missing imports from Python files and Jupyter notebooks
- Dependency visualization with interactive graph
- Requirements.txt generation (simple, user-only, with comments)
- User-installed vs auto-installed package tracking
- Recursive orphan dependency cleanup
- Environment switching and management
- Virtual environment deletion with safety checks

### Features
- Visual package tree in sidebar
- Python environment browser
- Dependency analysis and visualization
- Import scanner for .py and .ipynb files
- Automatic venv detection
- Requirements.txt parsing and installation
- Color-coded package indicators (user vs dependency)

### Known Limitations
- PyPI search uses fuzzy matching against popular packages (top 100)
- Dependency analysis limited to 2-level depth for performance
- Works with pip-managed environments only (not conda)
