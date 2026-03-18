import { Save, Bell, Globe, Shield, Database, Loader2, Tag as TagIcon, Plus, Trash2, Search, FileText, History, Cloud, ExternalLink, CheckCircle2, RefreshCw } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { clearDB, Tag, getTags, saveTag, deleteTag, MeetingTemplate, getTemplates, deleteTemplate, getMeetings, Meeting } from '../services/db';
import { syncMeetingsToCloud } from '../services/cloudSync';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from '../lib/i18n';
import { format } from 'date-fns';

export default function Settings() {
  const { 
    notifications, 
    autoRecord, 
    language, 
    storage, 
    cloudProvider,
    cloudConnected,
    updateSettings 
  } = useSettings();
  const { user } = useAuth();
  
  const [isClearing, setIsClearing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [tags, setTags] = useState([]);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#FF6321'); // Default multitel-orange
  const [tagSearch, setTagSearch] = useState('');
  const [meetings, setMeetings] = useState([]);
  const [isConnecting, setIsConnecting] = useState(false);

  // Template State
  const [templates, setTemplates] = useState([]);
  const [confirmModal, setConfirmModal] = useState({
    show: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'danger'
  });

  const { t } = useTranslation();

  useEffect(() => {
    loadTags();
    loadTemplates();
    loadMeetings();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        updateSettings({ 
          cloudConnected: true, 
          cloudProvider: event.data.provider 
        });
        setIsConnecting(false);
        // Automatically trigger sync after connection
        handleSync(event.data.provider);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleSync = async (provider?: 'google' | 'dropbox') => {
    const activeProvider = provider || cloudProvider;
    if (!activeProvider) return;

    setIsSyncing(true);
    setSyncResult(null);
    try {
      const result = await syncMeetingsToCloud(activeProvider);
      setSyncResult(result);
      setTimeout(() => setSyncResult(null), 5000);
    } catch (error) {
      console.error("Sync failed:", error);
    } finally {
      setIsSyncing(false);
    }
  };

  const loadMeetings = async () => {
    const loadedMeetings = await getMeetings();
    setMeetings(loadedMeetings);
  };

  const handleConnectCloud = async (provider: 'google' | 'dropbox') => {
    setIsConnecting(true);
    try {
      const endpoint = provider === 'google' ? '/api/auth/url' : '/api/auth/url/dropbox';
      const response = await fetch(endpoint);
      const { url } = await response.json();
      
      window.open(url, 'oauth_popup', 'width=600,height=700');
    } catch (error) {
      console.error(`Failed to connect to ${provider}:`, error);
      setIsConnecting(false);
    }
  };

  const handleDisconnectCloud = () => {
    updateSettings({ cloudConnected: false, cloudProvider: undefined });
  };

  const loadTags = async () => {
    const loadedTags = await getTags();
    setTags(loadedTags);
  };

  const loadTemplates = async () => {
    const loadedTemplates = await getTemplates();
    setTemplates(loadedTemplates);
  };

  const filteredTags = tags.filter(tag => 
    tag.name.toLowerCase().includes(tagSearch.toLowerCase())
  );

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    
    const newTag: Tag = {
      id: crypto.randomUUID(),
      userId: user?.id || '',
      name: newTagName.trim(),
      color: newTagColor
    };
    
    await saveTag(newTag);
    setNewTagName('');
    setNewTagColor('#3b82f6');
    loadTags();
  };

  const handleDeleteTag = (id: string) => {
    setConfirmModal({
      show: true,
      title: t('delete'),
      message: t('delete_tag_confirm'),
      type: 'danger',
      onConfirm: async () => {
        await deleteTag(id);
        loadTags();
        setConfirmModal(prev => ({ ...prev, show: false }));
      }
    });
  };

  const handleDeleteTemplate = (id: string) => {
    setConfirmModal({
      show: true,
      title: t('delete'),
      message: t('delete_template_confirm'),
      type: 'danger',
      onConfirm: async () => {
        await deleteTemplate(id);
        loadTemplates();
        setConfirmModal(prev => ({ ...prev, show: false }));
      }
    });
  };

  const handleClearData = () => {
    setConfirmModal({
      show: true,
      title: t('clear_data'),
      message: t('clear_data_confirm'),
      type: 'danger',
      onConfirm: async () => {
        setIsClearing(true);
        setConfirmModal(prev => ({ ...prev, show: false }));
        try {
          await clearDB();
          localStorage.clear();
          window.location.reload();
        } catch (error) {
          console.error("Failed to clear data:", error);
          // Using a simple state for error instead of alert
          setIsClearing(false);
        }
      }
    });
  };

  const sectionVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-2xl font-bold text-slate-900">{t('settings_title')}</h1>
        <p className="text-slate-500">{t('settings_desc')}</p>
      </motion.div>

      <div className="space-y-6">
        {/* General Settings */}
        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Globe className="w-5 h-5 text-multitel-orange" />
            {t('language_region')}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">{t('default_language')}</label>
              <select 
                value={language}
                onChange={(e) => updateSettings({ language: e.target.value as 'en' | 'af' })}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
              >
                <option value="en">English (South Africa)</option>
                <option value="af">Afrikaans</option>
              </select>
            </div>
          </div>
        </motion.div>

        {/* Notifications */}
        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.2 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-500" />
            {t('notifications')}
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-900">{t('meeting_alerts')}</p>
                <p className="text-sm text-slate-500">{t('meeting_alerts_desc')}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={notifications} 
                  onChange={(e) => updateSettings({ notifications: e.target.checked })} 
                  className="sr-only peer" 
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-multitel-orange"></div>
              </label>
            </div>
          </div>
        </motion.div>

        {/* Tag Management */}
        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.25 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <TagIcon className="w-5 h-5 text-multitel-orange" />
            {t('tag_management')}
          </h2>
          <p className="text-sm text-slate-500 mb-4">{t('tags_desc')}</p>
          
          <form onSubmit={handleAddTag} className="flex gap-2 mb-6">
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder={t('tag_name')}
              className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
            />
            <input
              type="color"
              value={newTagColor}
              onChange={(e) => setNewTagColor(e.target.value)}
              className="h-10 w-10 p-1 border border-slate-200 rounded-lg cursor-pointer"
              title={t('tag_color')}
            />
            <button
              type="submit"
              disabled={!newTagName.trim()}
              className="bg-multitel-orange text-white px-4 py-2 rounded-lg hover:bg-multitel-orange/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {t('add_tag')}
            </button>
          </form>

          <div className="mb-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder={t('search_tags')}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none text-sm"
            />
          </div>

          <div className="space-y-2">
            {tags.length === 0 ? (
              <p className="text-slate-400 text-sm italic">{t('no_tags')}</p>
            ) : filteredTags.length === 0 ? (
              <p className="text-slate-400 text-sm italic">{t('no_tags_found')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredTags.map(tag => (
                  <div 
                    key={tag.id} 
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium text-white shadow-sm"
                    style={{ backgroundColor: tag.color }}
                  >
                    <span>{tag.name}</span>
                    <button
                      onClick={() => handleDeleteTag(tag.id)}
                      className="hover:bg-black/20 rounded-full p-0.5 transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        {/* Template Management */}
        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.28 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-multitel-orange" />
            {t('template_management')}
          </h2>
          <p className="text-sm text-slate-500 mb-4">{t('templates_desc')}</p>
          
          <div className="bg-orange-50 text-orange-800 text-sm p-3 rounded-lg mb-6 border border-orange-100">
            To create a new template, configure a meeting in the <strong>Recorder</strong> page and click "Save as Template".
          </div>

          <div className="space-y-3">
            {templates.length === 0 ? (
              <p className="text-slate-400 text-sm italic">{t('no_templates')}</p>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {templates.map(template => (
                  <div 
                    key={template.id} 
                    className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center border border-slate-200 text-slate-500">
                        <FileText className="w-4 h-4" />
                      </div>
                      <span className="font-medium text-slate-700">{template.name}</span>
                    </div>
                    <button
                      onClick={() => handleDeleteTemplate(template.id)}
                      className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        {/* Storage & Security */}
        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.3 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-multitel-orange" />
            {t('security_storage')}
          </h2>
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">{t('storage_location')}</label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => updateSettings({ storage: 'local' })}
                  className={`p-4 rounded-xl border-2 transition-all text-left ${
                    storage === 'local' 
                      ? 'border-multitel-orange bg-orange-50' 
                      : 'border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <Database className={`w-6 h-6 mb-2 ${storage === 'local' ? 'text-multitel-orange' : 'text-slate-400'}`} />
                  <p className="font-bold text-slate-900">{t('storage_local')}</p>
                  <p className="text-xs text-slate-500 mt-1">IndexedDB in browser</p>
                </button>
                <button
                  onClick={() => updateSettings({ storage: 'cloud' })}
                  className={`p-4 rounded-xl border-2 transition-all text-left ${
                    storage === 'cloud' 
                      ? 'border-multitel-orange bg-orange-50' 
                      : 'border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <Cloud className={`w-6 h-6 mb-2 ${storage === 'cloud' ? 'text-multitel-orange' : 'text-slate-400'}`} />
                  <p className="font-bold text-slate-900">{t('storage_cloud')}</p>
                  <p className="text-xs text-slate-500 mt-1">{t('storage_cloud_desc')}</p>
                </button>
              </div>
            </div>

            {storage === 'cloud' && (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-4">
                <p className="text-sm font-medium text-slate-700">Cloud Connection</p>
                
                {cloudConnected ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-200">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900 capitalize">
                            {t('cloud_connected', { provider: cloudProvider || '' })}
                          </p>
                          <p className="text-xs text-slate-500">{t('cloud_sync_desc')}</p>
                        </div>
                      </div>
                      <button 
                        onClick={handleDisconnectCloud}
                        className="text-xs text-red-500 font-medium hover:underline"
                      >
                        {t('disconnect')}
                      </button>
                    </div>

                    <button
                      onClick={() => handleSync()}
                      disabled={isSyncing}
                      className="w-full flex items-center justify-center gap-2 bg-multitel-orange text-white py-2 rounded-lg hover:bg-multitel-orange/90 transition-colors disabled:opacity-50"
                    >
                      {isSyncing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      {isSyncing ? 'Syncing...' : 'Sync Now'}
                    </button>

                    {syncResult && (
                      <motion.div 
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-center p-2 bg-green-50 text-green-700 text-xs rounded-lg border border-green-100"
                      >
                        Sync completed: {syncResult.success} successful, {syncResult.failed} failed.
                      </motion.div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    <button
                      onClick={() => handleConnectCloud('google')}
                      disabled={isConnecting}
                      className="flex items-center justify-center gap-3 bg-white border border-slate-200 py-2.5 rounded-lg hover:bg-slate-50 transition-colors font-medium text-slate-700"
                    >
                      <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="Google" />
                      {t('connect_google_drive')}
                    </button>
                    <button
                      onClick={() => handleConnectCloud('dropbox')}
                      disabled={isConnecting}
                      className="flex items-center justify-center gap-3 bg-white border border-slate-200 py-2.5 rounded-lg hover:bg-slate-50 transition-colors font-medium text-slate-700"
                    >
                      <img src="https://www.dropbox.com/static/images/favicon.ico" className="w-4 h-4" alt="Dropbox" />
                      {t('connect_dropbox')}
                    </button>
                  </div>
                )}
                
                {isConnecting && (
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Waiting for authentication...
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-slate-100">
              <motion.button 
                whileHover={{ scale: 1.02, color: "#ef4444" }}
                whileTap={{ scale: 0.98 }}
                onClick={handleClearData}
                disabled={isClearing}
                className="text-red-500 text-sm font-medium hover:underline flex items-center gap-2"
              >
                {isClearing && <Loader2 className="w-4 h-4 animate-spin" />}
                {isClearing ? t('clearing_data') : t('clear_data')}
              </motion.button>
            </div>
          </div>
        </motion.div>

        <motion.div 
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.35 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6"
        >
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <History className="w-5 h-5 text-multitel-orange" />
            {t('transcription_history')}
          </h2>
          <div className="space-y-3">
            {meetings.length === 0 ? (
              <p className="text-slate-400 text-sm italic">{t('no_transcriptions')}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {meetings.slice(0, 10).map(meeting => (
                  <div key={meeting.id} className="py-3 flex items-center justify-between group">
                    <div>
                      <p className="font-medium text-slate-900 group-hover:text-multitel-orange transition-colors">
                        {meeting.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {format(meeting.date, 'PPP')} • {Math.floor(meeting.duration / 60)}m
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {meeting.transcript ? (
                        <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-bold uppercase">
                          {t('status_completed')}
                        </span>
                      ) : (
                        <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded font-bold uppercase">
                          {t('status_processing')}
                        </span>
                      )}
                      <button 
                        onClick={() => window.location.href = `/meeting/${meeting.id}`}
                        className="p-2 text-slate-400 hover:text-multitel-orange transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {meetings.length > 10 && (
              <button className="w-full py-2 text-sm text-slate-500 hover:text-multitel-orange font-medium transition-colors border-t border-slate-100 mt-2">
                {t('view_all_history')}
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* Confirmation Modal */}
      {confirmModal.show && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full overflow-hidden p-6 text-center"
          >
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
              confirmModal.type === 'danger' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
            }`}>
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">{confirmModal.title}</h3>
            <p className="text-slate-600 mb-6">{confirmModal.message}</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition-colors"
              >
                {t('cancel')}
              </button>
              <button 
                onClick={confirmModal.onConfirm}
                className={`flex-1 px-4 py-2 rounded-xl text-white font-medium transition-colors ${
                  confirmModal.type === 'danger' ? 'bg-red-500 hover:bg-red-600' : 'bg-amber-500 hover:bg-amber-600'
                }`}
              >
                {confirmModal.type === 'danger' ? t('delete') : t('confirm')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
