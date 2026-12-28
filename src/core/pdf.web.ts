import { reportHtml, type ReportInput } from './reportHtml';

/** The preview has no share sheet. The page is kept for checking its layout. */
export async function sharePdf(input: ReportInput): Promise<void> {
  (globalThis as { reportHtml?: string }).reportHtml = reportHtml(input);
}
