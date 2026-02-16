import JSZip from "jszip";
import { generateReceiptDoc, type ReceiptItem } from "./generate-receipt-pdf";

interface IndividualReceiptItem extends ReceiptItem {
  /** Used in the filename, e.g. "invoice-alex-johnson-2025-01-15.pdf" */
  slug?: string;
}

interface GenerateReceiptsOptions {
  title: string;
  items: IndividualReceiptItem[];
  zipFilename?: string;
}

function slugify(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generate individual receipt PDFs, each downloaded as a separate file (no zip).
 */
export async function generateIndividualReceiptsNoZip({ title, items }: GenerateReceiptsOptions) {
  const date = new Date().toISOString().split("T")[0];
  for (const item of items) {
    const doc = await generateReceiptDoc({ title, items: [item] });
    const slug = item.slug || slugify(item.name);
    doc.save(`${slugify(title)}-${slug}-${date}.pdf`);
  }
}

/**
 * Generate individual receipt PDFs.
 * - Single item: downloads the PDF directly (no zip)
 * - Multiple items: bundles individual PDFs into a zip
 */
export async function generateIndividualReceipts({ title, items, zipFilename }: GenerateReceiptsOptions) {
  const date = new Date().toISOString().split("T")[0];

  if (items.length === 1) {
    const item = items[0];
    const doc = await generateReceiptDoc({ title, items: [item] });
    const slug = item.slug || slugify(item.name);
    doc.save(`${slugify(title)}-${slug}-${date}.pdf`);
    return;
  }

  const zip = new JSZip();

  for (const item of items) {
    const doc = await generateReceiptDoc({ title, items: [item] });
    const blob = doc.output("blob");
    const slug = item.slug || slugify(item.name);
    zip.file(`${slug}-${date}.pdf`, blob);
  }

  const zipBlob = await zip.generateAsync({ type: "blob" });
  downloadBlob(zipBlob, zipFilename || `${slugify(title)}-${date}.zip`);
}
