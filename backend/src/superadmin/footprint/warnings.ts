import { Blocker, PurgeTx } from '../purge.types';
import { Footprint } from './footprint';

/** A running maintenance contract disappears for the other side too: said before it happens, never in the way. */
export async function sharedContractsWarning(tx: PurgeTx, f: Footprint): Promise<Blocker | null> {
  const ids = [...(f.rows.get('ServiceContract') ?? [])];
  if (!ids.length) return null;
  const active = await tx.serviceContract.findMany({
    where: { id: { in: ids }, status: 'ACTIVE' },
    select: { customerId: true, provider: { select: { userId: true } } },
  });
  const going = f.gone.get('User') ?? new Set<string>();
  const count = active.filter((c) => !going.has(c.customerId) || !going.has(c.provider.userId)).length;
  if (!count) return null;
  return {
    code: 'CONTRACTS_ACTIVE',
    severity: 'WARN',
    count,
    messageAr: `${count} عقد صيانة سارٍ مع حساب آخر سيُحذف من الطرفين.`,
    messageEn: `${count} active maintenance contract(s) with another account will be deleted for both sides.`,
  };
}
