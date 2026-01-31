# PipPal Extension Icon & Preview Guide

## 📦 Adding an Icon to the Extension

### Step 1: Create/Prepare Your Icon

The extension icon should be a **128x128px PNG image**. Here's what to do:

**Option A: Use an existing icon**
- Download a Python/package-themed icon from [Feather Icons](https://feathericons.com/), [Heroicons](https://heroicons.com/), or [Font Awesome](https://fontawesome.com/)
- Convert to PNG if needed
- Size to 128x128px

**Option B: Design your own**
- Create a square image with a package/python theme
- Make sure it works at small sizes (looks good at 16x16, 128x128)
- Save as PNG with transparency

### Step 2: Add Icon to Package

1. Create a `resources/` folder in `/Users/mark/Programs/Ichack26/pip-manager/`:
   ```bash
   mkdir -p resources
   ```

2. Place your icon file in the resources folder:
   - Filename: `icon.png` (128x128px)
   - Location: `/Users/mark/Programs/Ichack26/pip-manager/resources/icon.png`

3. Update `package.json` to reference the icon:
   ```json
   {
     "icon": "resources/icon.png",
     // ... rest of config
   }
   ```

### Step 3: (Optional) Add Activity Bar Icon

The icon already appears in commands and views. The activity bar uses the icon specified in `viewsContainers`:
```json
"viewsContainers": {
  "activitybar": [
    {
      "id": "pippal",
      "title": "PipPal",
      "icon": "$(package)"  // Built-in VSCode icon
    }
  ]
}
```

The `$(package)` uses VS Code's built-in icon set. You can use other built-in icons like:
- `$(repo)` - Repository
- `$(terminal)` - Terminal
- `$(tools)` - Tools
- `$(extensions)` - Extensions
- Or custom by pointing to a path like `resources/sidebar-icon.png`

---

## 🔍 How to Preview the Extension Page

### Option 1: Local Extension Testing (Recommended for Development)

1. **Build the extension:**
   ```bash
   cd /Users/mark/Programs/Ichack26/pip-manager
   npm run compile
   ```

2. **Open in VS Code (F5 debug):**
   - Open the `pip-manager` folder in VS Code
   - Press `F5` to open "Extension Development Host"
   - A new VS Code window opens with PipPal loaded
   - Test all features in this debug window

3. **View in Extension Details:**
   - In the debug window, go to Extensions (`Cmd+Shift+X`)
   - Search for "PipPal"
   - Click it to see your extension details page
   - Shows your README.md content, icon, description, etc.

### Option 2: Preview Without Publishing

Use the [Extension Preview Tool](https://marketplace.visualstudio.com/manage):

1. **Create a .vsix package:**
   ```bash
   npm install -g vsce
   cd /Users/mark/Programs/Ichack26/pip-manager
   vsce package
   ```
   This creates `pippal-0.1.0.vsix`

2. **Test the .vsix locally:**
   ```bash
   code --install-extension pippal-0.1.0.vsix
   ```

3. **View extension details:**
   - Open Extensions in VS Code
   - Find "PipPal"
   - Click it to see marketplace-style preview

### Option 3: Preview in Real Marketplace (Pre-Publishing)

Before publishing to the official marketplace, VS Code provides a **pre-release channel**:

1. **Update package.json version:**
   ```json
   {
     "version": "0.1.0",
     "preview": false  // Set to true for pre-release
   }
   ```

2. **Create publisher account:**
   - Go to https://marketplace.visualstudio.com/
   - Sign in with Microsoft account
   - Create a new publisher (e.g., "HypoMarkup")

3. **Publish for testing:**
   ```bash
   vsce publish
   ```

4. **View on marketplace:**
   - Go to https://marketplace.visualstudio.com/items?itemName=ichack2026.pippal
   - Your extension page appears!

---

## 📋 Marketplace Page Elements (From README.md)

The marketplace displays these from your files:

| Element | Source | What It Shows |
|---------|--------|--------------|
| **Icon** | `package.json` `icon` field | 128x128px image shown in marketplace |
| **Display Name** | `package.json` `displayName` | "PipPal" as the title |
| **Description** | `package.json` `description` | Short 1-line description |
| **Long Description** | `README.md` | Full marketplace page content |
| **Version** | `package.json` `version` | "0.1.0" currently |
| **Changelog** | `CHANGELOG.md` | Version history and features |
| **Repository** | `package.json` `repository` field | Link to GitHub |
| **License** | `LICENSE` file | MIT or other license |
| **Categories** | `package.json` `categories` | "Other", "Utilities", etc. |

---

## 🎨 Marketplace Page Template

Here's how VS Code renders it:

```
┌─────────────────────────────────────────────┐
│ [ICON]  PipPal                          ⭐⭐⭐│
│         Intelligent Python Package Mgmt     │
└─────────────────────────────────────────────┘

Install | More Info

📊 Statistics:
- Downloads: [auto-tracked]
- Rating: [auto-calculated]
- Updated: Jan 31, 2026

👤 Published by: ichack2026

📝 Description (from README.md):
# PipPal - Intelligent Python Package Management for VS Code
[Full README content displays here]
```

---

## ✅ Current package.json Marketplace Fields

Your `package.json` already has:

```json
{
  "name": "pippal",
  "displayName": "PipPal",
  "description": "Intelligent pip package management for VS Code",
  "version": "0.1.0",
  "publisher": "ichack2026",
  "engines": { "vscode": "^1.70.0" },
  "categories": ["Other"],
  "repository": {
    "type": "git",
    "url": "https://github.com/HypoMarkup/Ichack26"
  }
}
```

**To add an icon field:**
```json
{
  "icon": "resources/icon.png",
  // ... rest of config
}
```

---

## 🚀 Publishing Checklist

Before publishing to marketplace:

- [ ] Icon created and placed at `resources/icon.png` (128x128px)
- [ ] `README.md` completed with features and usage
- [ ] `CHANGELOG.md` documents version history
- [ ] `package.json` has `icon` field pointing to image
- [ ] `publisher` field set to your publisher ID
- [ ] `repository` field points to GitHub
- [ ] Version bumped appropriately (0.1.0 for first release)
- [ ] Extension builds without errors: `npm run compile`
- [ ] `.vsix` package created: `vsce package`
- [ ] Tested locally with `code --install-extension pippal-0.1.0.vsix`

---

## 🔗 Useful Links

- [VS Code Extension Publishing Guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
- [Marketplace Publisher Dashboard](https://marketplace.visualstudio.com/manage)
- [vsce CLI Tool](https://github.com/microsoft/vscode-vsce)
- [VS Code Extension Manifest Reference](https://code.visualstudio.com/api/references/extension-manifest)
