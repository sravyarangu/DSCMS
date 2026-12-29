import mongoose from 'mongoose';

function transactionUnavailableError() {
  return Object.assign(
    new Error('This operation requires MongoDB transactions. Configure MongoDB as a replica set.'),
    { status: 503 },
  );
}

export async function runMongoTransaction(operation) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (error.code === 20 || (error.codeName === 'IllegalOperation' && /transaction/i.test(error.message))) {
      throw transactionUnavailableError();
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
