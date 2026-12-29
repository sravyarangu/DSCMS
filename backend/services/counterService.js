import Counter from '../models/Counter.js';

export async function reserveSequenceRange(name, count = 1, session) {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('Sequence range count must be a positive safe integer.');
  }
  const counter = await Counter.findOneAndUpdate(
    { name },
    { $inc: { sequence: count } },
    { new: true, upsert: true, session },
  );
  return counter.sequence - count + 1;
}
