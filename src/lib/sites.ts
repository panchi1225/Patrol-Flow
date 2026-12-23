import { isValid, parseISO } from 'date-fns';
import {
  collection, doc, deleteDoc, getDocsFromServer, limit, or, query, runTransaction, where, writeBatch,
  type DocumentData, type Query, type Transaction,
} from 'firebase/firestore';
import { auth, db, findUserProfileRefByAuthUser } from './firebase';
import { isAdmin } from './permissions';

const japanDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function hasSiteEnded(endDate?: string, now = new Date()) {
  const date = endDate?.slice(0, 10);
  return !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && isValid(parseISO(date)) && date < japanDate.format(now);
}

export class SiteUnavailableError extends Error {
  constructor() {
    super('現場または関連する記録が削除中、もしくはすでに削除されています。');
  }
}

export async function requireWritableSite(transaction: Transaction, siteId: string) {
  const snapshot = await transaction.get(doc(db, 'sites', siteId));
  if (!snapshot.exists() || snapshot.get('deleting') === true) throw new SiteUnavailableError();
  return snapshot.ref;
}

export async function addFindingResponse(
  collectionName: 'corrective_actions' | 'confirmations',
  findingId: string,
  data: DocumentData,
) {
  const responseRef = doc(collection(db, collectionName));
  await runTransaction(db, async (transaction) => {
    const finding = await transaction.get(doc(db, 'findings', findingId));
    if (!finding.exists()) throw new SiteUnavailableError();

    let siteId = finding.get('siteId');
    const patrolId = finding.get('patrolId');
    if (!siteId && patrolId) {
      const patrol = await transaction.get(doc(db, 'patrols', patrolId));
      siteId = patrol.get('siteId');
    }
    if (siteId) await requireWritableSite(transaction, siteId);
    transaction.set(responseRef, { ...data, findingId });
  });
}

async function deleteMatchingDocs(records: Query, deleteChildren?: (id: string) => Promise<void>) {
  const page = query(records, limit(25));
  while (true) {
    const snapshot = await getDocsFromServer(page);
    if (snapshot.empty) return;

    if (deleteChildren) {
      for (const record of snapshot.docs) await deleteChildren(record.id);
    }

    const batch = writeBatch(db);
    for (const record of snapshot.docs) batch.delete(record.ref);
    await batch.commit();
  }
}

async function deleteFindingResponses(findingId: string) {
  const linked = or(where('findingId', '==', findingId), where('finding_id', '==', findingId));
  await Promise.all([
    deleteMatchingDocs(query(collection(db, 'corrective_actions'), linked)),
    deleteMatchingDocs(query(collection(db, 'confirmations'), linked)),
  ]);
}

export async function deleteCompletedSite(siteId: string) {
  const currentUser = auth.currentUser;
  const profileRef = currentUser && await findUserProfileRefByAuthUser(currentUser);
  if (!profileRef) throw new Error('現場を削除する権限がありません。');

  const siteRef = doc(db, 'sites', siteId);
  const shouldDelete = await runTransaction(db, async (transaction) => {
    const profile = await transaction.get(profileRef);
    if (!isAdmin(profile.get('role'))) throw new Error('現場を削除する権限がありません。');

    const site = await transaction.get(siteRef);
    if (!site.exists()) return false;
    if (site.get('deleting') === true) return true;
    if (!hasSiteEnded(site.get('endDate'))) throw new Error('工期を終えた現場のみ削除できます。');

    // 新規登録との競合を防ぎ、中断後も同じ現場から削除を再開できるようにする。
    transaction.update(siteRef, { deleting: true });
    return true;
  });
  if (!shouldDelete) return;

  const findings = collection(db, 'findings');
  const patrols = collection(db, 'patrols');

  // 旧データには現場IDを持たず、パトロール経由でのみたどれる指摘もある。
  await deleteMatchingDocs(query(patrols, where('siteId', '==', siteId)), async (patrolId) => {
    await deleteMatchingDocs(query(findings, where('patrolId', '==', patrolId)), deleteFindingResponses);
  });
  await deleteMatchingDocs(query(findings, where('siteId', '==', siteId)), deleteFindingResponses);

  // 現場は最後に削除し、途中で失敗しても一覧から再開できるようにする。
  await deleteDoc(siteRef);
}
