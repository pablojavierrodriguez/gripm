import React, { useState, useMemo } from 'react';
import {
  X,
  Upload,
  FileText,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import type { Project } from '../types';
import {
  parseUniversalExport,
  type UniversalImportItem,
} from '../utils/universalImporter';
import { importLegacyBacklog } from '../api';
import { getErrorMessage } from '../utils/errors';
import { useTranslation } from '../utils/i18n';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Modal } from './Modal';
import { SAMPLE_MARKDOWN, formatItemsForImport } from './import-wizard/sampleMarkdown';
import { ImportPreviewPanel } from './import-wizard/ImportPreviewPanel';

interface ImportWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProjectId: string;
  onImportComplete: () => void;
}

export const ImportWizardModal: React.FC<ImportWizardModalProps> = ({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  onImportComplete,
}) => {
  const { t } = useTranslation();
  const [selectedProjectId, setSelectedProjectId] = useState(activeProjectId || projects[0]?.id || '');
  const [rawText, setRawText] = useState(SAMPLE_MARKDOWN);
  const [defaultMilestone, setDefaultMilestone] = useState('');
  const [detectedLabel, setDetectedLabel] = useState<string>(() => {
    const res = parseUniversalExport(SAMPLE_MARKDOWN);
    return res.label;
  });
  const [items, setItems] = useState<UniversalImportItem[]>(() => {
    const res = parseUniversalExport(SAMPLE_MARKDOWN);
    return res.items;
  });
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync projects when modal opens or activeProjectId changes
  React.useEffect(() => {
    if (activeProjectId) {
      setSelectedProjectId(activeProjectId);
    }
  }, [activeProjectId, isOpen]);

  // Re-parse whenever rawText or defaultMilestone changes
  const handleTextChange = (text: string, milestone = defaultMilestone) => {
    setRawText(text);
    const parsed = parseUniversalExport(text, milestone);
    setDetectedLabel(parsed.label);
    setItems(parsed.items);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleTextChange(content);
      }
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleTextChange(content);
      }
    };
    reader.readAsText(file);
  };

  const toggleSelectItem = (tempId: string) => {
    setItems((prev) => prev.map((it) => (it.tempId === tempId ? { ...it, selected: !it.selected } : it)));
  };

  const toggleSelectAll = () => {
    const allSelected = items.every((i) => i.selected);
    setItems((prev) => prev.map((it) => ({ ...it, selected: !allSelected })));
  };

  const updateItemField = (tempId: string, field: keyof UniversalImportItem, value: unknown) => {
    setItems((prev) => prev.map((it) => (it.tempId === tempId ? { ...it, [field]: value } : it)));
  };

  const selectedCount = useMemo(() => items.filter((i) => i.selected).length, [items]);

  const handleConfirmImport = async () => {
    const itemsToImport = items.filter((i) => i.selected);
    if (itemsToImport.length === 0) {
      setErrorMessage('Selecciona al menos un ítem para importar.');
      return;
    }

    setIsImporting(true);
    setErrorMessage(null);
    try {
      const formattedItems = formatItemsForImport(itemsToImport);

      await importLegacyBacklog({
        projectId: selectedProjectId,
        items: formattedItems,
        defaultMilestone,
      });
      onImportComplete();
      onClose();
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, t('import.importError')));
    } finally {
      setIsImporting(false);
    }
  };

  const panelRef = useFocusTrap<HTMLDivElement>(isOpen, onClose);

  if (!isOpen) return null;

  const currentProj = projects.find((p) => p.id === selectedProjectId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      panelRef={panelRef}
      maxWidth="max-w-5xl"
      align="center"
      showMobileHandle={false}
      className="max-h-[90vh]"
    >
      {/* Header */}
      <div className="px-6 py-3.5 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between bg-slate-50 dark:bg-white/[0.02] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
              {t('import.wizardTitle')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t('import.wizardSubtitle', {
                format:
                  currentProj?.storageType === 'markdown'
                    ? t('import.formatMarkdown')
                    : t('import.formatJson'),
              })}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/[0.08] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content Body - Split in 2 panels (Input & Live Preview) */}
      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
        {/* Left Panel: Source & Target Options (5 cols) */}
        <div className="lg:col-span-5 p-5 flex flex-col gap-4 overflow-y-auto bg-slate-50 dark:bg-white/[0.01]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('import.destinationProject')}
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="appearance-none w-full px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {projects.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    {p.name} ({p.storageType === 'markdown' ? 'MD' : 'JSON'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('import.defaultMilestone')}
              </label>
              <input
                type="text"
                value={defaultMilestone}
                onChange={(e) => {
                  setDefaultMilestone(e.target.value);
                  handleTextChange(rawText, e.target.value);
                }}
                placeholder={t('import.sprintPlaceholder')}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* File Upload Dropzone / Button */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`transition-colors rounded-xl ${isDragging ? 'ring-2 ring-indigo-500 ring-offset-2' : ''}`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('import.contentOrFile')}
              </label>
              <label className="flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>{t('import.uploadFile')}</span>
                <input
                  type="file"
                  accept=".csv,.json,.md,.markdown,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              value={rawText}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder={t('import.pastePlaceholder')}
              rows={14}
              className={`w-full p-3 rounded-xl border text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 resize-none leading-relaxed ${
                isDragging
                  ? 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-500 border-dashed'
                  : 'bg-slate-100 dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.08]'
              }`}
            />
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 bg-slate-50 dark:bg-white/[0.02] p-3 rounded-xl border border-white/[0.05]">
            <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t('import.supportedFormats')}</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-slate-600 dark:text-slate-400 pl-1">
              <li>{t('import.supportedJira')}</li>
              <li>{t('import.supportedLinear')}</li>
              <li>{t('import.supportedCsv')}</li>
              <li>{t('import.supportedMarkdown')}</li>
            </ul>
          </div>
        </div>

        {/* Right Panel: Parsed Items Preview Table (7 cols) */}
        <ImportPreviewPanel
          items={items}
          selectedCount={selectedCount}
          detectedLabel={detectedLabel}
          currentProj={currentProj}
          errorMessage={errorMessage}
          onToggleSelectAll={toggleSelectAll}
          onToggleSelectItem={toggleSelectItem}
          onUpdateItemField={updateItemField}
        />
      </div>

      {/* Modal Footer */}
      <div className="px-6 py-3.5 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.02] flex items-center justify-between shrink-0">
        <div className="text-xs text-slate-600 dark:text-slate-400">
          {selectedCount > 0 ? (
            <span>{t('import.willCreateTasks', { count: selectedCount, project: currentProj?.name || '' })}</span>
          ) : (
            <span>{t('import.noTasksSelected')}</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] hover:bg-slate-200 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={isImporting || selectedCount === 0}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 transition-all active:scale-[0.98]"
          >
            {isImporting ? (
              <span>{t('import.importing')}</span>
            ) : (
              <>
                <span>{t('import.confirmImportCount', { count: selectedCount })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
};
