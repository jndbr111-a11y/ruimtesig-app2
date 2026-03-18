import { useState, useCallback, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, File, X, Download, Trash2, Search, Filter } from 'lucide-react';
import { saveFile, getFiles, deleteFile as deleteFileFromDb, type StoredFile } from '../services/db';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../lib/i18n';

export default function Files() {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [isDeleting, setIsDeleting] = useState(null);
  const { t } = useTranslation();

  useEffect(() => {
    loadFiles();
  }, []);

  const loadFiles = async () => {
    const data = await getFiles();
    setFiles(data.sort((a, b) => b.date.getTime() - a.date.getTime()));
  };

  const getFileTypeCategory = (mimeType: string): 'document' | 'image' | 'audio' | 'video' | 'other' => {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('audio/')) return 'audio';
    if (mimeType.startsWith('video/')) return 'video';
    if (
      mimeType === 'application/pdf' ||
      mimeType.includes('word') ||
      mimeType.includes('excel') ||
      mimeType.includes('spreadsheet') ||
      mimeType.startsWith('text/')
    ) {
      return 'document';
    }
    return 'other';
  };

  const filteredFiles = files.filter(file => {
    const matchesSearch = file.name.toLowerCase().includes(searchQuery.toLowerCase());
    const category = getFileTypeCategory(file.type);
    const matchesFilter = filterType === 'all' || category === filterType;
    
    return matchesSearch && matchesFilter;
  });

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    setUploading(true);
    try {
      for (const file of acceptedFiles) {
        const id = crypto.randomUUID();
        await saveFile({
          id,
          name: file.name,
          type: file.type,
          size: file.size,
          date: new Date(),
          data: file,
          tags: []
        });

        if (file.type.startsWith('audio/')) {
          const lang = window.prompt(t('select_language_prompt'), 'en');
          if (lang) {
            console.log('Starting transcription for:', file.name, 'Language:', lang);
            // Here you would call your transcription service
            // e.g., await transcribeAudio(file, lang);
          }
        }
      }
      await loadFiles();
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop 
  });

  const handleDelete = (id: string) => {
    setIsDeleting(id);
  };

  const confirmDelete = async () => {
    if (isDeleting) {
      await deleteFileFromDb(isDeleting);
      await loadFiles();
      setIsDeleting(null);
    }
  };

  const handleDownload = (file: StoredFile) => {
    const url = URL.createObjectURL(file.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-slate-900">{t('files_title')}</h1>
        <p className="text-slate-500">{t('files_subtitle')}</p>
      </motion.div>

      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder={t('search_files_placeholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-multitel-orange"
          />
        </div>
        <div className="relative min-w-[200px]">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as any)}
            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-multitel-orange appearance-none bg-white"
          >
            <option value="all">{t('filter_all')}</option>
            <option value="document">{t('filter_documents')}</option>
            <option value="image">{t('filter_images')}</option>
            <option value="audio">{t('filter_audio')}</option>
            <option value="video">{t('filter_video')}</option>
          </select>
        </div>
      </div>

      <motion.div 
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        className="cursor-pointer"
      >
        <div
          {...getRootProps()} 
          className={`border-2 border-dashed rounded-2xl p-12 text-center transition-colors ${
            isDragActive ? 'border-multitel-orange bg-orange-50' : 'border-slate-200 hover:border-multitel-orange/50 hover:bg-slate-50'
          }`}
        >
          <input {...getInputProps()} />
          <div className="w-16 h-16 bg-orange-50 text-multitel-orange rounded-full flex items-center justify-center mx-auto mb-4">
            <Upload className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-1">
            {isDragActive ? t('drop_files') : t('click_upload')}
          </h3>
          <p className="text-slate-500 text-sm">
            {t('supported_formats')}
          </p>
        </div>
      </motion.div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-6 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">{t('stored_files')}</h2>
        </div>
        <div className="divide-y divide-slate-100">
          <AnimatePresence>
            {filteredFiles.length === 0 ? (
              <div className="p-8 text-center text-slate-500">{t('no_files')}</div>
            ) : (
              filteredFiles.map((file) => (
                <motion.div 
                  key={file.id} 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="p-4 flex items-center justify-between hover:bg-slate-50"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-500">
                      <File className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-900">{file.name}</h4>
                      <p className="text-xs text-slate-500">
                        {formatSize(file.size)} • {format(file.date, 'MMM d, yyyy')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <motion.button 
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleDownload(file)}
                      className="p-2 text-slate-400 hover:text-multitel-orange hover:bg-orange-50 rounded-lg transition-colors"
                      title={t('download')}
                    >
                      <Download className="w-5 h-5" />
                    </motion.button>
                    <motion.button 
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleDelete(file.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-5 h-5" />
                    </motion.button>
                  </div>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {isDeleting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full overflow-hidden p-6 text-center"
          >
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">{t('delete')}</h3>
            <p className="text-slate-600 mb-6">{t('delete_file_confirm')}</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setIsDeleting(null)}
                className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition-colors"
              >
                {t('cancel')}
              </button>
              <button 
                onClick={confirmDelete}
                className="flex-1 px-4 py-2 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors"
              >
                {t('delete')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
