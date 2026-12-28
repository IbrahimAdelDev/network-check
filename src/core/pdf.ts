import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { reportHtml, type ReportInput } from './reportHtml';

/** Makes the report as an A4 PDF and opens the share sheet. */
export async function sharePdf(input: ReportInput): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: reportHtml(input), width: 595, height: 842 });
  const d = new Date(input.now);
  const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const file = new File(Paths.cache, `network-report-${day}.pdf`);
  new File(uri).copySync(file, { overwrite: true });
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'تقرير جودة الإنترنت' });
}
