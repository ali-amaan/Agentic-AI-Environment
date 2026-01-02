/**
 * Generate PNG images from architecture diagram HTML files
 * 
 * This script uses Puppeteer to render the HTML files and capture
 * high-resolution screenshots for inclusion in thesis documentation.
 * 
 * Usage:
 *   npm install puppeteer  (if not already installed)
 *   node generate-images.js
 * 
 * Output:
 *   Creates PNG files in the same directory with format:
 *   01-system-overview.png
 *   02-backend-architecture.png
 *   etc.
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const diagrams = [
  '01-system-overview.html',
  '02-backend-architecture.html',
  '03-frontend-architecture.html',
  '04-agent-system.html',
  '05-data-flow.html',
  '06-stage-workflow.html',
  '07-technology-stack.html',
  '08-integration-deployment.html',
];

async function generateImages() {
  console.log('🚀 Starting image generation...\n');
  
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  
  // Set viewport to capture high-resolution images
  await page.setViewport({
    width: 1920,
    height: 1080,
    deviceScaleFactor: 2, // Retina display quality
  });

  for (const diagram of diagrams) {
    const htmlPath = path.join(__dirname, diagram);
    const pngPath = htmlPath.replace('.html', '.png');
    
    console.log(`📊 Processing: ${diagram}`);
    
    try {
      // Load the HTML file
      await page.goto(`file://${htmlPath}`, {
        waitUntil: 'networkidle0',
      });
      
      // Wait for Mermaid to render (give it extra time)
      await page.waitForTimeout(3000);
      
      // Take screenshot
      await page.screenshot({
        path: pngPath,
        fullPage: true,
        type: 'png',
      });
      
      console.log(`   ✅ Generated: ${path.basename(pngPath)}\n`);
    } catch (error) {
      console.error(`   ❌ Error processing ${diagram}:`, error.message, '\n');
    }
  }

  await browser.close();
  console.log('✨ Image generation complete!\n');
  console.log('📁 PNG files saved in:', __dirname);
}

// Run the script
if (require.main === module) {
  generateImages().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = { generateImages };

