import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, MapPin, User, Calendar, Save } from 'lucide-react';

interface SiteFormValues {
  name: string;
  shortName: string;
  client: string;
  manager: string;
  location: string;
  startDate: string;
  endDate: string;
  notes: string;
}

interface SiteFormProps {
  site?: Partial<SiteFormValues>;
  onSave: (values: SiteFormValues, changes: Partial<SiteFormValues>) => Promise<void>;
  onCancel: () => void;
}

export default function SiteForm({ site, onSave, onCancel }: SiteFormProps) {
  const [initialValues] = useState<SiteFormValues>(() => ({
    name: site?.name ?? '',
    shortName: site?.shortName ?? '',
    client: site?.client ?? '',
    manager: site?.manager ?? '',
    location: site?.location ?? '',
    startDate: site?.startDate?.slice(0, 10) ?? '',
    endDate: site?.endDate?.slice(0, 10) ?? '',
    notes: site?.notes ?? '',
  }));
  const [formData, setFormData] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setErrorMessage('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    if (!formData.name.trim() || !formData.shortName.trim() || (!site && (!formData.startDate || !formData.endDate))) {
      setErrorMessage('必須項目を入力してください。');
      return;
    }

    const values = {
      ...formData,
      name: formData.name.trim(),
      shortName: formData.shortName.trim(),
    };
    const changes: Partial<SiteFormValues> = {};
    for (const field of Object.keys(values) as (keyof SiteFormValues)[]) {
      if (formData[field] !== initialValues[field]) {
        changes[field] = values[field];
      }
    }

    if (changes.startDate !== undefined || changes.endDate !== undefined) {
      if (values.startDate && values.endDate && values.startDate > values.endDate) {
        setErrorMessage('工期（終了）は工期（開始）以降の日付を指定してください。');
        return;
      }
      changes.startDate = values.startDate;
      changes.endDate = values.endDate;
    }

    setSaving(true);
    setErrorMessage('');
    try {
      await onSave(values, changes);
    } catch {
      setErrorMessage('保存できませんでした。もう一度お試しください。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <fieldset disabled={saving} className="min-w-0 space-y-8">
        {/* 基本情報 */}
        <section className="space-y-6">
          <h2 className="text-xl font-bold text-gray-900 flex items-center border-b pb-2">
            <Building2 className="mr-2 text-blue-600" size={24} />
            基本情報
          </h2>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="col-span-full">
              <label htmlFor="site-name" className="block text-sm font-medium text-gray-700 mb-2">
                現場名 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="site-name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                autoFocus={!!site}
                placeholder="例: (仮称)〇〇ビル新築工事"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                required
              />
            </div>

            <div>
              <label htmlFor="site-shortName" className="block text-sm font-medium text-gray-700 mb-2">
                略称 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="site-shortName"
                name="shortName"
                value={formData.shortName}
                onChange={handleChange}
                placeholder="例: 〇〇ビル"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                required
              />
            </div>

            <div>
              <label htmlFor="site-client" className="block text-sm font-medium text-gray-700 mb-2">
                発注者
              </label>
              <input
                type="text"
                id="site-client"
                name="client"
                value={formData.client}
                onChange={handleChange}
                placeholder="例: 株式会社〇〇"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>
          </div>
        </section>
        {/* 詳細情報 */}
        <section className="space-y-6">
          <h2 className="text-xl font-bold text-gray-900 flex items-center border-b pb-2">
            <MapPin className="mr-2 text-blue-600" size={24} />
            詳細情報
          </h2>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="col-span-full">
              <label htmlFor="site-location" className="block text-sm font-medium text-gray-700 mb-2">
                所在地
              </label>
              <input
                type="text"
                id="site-location"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="例: 東京都渋谷区〇〇 1-2-3"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>

            <div className="col-span-full">
              <label htmlFor="site-manager" className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                <User size={16} className="mr-1 text-gray-500" />
                現場代理人（所長）
              </label>
              <input
                type="text"
                id="site-manager"
                name="manager"
                value={formData.manager}
                onChange={handleChange}
                placeholder="例: 山田 太郎"
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>

            <div>
              <label htmlFor="site-startDate" className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                <Calendar size={16} className="mr-1 text-gray-500" />
                工期（開始） {!site && <span className="text-red-500 ml-1">*</span>}
              </label>
              <input
                type="date"
                id="site-startDate"
                name="startDate"
                value={formData.startDate}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                required={!site}
              />
            </div>

            <div>
              <label htmlFor="site-endDate" className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                <Calendar size={16} className="mr-1 text-gray-500" />
                工期（終了） {!site && <span className="text-red-500 ml-1">*</span>}
              </label>
              <input
                type="date"
                id="site-endDate"
                name="endDate"
                value={formData.endDate}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                required={!site}
              />
            </div>
            {site && (
              <div className="col-span-full">
                <label htmlFor="site-notes" className="block text-sm font-medium text-gray-700 mb-2">
                  備考
                </label>
                <textarea
                  id="site-notes"
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                />
              </div>
            )}
          </div>
        </section>

      </fieldset>

      {errorMessage && <p role="alert" className="text-sm text-red-600">{errorMessage}</p>}

      <div className="pt-6 flex flex-col sm:flex-row justify-end gap-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="w-full sm:w-auto px-6 py-3 rounded-xl font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
        >
          キャンセル
        </button>
        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto px-6 py-3 rounded-xl font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors flex items-center justify-center shadow-sm disabled:opacity-50"
        >
          {saving ? (
            '保存中...'
          ) : (
            <>
              <Save size={20} className="mr-2" />
              {site ? '保存する' : '登録する'}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
