const puppeteer = require("puppeteer");

(async () => {
  const argv = require("yargs")
    .option("url", {
      alias: "u",
      describe: "URL to generate PDF from"
    })
    .option("html", {
      alias: "h",
      describe: "raw HTML to generate PDF from"
    })
    .option("outputPath", {
      alias: "o",
      describe: "path where generated PDF file should be created"
    })
    .conflicts("url", "html")
    .demandOption("outputPath", "Please provide outputPath argument")
    .epilogue(
      "Make sure to specify either HTML or URL as source; otherwise, you'll get a blank page."
    )
    .help().argv;

  const browser = await puppeteer.launch({
    // pass the "unlimited storage" flag so we don't crash when printing very
    // large pages.
    // pass the "full memory crash report" flag because I'm still not 100% sure
    // that unlimited storage will fix the crash we've been seeing
    // occasionally, and I want more info if we do get another crash.
    args: ["--unlimited-storage", "--full-memory-crash-report"]
  });
  const page = await browser.newPage();
  const pageOptions = {
    waitUntil: ["domcontentloaded", "networkidle2"]
  };

  if (argv.url) {
    await presentEdgeAuthCredential(page, argv.url);
    const response = await page.goto(argv.url, pageOptions);
    // Never turn an error page (e.g. the edge auth 401) into a PDF.
    if (!response || !response.ok()) {
      throw new Error(
        `GET ${argv.url} returned ${response ? response.status() : "no response"}`
      );
    }
  } else if (argv.html) {
    await page.setContent(argv.html, pageOptions);
  }

  await page.pdf({
    path: argv.outputPath,
    format: "Letter",
    margin: {
      top: "0.5in",
      bottom: "0.5in",
      right: "0.5in",
      left: "0.5in"
    }
  });

  await browser.close();
})();

// Internal environments sit behind a Basic Auth gate at CloudFront; the gate
// also accepts the credential as a host-only cookie, which keeps it off other hosts.
async function presentEdgeAuthCredential(page, url) {
  const {EDGE_AUTH_USERNAME: username, EDGE_AUTH_PASSWORD: password} =
    process.env;
  if (!username || !password) {
    return;
  }
  await page.setCookie({
    name: "cdo_edge_auth",
    value: Buffer.from(`${username}:${password}`).toString("base64"),
    url: new URL(url).origin,
    secure: true,
    httpOnly: true,
  });
}
