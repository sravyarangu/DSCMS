import User from '../models/User.js';

function referenceId(reference) {
  return reference?._id?.toString() || reference?.toString();
}

export function assertRecordOwnerOrAdministrator(record, userId, role, resourceName) {
  if (role === 'Administrative' || referenceId(record.createdBy) === userId.toString()) return;
  throw Object.assign(new Error(`You may only modify ${resourceName} records you created.`), { status: 403 });
}

export async function getSectionRecordFilter(actor) {
  if (['Administrative', 'Read-only/Auditor'].includes(actor.role)) return {};
  const users = await User.find({ isActive: true, section: actor.section }).select('_id').lean();
  return { createdBy: { $in: users.map((user) => user._id) } };
}

export async function assertRecordInSection(record, actor, resourceName) {
  if (['Administrative', 'Read-only/Auditor'].includes(actor.role)) return;
  const ownerId = referenceId(record.createdBy);
  const owner = ownerId ? await User.findById(ownerId).select('section').lean() : null;
  if (!owner || owner.section !== actor.section) {
    throw Object.assign(new Error(`${resourceName} record not found.`), { status: 404 });
  }
}
