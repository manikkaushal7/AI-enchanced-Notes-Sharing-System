import fs from "fs";
import PDFParser from "pdf2json";

/**
 * Extracts raw readable text from a PDF file.
 * Handles empty pages, scanned documents, malformed URI components, and parser timeouts safely.
 */
export function extractPdfText(filePath) {
  return new Promise((resolve, reject) => {
    if (!filePath || !fs.existsSync(filePath)) {
      return reject(new Error("PDF file not found on disk."));
    }

    const pdfParser = new PDFParser();
    let isSettled = false;

    // Timeout guard for malformed PDFs that cause parser to hang
    const timeout = setTimeout(() => {
      if (!isSettled) {
        isSettled = true;
        reject(new Error("PDF parsing timed out. The file may be corrupt or too complex."));
      }
    }, 25000);

    pdfParser.on("pdfParser_dataError", (errData) => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timeout);
      const errMsg = errData?.parserError?.message || errData?.parserError || "Failed to parse PDF document.";
      reject(new Error(errMsg));
    });

    pdfParser.on("pdfParser_dataReady", (pdfData) => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timeout);

      try {
        let text = "";
        const pages = pdfData?.Pages || [];

        for (const page of pages) {
          const texts = page?.Texts || [];
          for (const textItem of texts) {
            const runs = textItem?.R || [];
            for (const run of runs) {
              if (run?.T) {
                try {
                  text += decodeURIComponent(run.T) + " ";
                } catch (_uriErr) {
                  // Fallback if raw text contains invalid percent-encoding
                  text += unescape(run.T) + " ";
                }
              }
            }
          }
          text += "\n";
        }

        const normalized = text.trim();
        resolve(normalized);
      } catch (err) {
        reject(new Error(`Error assembling PDF text: ${err.message}`));
      }
    });

    try {
      pdfParser.loadPDF(filePath);
    } catch (loadErr) {
      if (!isSettled) {
        isSettled = true;
        clearTimeout(timeout);
        reject(new Error(`Failed to load PDF file: ${loadErr.message}`));
      }
    }
  });
}