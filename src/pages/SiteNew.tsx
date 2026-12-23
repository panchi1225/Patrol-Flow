import { useNavigate } from 'react-router-dom';
import { collection, addDoc } from 'firebase/firestore';
import { ArrowLeft } from 'lucide-react';
import SiteForm from '../components/SiteForm';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export default function SiteNew() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  if (!profile) return null;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center space-x-4 mb-8">
        <button
          type="button"
          aria-label="現場一覧へ戻る"
          onClick={() => navigate('/sites')}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft size={24} className="text-gray-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">現場の新規登録</h1>
          <p className="text-gray-500 mt-1">新しい現場の基本情報を入力してください</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
        <SiteForm
          onCancel={() => navigate('/sites')}
          onSave={async ({ notes: _notes, ...values }) => {
            try {
              const docRef = await addDoc(collection(db, 'sites'), {
                ...values,
                createdAt: new Date().toISOString(),
                createdBy: profile.uid,
              });
              navigate(`/sites/${docRef.id}`);
            } catch (error) {
              handleFirestoreError(error, OperationType.CREATE, 'sites');
            }
          }}
        />
      </div>
    </div>
  );
}
