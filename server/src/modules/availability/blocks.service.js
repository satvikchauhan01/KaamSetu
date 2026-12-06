import { MAX_BOOKING_DAYS_AHEAD } from '../../config/constants.js';
import { AppError, notFound } from '../../utils/errors.js';
import { inTransaction } from '../../utils/mongo.js';
import { daysBetween, isRealDate, platformDate } from '../../utils/time.js';
import { Block } from './block.model.js';
import { LOCK_STATE } from '../bookings/slotLock.model.js';
import { lockUnits, releaseUnits } from '../bookings/slots.service.js';
import { getOwnProvider } from '../providers/providers.service.js';

export async function listBlocks(userId, { from }, now) {
  const provider = await getOwnProvider(userId);
  const blocks = await Block.find({ providerId: provider._id, date: { $gte: from ?? platformDate(now) } })
    .sort({ date: 1, startUnit: 1 });
  return blocks.map((b) => b.toJSON());
}

export async function createBlock(userId, { date, startUnit, endUnit, reason }, now) {
  if (!isRealDate(date)) throw new AppError(400, 'BAD_DATE', 'That date does not exist');
  const ahead = daysBetween(platformDate(now), date);
  if (ahead < 0 || ahead > MAX_BOOKING_DAYS_AHEAD) {
    throw new AppError(400, 'BAD_DATE', `Block time between today and ${MAX_BOOKING_DAYS_AHEAD} days ahead`);
  }
  const provider = await getOwnProvider(userId);
  try {
    return await inTransaction(async (session) => {
      const [block] = await Block.create([{ providerId: provider._id, date, startUnit, endUnit, reason }], { session });
      await lockUnits({
        providerId: provider._id, date, startUnit, units: endUnit - startUnit,
        state: LOCK_STATE.BLOCKED, blockId: block._id,
      }, session);
      return block.toJSON();
    });
  } catch (err) {
    if (err.code === 'SLOT_TAKEN') {
      err.message = 'You already have a booking or block in this time. Cancel it first.';
    }
    throw err;
  }
}

export async function deleteBlock(userId, blockId) {
  const provider = await getOwnProvider(userId);
  await inTransaction(async (session) => {
    const block = await Block.findOne({ _id: blockId, providerId: provider._id }).session(session);
    if (!block) throw notFound('Block');
    await releaseUnits({ blockId: block._id }, session);
    await Block.deleteOne({ _id: block._id }, { session });
  });
}
