import { FileText, FileDown, FileCheck, X } from 'lucide-react';
import { useTranslation } from '../lib/i18n';

interface PostProcessingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAction: (action: 'summary' | 'minutes' | 'pdf' | 'transcript') => void;
}

export default function PostProcessingModal({ isOpen, onClose, onAction }: PostProcessingModalProps) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold">{t('post_processing_title' as any) || 'Post-processing'}</h2>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        
        <div className="space-y-3">
          <button onClick={() => onAction('summary')} className="w-full flex items-center gap-3 p-4 border rounded-xl hover:bg-slate-50">
            <FileText className="w-6 h-6 text-blue-600" />
            {t('generate_summary' as any) || 'Genereer Opsomming'}
          </button>
          <button onClick={() => onAction('minutes')} className="w-full flex items-center gap-3 p-4 border rounded-xl hover:bg-slate-50">
            <FileCheck className="w-6 h-6 text-green-600" />
            {t('generate_minutes' as any) || 'Genereer Notules'}
          </button>
          <button onClick={() => onAction('pdf')} className="w-full flex items-center gap-3 p-4 border rounded-xl hover:bg-slate-50">
            <FileDown className="w-6 h-6 text-red-600" />
            {t('export_pdf' as any) || 'Voer uit na PDF'}
          </button>
          <button onClick={() => onAction('transcript')} className="w-full flex items-center gap-3 p-4 border rounded-xl hover:bg-slate-50">
            <FileDown className="w-6 h-6 text-slate-600" />
            {t('download_transcript' as any) || 'Laai Transkripsie af'}
          </button>
        </div>
      </div>
    </div>
  );
}
