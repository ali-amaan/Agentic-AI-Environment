#!/usr/bin/env python3
"""
Generate PNG images from architecture diagram HTML files

This script uses Playwright to render the HTML files and capture
high-resolution screenshots for inclusion in thesis documentation.

Installation:
    pip install playwright
    playwright install chromium

Usage:
    python generate-images.py

Output:
    Creates PNG files in the same directory with format:
    01-system-overview.png
    02-backend-architecture.png
    etc.
"""

import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

DIAGRAMS = [
    "01-system-overview.html",
    "02-backend-architecture.html",
    "03-frontend-architecture.html",
    "04-agent-system.html",
    "05-data-flow.html",
    "06-stage-workflow.html",
    "07-technology-stack.html",
    "08-integration-deployment.html",
]


async def generate_images():
    """Generate PNG images from all HTML diagram files."""
    print("🚀 Starting image generation...\n")
    
    current_dir = Path(__file__).parent
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        
        # Create context with high DPI for retina quality
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            device_scale_factor=2,
        )
        
        page = await context.new_page()
        
        for diagram in DIAGRAMS:
            html_path = current_dir / diagram
            png_path = html_path.with_suffix(".png")
            
            print(f"📊 Processing: {diagram}")
            
            try:
                # Load the HTML file
                await page.goto(f"file://{html_path}", wait_until="networkidle")
                
                # Wait for Mermaid to fully render
                await page.wait_for_timeout(3000)
                
                # Take full-page screenshot
                await page.screenshot(
                    path=png_path,
                    full_page=True,
                    type="png",
                )
                
                print(f"   ✅ Generated: {png_path.name}\n")
                
            except Exception as e:
                print(f"   ❌ Error processing {diagram}: {e}\n")
        
        await browser.close()
    
    print("✨ Image generation complete!\n")
    print(f"📁 PNG files saved in: {current_dir}")


if __name__ == "__main__":
    asyncio.run(generate_images())

