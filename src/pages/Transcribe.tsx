import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileAudio, Loader2, CheckCircle, AlertCircle, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { saveMeeting, getMeeting, type Meeting } from '../services/db';
import { transcribeAudio } from '../services/gemini';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../lib/i18n';

export default function Transcribe() {
  const navigate = useNavigate();
  const { language: defaultLanguage } = useSettings();
  const { user } = useAuth();
  const [file, setFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState(defaultLanguage);
  const [participants, setParticipants] = useState('');
  const [context, setContext] = useState('');
  const [urls, setUrls] = useState('');
  const [dialect, setDialect] = useState('');
  const [useHighAccuracy, setUseHighAccuracy] = useState(false);
  const { t } = useTranslation();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const droppedFile = acceptedFiles[0];
      setFile(droppedFile);
      setTitle(droppedFile.name.replace(/\.[^/.]+$/, ""));
      setError(null);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.webm'],
      'video/*': ['.mp4', '.mov', '.webm']
    },
    maxFiles: 1,
    multiple: false
  });

  const handleTranscribe = async () => {
    if (!file) return;

    setIsProcessing(true);
    setProgress(10); // Started

    let meetingId = '';
    try {
      const model = useHighAccuracy ? 'gemini-3.1-pro-preview' : 'gemini-3-flash-preview';
      const participantList = participants.split(',').map(p => p.trim()).filter(Boolean);

      // Create a meeting entry
      meetingId = crypto.randomUUID();
      const newMeeting: Meeting = {
        id: meetingId,
        userId: user?.id || '',
        title: title || file.name.replace(/\.[^/.]+$/, ""), // Use manual title or fallback
        date: new Date(),
        duration: 0, // We don't know duration yet easily without loading it
        audioBlob: file,
        participants: participantList.length > 0 ? participantList : ['Uploaded File'],
        platform: 'In-Person', // Default for uploads
        language: language,
        status: 'processing',
        dialect: dialect,
        model: model,
        urls: urls.split(',').map(u => u.trim()).filter(Boolean)
      };

      await saveMeeting(newMeeting);
      setProgress(30); // Saved to DB

      // Transcribe
      const result = await transcribeAudio(file, language, context, dialect, model, participantList, newMeeting.urls);
      setProgress(80); // Transcribed

      // Update meeting with transcript
      newMeeting.transcript = result.text;
      newMeeting.transcriptSegments = result.segments;
      newMeeting.status = 'completed';
      // Ideally we'd get summary too, but let's stick to transcript for now or let the backend handle it if we had one.
      // The transcribeAudio function in gemini.ts actually returns text that might include summary if prompted.
      
      await saveMeeting(newMeeting);
      setProgress(100); // Done

      // Navigate to meeting details
      navigate(`/meeting/${meetingId}`);
    } catch (err) {
      console.error(err);
      setError(t('transcription_error'));
      setIsProcessing(false);
      
      // Update status to failed in DB
      try {
        const meeting = await getMeeting(meetingId);
        if (meeting) {
          await saveMeeting({ ...meeting, status: 'failed' });
        }
      } catch (e) {
        console.error("Failed to update status to failed", e);
      }
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-slate-900">{t('transcribe_audio_title')}</h1>
        <p className="text-slate-500">{t('transcribe_audio_desc')}</p>
      </motion.div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
        <div className="mb-6">
          <label className="block text-sm font-medium text-slate-700 mb-2">
            {t('meeting_title_label')}
          </label>
          <input 
            type="text"
            value={title} 
            onChange={(e) => setTitle(e.target.value)}
            disabled={isProcessing}
            placeholder={t('meeting_title_placeholder')}
            className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              {t('transcribe_language_label')}
            </label>
            <select 
              value={language} 
              onChange={(e) => setLanguage(e.target.value)}
              disabled={isProcessing}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none disabled:opacity-50"
            >
              <option value="en">{t('lang_en')}</option>
              <option value="af">{t('lang_af')}</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              {t('dialect_label')}
            </label>
            <input
              type="text"
              value={dialect}
              onChange={(e) => setDialect(e.target.value)}
              disabled={isProcessing}
              placeholder={language === 'af' ? t('dialect_placeholder_af') : t('dialect_placeholder_en')}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-2">
              {t('context_label')}
            </label>
            <textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              disabled={isProcessing}
              placeholder={t('context_placeholder')}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none disabled:opacity-50 h-24 resize-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-2">
              {t('urls_label')}
            </label>
            <input
              type="text"
              value={urls}
              onChange={(e) => setUrls(e.target.value)}
              disabled={isProcessing}
              placeholder={t('urls_placeholder')}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none disabled:opacity-50"
            />
            <p className="text-[10px] text-slate-400 mt-1">{t('urls_help')}</p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-2">
              {t('transcribe_participants_label')}
            </label>
            <input
              type="text"
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              disabled={isProcessing}
              placeholder={t('transcribe_participants_placeholder')}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <div className="mb-8 flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <p className="font-medium text-slate-900">{t('model_high_accuracy')}</p>
            <p className="text-sm text-slate-500">{t('high_accuracy_desc')}</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              checked={useHighAccuracy} 
              onChange={(e) => setUseHighAccuracy(e.target.checked)} 
              disabled={isProcessing}
              className="sr-only peer" 
            />
            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-multitel-orange"></div>
          </label>
        </div>

        <AnimatePresence mode="wait">
          {!file ? (
            <motion.div 
              key="dropzone"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              <div 
                {...getRootProps()} 
                className={cn(
                  "border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors",
                  isDragActive ? "border-multitel-orange bg-multitel-orange/5" : "border-slate-200 hover:border-multitel-orange/50 hover:bg-slate-50"
                )}
              >
                <input {...getInputProps()} />
                <div className="w-16 h-16 bg-multitel-orange/10 text-multitel-orange rounded-full flex items-center justify-center mx-auto mb-4">
                  <Upload className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  {isDragActive ? t('drop_file_here') : t('drag_drop_file')}
                </h3>
                <p className="text-slate-500 text-sm mb-6">
                  {t('supports_formats')}
                </p>
                <button className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors">
                  {t('select_file')}
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="file-details"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="w-12 h-12 bg-multitel-orange/10 text-multitel-orange rounded-lg flex items-center justify-center shrink-0">
                  <FileAudio className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-slate-900 truncate">{file.name}</h4>
                  <p className="text-xs text-slate-500">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
                {!isProcessing && (
                  <button 
                    onClick={() => setFile(null)}
                    className="text-slate-400 hover:text-red-500 transition-colors"
                  >
                    {t('change_file')}
                  </button>
                )}
              </div>

              {error && (
                <div className="flex items-center gap-2 text-red-600 bg-red-50 p-4 rounded-lg text-sm">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}

              {isProcessing ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('processing_file')}
                    </span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-multitel-orange"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 text-center">
                    {t('transcribe_processing_wait')}
                  </p>
                </div>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleTranscribe}
                  className="w-full bg-multitel-orange hover:bg-multitel-orange/90 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors shadow-lg shadow-multitel-orange/20"
                >
                  {t('start_transcription')} <ArrowRight className="w-4 h-4" />
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
