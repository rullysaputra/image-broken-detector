const puppeteer = require('puppeteer');

// ANSI color codes for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  reset: '\x1b[0m',
  bright: '\x1b[1m'
};

// Define URLs to check as constants
const URLS_TO_CHECK = [
  'https://www.tiket.com/id-id/stories/destination/panduan-lengkap-wisata-short-vacation-ke-timur-tengah-destinasi-middle-east-yang-praktis-dan-berkesan',
  'https://www.tiket.com/id-id/stories/newsroom/tiketcom-luncurkan-halo-tiket'
];

// Placeholder image base64 that indicates a broken image
const BROKEN_IMAGE_PLACEHOLDER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAA1JREFUGFdj+P///38ACfsD/QVDRcoAAAAASUVORK5CYII=';

/**
 * Check for broken images on a given page
 * @param {Object} page - Puppeteer page object
 * @returns {Array} - Array of broken image URLs
 */
async function checkBrokenImages(page) {
  return await page.evaluate((placeholderImage) => {
    const images = Array.from(document.querySelectorAll('img'));
    const brokenImages = [];
    console.log(`Total images found: ${images.length}`);
    
    images.forEach((img, index) => {
      const imgSrc = img.src || img.getAttribute('src');
      let isBroken = false;
      let reason = '';
      
      console.log(`\nImage ${index + 1}:`);
      console.log(`  src: ${imgSrc}`);
      console.log(`  complete: ${img.complete}`);
      console.log(`  naturalWidth: ${img.naturalWidth}`);
      console.log(`  naturalHeight: ${img.naturalHeight}`);
      
      // Check if image is using the placeholder
      if (imgSrc && imgSrc.includes(placeholderImage)) {
        isBroken = true;
        reason = 'Placeholder image detected';
        console.log(`  ✗ BROKEN: ${reason}`);
      }
      // Check if image failed to load (not complete, or has zero dimensions)
      else if (!img.complete) {
        isBroken = true;
        reason = 'Image not loaded';
        console.log(`  ✗ BROKEN: ${reason}`);
      }
      else if (img.naturalHeight === 0 || img.naturalWidth === 0) {
        isBroken = true;
        reason = 'Image has zero dimensions';
        console.log(`  ✗ BROKEN: ${reason}`);
      } else {
        console.log(`  ✓ OK`);
      }
      
      if (isBroken) {
        brokenImages.push({
          src: imgSrc,
          alt: img.alt || 'No alt text',
          reason: reason,
        });
      }
    });

    console.log(`\nTotal broken images: ${brokenImages.length}`);
    return brokenImages;
  }, BROKEN_IMAGE_PLACEHOLDER);
}

/**
 * Test a single URL for broken images
 * @param {Object} browser - Puppeteer browser object
 * @param {string} url - URL to test
 * @returns {Object} - Test result
 */
async function testURL(browser, url) {
  const page = await browser.newPage();
  
  // Set viewport to common desktop resolution
  await page.setViewport({
    width: 1920,
    height: 1080,
    deviceScaleFactor: 1,
  });
  
  // Set user agent to mimic a real browser
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
  
  // Set additional headers to appear more like a real browser
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  });
  
  // Hide automation signals
  await page.evaluateOnNewDocument(() => {
    // Override the navigator.webdriver property
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
    });
    
    // Add chrome object to make it look more legitimate
    window.chrome = {
      runtime: {},
    };
    
    // Override permissions
    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters) => (
      parameters.name === 'notifications' ?
        Promise.resolve({ state: Notification.permission }) :
        originalQuery(parameters)
    );
  });
  
  // Listen to console events from the browser page (filter important ones only)
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    
    // Filter out noise and only show relevant logs
    if (type === 'log' && (
      text.includes('Total images') || 
      text.includes('broken images') ||
      text.includes('Image ') ||
      text.includes('BROKEN') ||
      text.includes('src:')
    )) {
      console.log(`[Browser ${type}]:`, text);
    }
    // Show errors related to image loading
    else if (type === 'error' && text.includes('Failed to load resource')) {
      console.log(`[Browser ${type}]:`, text);
    }
  });
  
  try {
    console.log(`\nTesting: ${url}`);
    
    // Navigate to the URL
    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    // Scroll to trigger lazy loading
    console.log('Scrolling page to trigger lazy loading...');
    await page.evaluate(async () => {
      await new Promise((resolve) => {
        let totalHeight = 0;
        const distance = 100;
        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, distance);
          totalHeight += distance;

          if (totalHeight >= scrollHeight) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
      });
    });

    // Wait for images to load after scrolling
    console.log('Waiting for images to load...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Scroll back to top
    await page.evaluate(() => window.scrollTo(0, 0));
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Check for broken images
    const brokenImages = await checkBrokenImages(page);
    console.log(`Found ${brokenImages.length} broken image(s)`);

    await page.close();

    if (brokenImages.length === 0) {
      return {
        url,
        status: 'PASS',
        brokenImages: [],
      };
    } else {
      return {
        url,
        status: 'BROKEN IMAGE DETECTED',
        brokenImages,
      };
    }
  } catch (error) {
    await page.close();
    return {
      url,
      status: 'ERROR',
      error: error.message,
    };
  }
}

/**
 * Main function to run all tests
 */
async function runTests() {
  console.log('==============================================');
  console.log('Starting Broken Image Detection Tests');
  console.log('==============================================');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled', // Hide automation
      '--disable-dev-shm-usage',
      '--disable-web-security',
      '--window-size=1920,1080'
    ],
  });

  const results = [];

  // Test each URL
  for (const url of URLS_TO_CHECK) {
    const result = await testURL(browser, url);
    results.push(result);
  }

  await browser.close();

  // Display summary
  console.log('\n==============================================');
  console.log('TEST RESULTS SUMMARY');
  console.log('==============================================\n');

  results.forEach((result, index) => {
    console.log(`[${index + 1}] ${result.url}`);
    
    // Color-coded status
    if (result.status === 'PASS') {
      console.log(`Status: ${colors.green}${colors.bright}${result.status}${colors.reset}`);
    } else if (result.status === 'BROKEN IMAGE DETECTED') {
      console.log(`Status: ${colors.red}${colors.bright}${result.status}${colors.reset}`);
      console.log(`${colors.red}Broken Images (${result.brokenImages.length}):${colors.reset}`);
      result.brokenImages.forEach((img, imgIndex) => {
        console.log(`  ${imgIndex + 1}. ${img.src}`);
        console.log(`     Alt: "${img.alt}"`);
        console.log(`     Reason: ${img.reason}`);
      });
    } else if (result.status === 'ERROR') {
      console.log(`Status: ${colors.yellow}${colors.bright}${result.status}${colors.reset}`);
      console.log(`${colors.yellow}Error: ${result.error}${colors.reset}`);
    }
    console.log('');
  });

  // Final statistics
  const passCount = results.filter(r => r.status === 'PASS').length;
  const failCount = results.filter(r => r.status === 'BROKEN IMAGE DETECTED').length;
  const errorCount = results.filter(r => r.status === 'ERROR').length;

  console.log('==============================================');
  console.log(`Total URLs Tested: ${results.length}`);
  console.log(`${colors.green}✓ Passed: ${passCount}${colors.reset}`);
  console.log(`${colors.red}✗ Broken Images Detected: ${failCount}${colors.reset}`);
  console.log(`${colors.yellow}⚠ Errors: ${errorCount}${colors.reset}`);
  console.log('==============================================');
}

// Run the tests
runTests().catch(console.error);
