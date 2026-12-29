import AuditLog from '../models/AuditLog.js';

export async function listAuditLogs(request, response) {
  const limit = Math.min(Number.parseInt(request.query.limit, 10) || 100, 500);
  const filter = {};
  if (request.query.module) filter.module = request.query.module;
  if (request.query.recordId) filter.recordId = request.query.recordId;
  const records = await AuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('userId', 'userId name')
    .lean();
  return response.json({ success: true, data: { auditLogs: records } });
}
