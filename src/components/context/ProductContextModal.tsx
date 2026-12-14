import { useEffect, useMemo, useState, type FC } from 'react';
import {
  BookOpen,
  FilePlus2,
  FileText,
  Landmark,
  RefreshCw,
  Search,
  ShieldAlert,
  X
} from 'lucide-react';
import type { ProductContextDocument, ProductContextPayload } from '../../types/productContext';
import { Modal } from '../Modal';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useTranslation } from '../../utils/i18n';

export interface ProductContextModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: ProductContextPayload | null;
  isLoading: boolean;
  isScaffolding: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onScaffoldDomain: () => Promise<void>;
}

type ContextTab = 'domain' | 'invariants' | 'adrs';

export const ProductContextModal: FC<ProductContextModalProps> = ({
  isOpen,
  onClose,
  context,
  isLoading,
  isScaffolding,
  error,
  onRefresh,
  onScaffoldDomain
}) => {
  const { t } = useTranslation();
  const panelRef = useFocusTrap<HTMLDivElement>(isOpen, onClose);
  const [activeTab, setActiveTab] = useState<ContextTab>('domain');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDocId, setSelectedDocId] = useState<string>('');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredInvariants = useMemo(() => {
    const list = context?.invariants || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (doc) =>
        doc.title.toLowerCase().includes(normalizedQuery) ||
        doc.relativePath.toLowerCase().includes(normalizedQuery) ||
        doc.summary.toLowerCase().includes(normalizedQuery) ||
        (doc.content || '').toLowerCase().includes(normalizedQuery)
    );
  }, [context?.invariants, normalizedQuery]);

  const filteredAdrs = useMemo(() => {
    const list = context?.adrs || [];
    if (!normalizedQuery) return list;
    return list.filter(
      (doc) =>
        doc.title.toLowerCase().includes(normalizedQuery) ||
        doc.relativePath.toLowerCase().includes(normalizedQuery) ||
        doc.summary.toLowerCase().includes(normalizedQuery) ||
        (doc.content || '').toLowerCase().includes(normalizedQuery)
    );
  }, [context?.adrs, normalizedQuery]);

  const activeList: ProductContextDocument[] = useMemo(() => {
    if (activeTab === 'domain') return context?.domain ? [context.domain] : [];
    if (activeTab === 'invariants') return filteredInvariants;
    return filteredAdrs;
  }, [activeTab, context?.domain, filteredInvariants, filteredAdrs]);

  useEffect(() => {
    if (!isOpen) return;
    if (activeList.length === 0) {
      setSelectedDocId('');
      return;
    }
    if (!activeList.some((doc) => doc.id === selectedDocId)) {
      setSelectedDocId(activeList[0].id);
    }
  }, [isOpen, activeList, selectedDocId]);

  const selectedDoc = useMemo(
    () => activeList.find((doc) => doc.id === selectedDocId) || activeList[0] || null,
    [activeList, selectedDocId]
  );

  if (!isOpen) return null;

  const domainCount = context?.domain ? 1 : 0;
  const invariantsCount = context?.invariants.length || 0;
  const adrsCount = context?.adrs.length || 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      panelRef={panelRef}
      maxWidth="max-w-4xl"
      ariaLabel={t('context.title')}
      className="h-[86vh] sm:h-[82vh] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t('context.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {t('context.subtitle')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={isLoading}
            aria-label={t('context.refresh')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('domain')}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'domain'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>DOMAIN.md</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-black/10 dark:bg-white/10">
              {domainCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('invariants')}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'invariants'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{t('context.tabInvariants')}</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-black/10 dark:bg-white/10">
              {invariantsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('adrs')}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'adrs'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>ADRs</span>
            <span className="px-1.5 py-0.5 rounded-full text-xs bg-black/10 dark:bg-white/10">
              {adrsCount}
            </span>
          </button>
        </div>

        {activeTab !== 'domain' && (
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('context.searchPlaceholder')}
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
        {error ? (
          <div className="flex-1 p-6 flex items-center justify-center">
            <div className="max-w-md text-center space-y-2">
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                {t('context.retry')}
              </button>
            </div>
          </div>
        ) : isLoading && !context ? (
          <div className="flex-1 p-6 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            {t('context.loading')}
          </div>
        ) : activeList.length === 0 ? (
          <div className="flex-1 p-6 flex items-center justify-center">
            <div className="max-w-md text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
                {activeTab === 'domain' ? (
                  <BookOpen className="w-5 h-5" />
                ) : activeTab === 'invariants' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <Landmark className="w-5 h-5" />
                )}
              </div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {activeTab === 'domain'
                  ? t('context.emptyDomainTitle')
                  : activeTab === 'invariants'
                    ? t('context.emptyInvariantsTitle')
                    : t('context.emptyAdrsTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {activeTab === 'domain'
                  ? t('context.emptyDomainDesc')
                  : activeTab === 'invariants'
                    ? t('context.emptyInvariantsDesc')
                    : t('context.emptyAdrsDesc')}
              </p>
              {activeTab === 'domain' && (
                <button
                  type="button"
                  onClick={() => void onScaffoldDomain()}
                  disabled={isScaffolding}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>
                    {isScaffolding
                      ? t('context.creatingDomain')
                      : t('context.createDomain')}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Sidebar list when more than 1 doc or in invariants/adrs */}
            {activeTab !== 'domain' && (
              <aside className="w-full sm:w-64 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 overflow-y-auto max-h-44 sm:max-h-none shrink-0 p-2 space-y-1">
                {activeList.map((doc) => {
                  const isSelected = selectedDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/70'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {doc.title}
                        </span>
                        {doc.status && (
                          <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            {doc.status}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {doc.relativePath}
                      </p>
                    </button>
                  );
                })}
              </aside>
            )}

            {/* Document Preview */}
            {selectedDoc && (
              <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
                        {selectedDoc.title}
                      </h3>
                      {selectedDoc.status && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          {selectedDoc.status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 break-all">
                      {selectedDoc.relativePath} - {selectedDoc.lineCount} lines
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg text-xs font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    MCP: gripm_get_product_context
                  </span>
                </div>

                {selectedDoc.headings.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDoc.headings.slice(0, 10).map((heading, idx) => (
                      <span
                        key={`${heading}-${idx}`}
                        className="px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
                      >
                        {heading}
                      </span>
                    ))}
                  </div>
                )}

                <pre className="w-full overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  {selectedDoc.content || selectedDoc.summary || ''}
                </pre>

                {selectedDoc.truncated && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    {t('context.truncatedNotice')}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
