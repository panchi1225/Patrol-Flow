import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { doc, runTransaction, collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { FINDING_STATUSES, isCorrectionRequired } from '../lib/findings';
import { canUseSafetyFeatures, isAdmin } from '../lib/permissions';
import { deleteCompletedSite, hasSiteEnded, requireWritableSite } from '../lib/sites';
import { useAuth } from '../contexts/AuthContext';
import SiteForm from '../components/SiteForm';
import { MapPin, Calendar, User, Pencil, ArrowLeft, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';

interface Site {
  id: string;
  name: string;
  shortName: string;
  client: string;
  location: string;
  manager: string;
  startDate: string;
  endDate: string;
  notes: string;
  deleting?: boolean;
}

interface Patrol {
  id: string;
  date: string;
  inspector: string;
  status: string;
}

interface Finding {
  id: string;
  patrolId: string;
  type?: string;
  status: string;
}

const getStatusDisplay = (patrolId: string, findings: Finding[]) => {
  const patrolFindings = findings.filter(f => f.patrolId === patrolId);
  const correctionFindings = patrolFindings.filter(isCorrectionRequired);
  
  if (patrolFindings.length === 0) {
    return { label: '指摘事項なし', className: 'bg-gray-100 text-gray-700' };
  }

  if (correctionFindings.length === 0) {
    return { label: '是正対応対象なし', className: 'bg-gray-100 text-gray-700' };
  }

  const hasUnresolved = correctionFindings.some(f => f.status === FINDING_STATUSES.NOT_STARTED);
  const hasPending = correctionFindings.some(f => f.status === FINDING_STATUSES.WAITING_CONFIRMATION || f.status === FINDING_STATUSES.REWORK);
  const allCompleted = correctionFindings.every(f => f.status === FINDING_STATUSES.COMPLETED);

  if (hasUnresolved) {
    return { label: '是正対応未実施', className: 'bg-red-100 text-red-700' };
  } else if (hasPending) {
    return { label: '是正対応済', className: 'bg-yellow-100 text-yellow-700' };
  } else if (allCompleted) {
    return { label: '是正対応確認済', className: 'bg-green-100 text-green-700' };
  }

  return { label: '状態不明', className: 'bg-gray-100 text-gray-700' };
};

export default function SiteDetail() {
  const { siteId } = useParams<{ siteId: string }>();
  return siteId ? <SiteDetailContent key={siteId} siteId={siteId} /> : null;
}

const SiteDetailContent: React.FC<{ siteId: string }> = ({ siteId }) => {
  const navigate = useNavigate();
  const { profile, isAuthReady } = useAuth();
  const [site, setSite] = useState<Site | null>();
  const [patrols, setPatrols] = useState<Patrol[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loadingFindings, setLoadingFindings] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const canEdit = canUseSafetyFeatures(profile?.role);

  useEffect(() => {
    if (!isAuthReady || !profile) return;

    const unsubscribeSite = onSnapshot(doc(db, 'sites', siteId), (snapshot) => {
      setSite(snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } as Site : null);
    }, (error) => handleFirestoreError(error, OperationType.GET, `sites/${siteId}`));

    const qPatrols = query(collection(db, 'patrols'), where('siteId', '==', siteId));
    const unsubscribePatrols = onSnapshot(qPatrols, (snapshot) => {
      const patrolData: Patrol[] = [];
      snapshot.forEach((doc) => {
        patrolData.push({ id: doc.id, ...doc.data() } as Patrol);
      });
      // Sort by date descending
      patrolData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setPatrols(patrolData);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'patrols'));

    const qFindings = query(collection(db, 'findings'));
    const unsubscribeFindings = onSnapshot(qFindings, (snapshot) => {
      const findingData: Finding[] = [];
      snapshot.forEach((doc) => {
        findingData.push({ id: doc.id, ...doc.data() } as Finding);
      });
      setFindings(findingData);
      setLoadingFindings(false);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'findings'));

    return () => {
      unsubscribeSite();
      unsubscribePatrols();
      unsubscribeFindings();
    };
  }, [isAuthReady, profile, siteId]);

  if (site === undefined || loadingFindings) return <div className="p-8 text-center text-gray-500">読み込み中...</div>;
  if (!site) return <div className="p-8 text-center text-red-500">現場が見つかりません。</div>;

  const showEditor = editing && canEdit && !site.deleting;
  const canDelete = isAdmin(profile?.role) && (site.deleting || hasSiteEnded(site.endDate));
  const handleDelete = async () => {
    if (!canDelete || deleting) return;
    if (!window.confirm(
      `「${site.name}」を削除しますか？\n\nパトロール、指摘、是正対応、確認結果、写真もすべて削除します。この操作は取り消せません。`,
    )) return;

    setDeleting(true);
    setDeleteError('');
    try {
      await deleteCompletedSite(siteId);
      navigate('/sites', { replace: true });
    } catch (error) {
      console.error('Failed to delete site', error);
      setDeleteError('現場の削除を完了できませんでした。もう一度お試しください。');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <button onClick={() => window.history.back()} className="inline-flex items-center text-gray-500 hover:text-gray-900 mb-4">
          <ArrowLeft size={20} className="mr-2" />
          戻る
        </button>
        <div className="flex items-center space-x-4">
          <div className="bg-blue-100 p-4 rounded-xl">
            <MapPin className="text-blue-600" size={32} />
          </div>
          <div>
            <div className="flex items-center space-x-3 mb-1">
              <span className="bg-gray-100 text-gray-700 text-sm px-3 py-1 rounded-full font-medium">
                {site.shortName}
              </span>
            </div>
            <h1 className="text-3xl font-bold text-gray-900">{site.name}</h1>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-2">
              <h2 className="text-xl font-bold text-gray-900">現場情報</h2>
              {canEdit && !showEditor && !site.deleting && !deleting && (
                <button
                  type="button"
                  onClick={() => {
                    setSaved(false);
                    setEditing(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700"
                >
                  <Pencil size={16} aria-hidden="true" />
                  編集
                </button>
              )}
            </div>
            {site.deleting && !deleting && (
              <p role="status" className="mb-4 text-sm text-gray-600">この現場の削除が開始されています。</p>
            )}
            {saved && <p role="status" className="mb-4 text-sm text-green-700">現場情報を保存しました。</p>}
            {showEditor ? (
              <SiteForm
                site={site}
                onCancel={() => setEditing(false)}
                onSave={async (_values, changes) => {
                  if (!canEdit) return;
                  if (Object.keys(changes).length > 0) {
                    try {
                      await runTransaction(db, async (transaction) => {
                        const siteRef = await requireWritableSite(transaction, siteId);
                        transaction.update(siteRef, changes);
                      });
                      setSaved(true);
                    } catch (error) {
                      handleFirestoreError(error, OperationType.UPDATE, `sites/${siteId}`);
                    }
                  }
                  setEditing(false);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-y-4 gap-x-8">
                <div>
                  <p className="text-sm text-gray-500 mb-1">発注者</p>
                  <p className="font-medium text-gray-900">{site.client || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">現場責任者</p>
                  <p className="font-medium text-gray-900 flex items-center">
                    <User size={16} className="mr-2 text-gray-400" />
                    {site.manager || '-'}
                  </p>
                </div>
                <div className="lg:col-span-2">
                  <p className="text-sm text-gray-500 mb-1">工事場所</p>
                  <p className="font-medium text-gray-900">{site.location || '-'}</p>
                </div>
                <div className="lg:col-span-2">
                  <p className="text-sm text-gray-500 mb-1">工期</p>
                  <p className="font-medium text-gray-900 flex items-center">
                    <Calendar size={16} className="mr-2 text-gray-400" />
                    {site.startDate ? format(parseISO(site.startDate), 'yyyy/MM/dd') : '-'}
                    {' 〜 '}
                    {site.endDate ? format(parseISO(site.endDate), 'yyyy/MM/dd') : '-'}
                  </p>
                </div>
                {site.notes && (
                  <div className="lg:col-span-2 mt-2">
                    <p className="text-sm text-gray-500 mb-1">備考</p>
                    <p className="text-gray-700 whitespace-pre-wrap">{site.notes}</p>
                  </div>
                )}
              </div>
            )}
            {canDelete && !showEditor && (
              <div className="mt-6 border-t pt-4">
                {deleteError && <p role="alert" className="mb-3 text-sm text-red-700">{deleteError}</p>}
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {deleting ? '削除中…' : site.deleting ? '現場の削除を再開' : '現場を削除'}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <div className="flex items-center justify-between mb-4 border-b pb-2">
              <h2 className="text-xl font-bold text-gray-900">パトロール履歴</h2>
              <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded-full">
                {patrols.length}件
              </span>
            </div>
            
            <ul className="space-y-4">
              {patrols.slice(0, 5).map(patrol => (
                <li key={patrol.id}>
                  <Link to={`/patrols/${patrol.id}`} className="block border border-gray-200 rounded-xl p-5 hover:bg-gray-50 transition-colors group">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span className={`text-xs px-3 py-1 rounded-full font-medium ${getStatusDisplay(patrol.id, findings).className}`}>
                            {getStatusDisplay(patrol.id, findings).label}
                          </span>
                          <span className="font-medium text-gray-900 flex items-center">
                            <Calendar size={14} className="mr-1 text-gray-400" />
                            {format(parseISO(patrol.date), 'yyyy/MM/dd')}
                          </span>
                        </div>
                        <div className="text-sm text-gray-600 flex items-center">
                          <User size={14} className="mr-1 text-gray-400" />
                          実施者: {patrol.inspector}
                        </div>
                      </div>
                      <div className="hidden sm:flex text-blue-600 font-medium text-sm whitespace-nowrap">
                        詳細 &rarr;
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
              {patrols.length === 0 && (
                <li className="text-sm text-gray-500 text-center py-4">履歴がありません</li>
              )}
            </ul>
            {patrols.length > 5 && (
              <Link to="/patrols" className="block text-center text-sm text-blue-600 font-medium mt-4 hover:underline">
                すべて見る
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
