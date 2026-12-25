const { approvedOrigin, configureEdgeAccess } = require('./edgeAccess');
const puppeteer = require('puppeteer');

(async () => {
  const argv = require('yargs')
    .option('url', {
      alias: 'u',
      describe: 'URL to generate PDF from',
    })
    .option('html', {
      alias: 'h',
      describe: 'raw HTML to generate PDF from',
    })
    .option('outputPath', {
      alias: 'o',
      describe: 'path where generated PDF file should be created',
    })
    .conflicts('url', 'html')
    .demandOption('outputPath', 'Please provide outputPath argument')
    .epilogue(
      "Make sure to specify either HTML or URL as source; otherwise, you'll get a blank page.",
    )
    .help().argv;

  const browser = await puppeteer.launch({
    // pass the "unlimited storage" flag so we don't crash when printing very
    // large pages.
    // pass the "full memory crash report" flag because I'm still not 100% sure
    // that unlimited storage will fix the crash we've been seeing
    // occasionally, and I want more info if we do get another crash.
    args: ['--unlimited-storage', '--full-memory-crash-report'],
  });
  const page = await browser.newPage();
  const pageOptions = {
    waitUntil: ['domcontentloaded', 'networkidle2'],
  };

  try {
    if (argv.url) {
      const checkResources = await configureEdgeAccess(page, argv.url);
      const result = await page.goto(argv.url, pageOptions);
      checkResources();
      if (
        process.env.EDGE_PDF_SECRET_ARN &&
        approvedOrigin(argv.url) &&
        (!result || !result.ok() || !approvedOrigin(page.url()))
      ) {
        throw new Error('Protected PDF source did not load');
      }
    } else if (argv.html) {
      await page.setContent(argv.html, pageOptions);
    }

    await page.pdf({
      path: argv.outputPath,
      format: 'Letter',
      margin: {
        top: '0.5in',
        bottom: '0.5in',
        right: '0.5in',
        left: '0.5in',
      },
    });
  } finally {
    await browser.close();
  }
})();
