import { useState } from 'react';
import { Mic, Monitor, X } from 'lucide-react';
import { useTranslation } from '../lib/i18n';
import { cn } from '../lib/utils';

interface RecordingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStart: (settings: any) => void;
}

export default function RecordingModal({ isOpen, onClose, onStart }: RecordingModalProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('In-Person');
  const [language, setLanguage] = useState('en');
  const [participants, setParticipants] = useState('');
  const [participantEmails, setParticipantEmails] = useState('');
  const [recordingMode, setRecordingMode] = useState('mic');
  const [dialect, setDialect] = useState('');
  const [context, setContext] = useState('');
  const [urls, setUrls] = useState('');
  const [useHighAccuracy, setUseHighAccuracy] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold">{t('recorder_title')}</h2>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('meeting_title_label')}</label>
            <input
              type="text"
              placeholder={t('meeting_title_placeholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('platform_label')}</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value as any)} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none">
                <option value="In-Person">In-Person</option>
                <option value="Meet">Google Meet</option>
                <option value="Teams">Microsoft Teams</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('language_label')}</label>
              <select value={language} onChange={(e) => setLanguage(e.target.value as any)} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none">
                <option value="en">{t('lang_en')}</option>
                <option value="af">{t('lang_af')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('dialect_label')}</label>
            <input
              type="text"
              placeholder={language === 'af' ? t('dialect_placeholder_af') : t('dialect_placeholder_en')}
              value={dialect}
              onChange={(e) => setDialect(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('participants_label')}</label>
            <input
              type="text"
              placeholder={t('participants_placeholder')}
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('context_label')}</label>
            <textarea
              placeholder={t('context_placeholder')}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none h-20 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('urls_label')}</label>
            <input
              type="text"
              placeholder={t('urls_placeholder')}
              value={urls}
              onChange={(e) => setUrls(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
            />
            <p className="text-[10px] text-slate-400 mt-1">{t('urls_help')}</p>
          </div>

          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div>
              <p className="text-sm font-bold text-slate-700">{t('model_high_accuracy')}</p>
              <p className="text-[10px] text-slate-500">{t('high_accuracy_desc')}</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={useHighAccuracy} 
                onChange={(e) => setUseHighAccuracy(e.target.checked)} 
                className="sr-only peer" 
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-multitel-orange"></div>
            </label>
          </div>
          
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-2">{t('audio_source_label')}</label>
            <div className="flex gap-2">
              <button onClick={() => setRecordingMode('mic')} className={cn("flex-1 py-2 rounded-lg border transition-all flex items-center justify-center gap-2", recordingMode === 'mic' ? 'bg-multitel-orange/10 border-multitel-orange text-multitel-orange' : 'border-slate-200 text-slate-600')}>
                <Mic className="w-4 h-4" />
                {t('mode_mic')}
              </button>
              <button onClick={() => setRecordingMode('mixed')} className={cn("flex-1 py-2 rounded-lg border transition-all flex items-center justify-center gap-2", recordingMode === 'mixed' ? 'bg-multitel-orange/10 border-multitel-orange text-multitel-orange' : 'border-slate-200 text-slate-600')}>
                <Monitor className="w-4 h-4" />
                {t('mode_mixed')}
              </button>
            </div>
          </div>
        </div>

        <button 
          onClick={() => onStart({ title, platform, language, recordingMode, participants, participantEmails, dialect, context, useHighAccuracy, urls: urls.split(',').map(u => u.trim()).filter(Boolean) })}
          className="w-full mt-6 bg-multitel-orange text-white py-3 rounded-lg font-bold hover:bg-multitel-orange/90 shadow-lg shadow-multitel-orange/20 transition-all"
        >
          {t('start_recording')}
        </button>
      </div>
    </div>
  );
}
