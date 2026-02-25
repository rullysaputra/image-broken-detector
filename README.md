# Broken Image Checker

A Puppeteer-based script to detect broken images on web pages.

## Features

- Checks multiple URLs for broken images
- Detects images that failed to load or have zero dimensions
- Provides detailed reports for each URL
- Summary statistics at the end

## Installation

```bash
npm install
```

## Configuration

Edit the `URLS_TO_CHECK` constant in `check-broken-images.js` to add your URLs:

```javascript
const URLS_TO_CHECK = [
  'https://example.com',
  'https://yoursite.com',
  // Add more URLs here
];
```

## Usage

Run the script:

```bash
npm test
```

Or directly with Node:

```bash
node check-broken-images.js
```

## Output

The script will output:
- Real-time testing progress for each URL
- "PASS" status if no broken images are found
- "BROKEN IMAGE DETECTED" status with details of broken images
- Final summary with statistics

## How It Works

The script:
1. Launches a headless Chrome browser using Puppeteer
2. Navigates to each URL in the list
3. Waits for the page to load completely
4. Evaluates all `<img>` elements on the page
5. Checks if images have loaded properly using:
   - `img.complete` property
   - `naturalHeight` and `naturalWidth` properties
6. Reports any broken images with their source URL and alt text
