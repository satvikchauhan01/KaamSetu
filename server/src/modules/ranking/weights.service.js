import { DEFAULT_RANKING_WEIGHTS, RANKING_FACTORS } from '../../config/constants.js';
import { inTransaction } from '../../utils/mongo.js';
import { recordAudit } from '../admin/audit.service.js';
import { RankingWeights } from './weights.model.js';

const pick = (profile) => Object.fromEntries(RANKING_FACTORS.map((k) => [k, profile[k]]));
const defaults = () => ({ normal: { ...DEFAULT_RANKING_WEIGHTS.normal }, urgent: { ...DEFAULT_RANKING_WEIGHTS.urgent } });

export async function getWeights() {
  const doc = await RankingWeights.findOne({ key: 'current' }).lean();
  return doc ? { normal: pick(doc.normal), urgent: pick(doc.urgent) } : defaults();
}

export async function weightsView() {
  const doc = await RankingWeights.findOne({ key: 'current' }).lean();
  return {
    weights: doc ? { normal: pick(doc.normal), urgent: pick(doc.urgent) } : defaults(),
    defaults: defaults(),
    factors: RANKING_FACTORS,
    updatedAt: doc?.updatedAt ?? null,
  };
}

// Changes one profile. The body was already checked to have six weights that add
// up to 1. The old and new values go into the audit log (paper VI-B: "the admin
// can change the weights without changing any code").
export async function updateWeights(admin, { profile, weights }) {
  const rounded = Object.fromEntries(RANKING_FACTORS.map((k) => [k, Math.round(weights[k] * 1000) / 1000]));
  await inTransaction(async (session) => {
    const current = await RankingWeights.findOne({ key: 'current' }).session(session);
    const before = current ? pick(current[profile]) : { ...DEFAULT_RANKING_WEIGHTS[profile] };
    const doc = current ?? new RankingWeights({ key: 'current', ...defaults() });
    doc[profile] = rounded;
    doc.updatedBy = admin.id;
    await doc.save({ session });
    await recordAudit({
      actor: admin,
      action: 'ranking.weights',
      targetType: 'RankingWeights',
      targetId: doc._id,
      meta: { profile, from: before, to: rounded },
    }, session);
  });
  return weightsView();
}
