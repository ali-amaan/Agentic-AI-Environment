# Generating Screenshots from Architecture Diagrams

This directory contains HTML files with Mermaid diagrams that can be converted to high-resolution PNG images for thesis documentation.

## Quick Method: Manual Screenshots

The simplest approach is to:

1. Open any HTML file in your browser:
   ```bash
   open 01-system-overview.html
   # or
   firefox 01-system-overview.html
   ```

2. Take a full-page screenshot:
   - **Chrome/Edge**: Press `Ctrl+Shift+P` (Cmd+Shift+P on Mac), type "screenshot", select "Capture full size screenshot"
   - **Firefox**: Press `Shift+F2`, type `screenshot --fullpage`, press Enter
   - **Safari**: Develop → Show Web Inspector → Screenshot icon
   - **macOS**: Use `Cmd+Shift+5` for screenshot tools

## Automated Method: Using Scripts

We provide two automated scripts to generate all diagrams as PNG files:

### Option 1: Python Script (Recommended)

```bash
# Install Playwright
pip install playwright
playwright install chromium

# Run the script
python generate-images.py
```

### Option 2: Node.js Script

```bash
# Install Puppeteer (if not in project)
npm install puppeteer

# Run the script
node generate-images.js
```

Both scripts will:
- Process all 8 HTML diagram files
- Generate high-resolution PNG images (1920x1080 @ 2x)
- Save them in the same directory with matching names
- Provide progress feedback during generation

## Output Files

After running either script, you'll have:

```
01-system-overview.png
02-backend-architecture.png
03-frontend-architecture.png
04-agent-system.png
05-data-flow.png
06-stage-workflow.png
07-technology-stack.png
08-integration-deployment.png
```

## Advanced: Custom Screenshot Settings

If you need different dimensions or formats, modify the scripts:

**Python (Playwright):**
```python
await page.screenshot(
    path=png_path,
    full_page=True,
    type="png",
    clip={"x": 0, "y": 0, "width": 2560, "height": 1440}  # Custom size
)
```

**Node.js (Puppeteer):**
```javascript
await page.screenshot({
    path: pngPath,
    fullPage: true,
    type: 'png',
    clip: { x: 0, y: 0, width: 2560, height: 1440 }  // Custom size
});
```

## Troubleshooting

### Diagrams not rendering
- Ensure you have internet connection (Mermaid CDN needs to load)
- Wait 3-5 seconds after page load for Mermaid to render
- Check browser console for JavaScript errors

### Low quality images
- Increase `deviceScaleFactor` to 3 or 4 in the scripts
- Use larger viewport dimensions (2560x1440 or 3840x2160)

### Script fails
- Python: Make sure Chromium is installed: `playwright install chromium`
- Node.js: Try installing Puppeteer globally: `npm install -g puppeteer`
- Use absolute file paths if relative paths cause issues

## For LaTeX Thesis

To include in LaTeX:

```latex
\begin{figure}[htbp]
\centering
\includegraphics[width=\textwidth]{architecture-diagrams/01-system-overview.png}
\caption{System Architecture Overview}
\label{fig:system-overview}
\end{figure}
```

## For Word/Google Docs

Simply drag and drop the PNG files into your document. They're already high-resolution and will scale appropriately.

## Recommended Resolution for Print

For thesis printing (A4/Letter size):
- 300 DPI minimum
- Image width: 2400-3600 pixels for full-page diagrams
- File format: PNG with transparency support

The default scripts generate 3840x2160 effective pixels (1920x1080 @ 2x), which is suitable for most thesis requirements.

