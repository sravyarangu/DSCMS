import { generateReport } from '../services/reportService.js';

export async function download(request, response) {
  const report = await generateReport(request.params.reportId, request.user);
  response.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${report.filename}"`,
  });
  return response.send(report.content);
}
