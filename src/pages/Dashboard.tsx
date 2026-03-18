import { useEffect, useState } from 'react';
import { getMeetings, type Meeting, searchMeetings } from '../services/db';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { 
  Mic, 
  Clock, 
  Calendar, 
  Search, 
  Upload, 
  RefreshCw, 
  Sparkles, 
  Send, 
  CheckCircle2, 
  AlertTriangle,
  TrendingUp,
  Users,
  ChevronRight,
  Plus,
  Mail
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../lib/i18n';
import { askMyMeetings, searchWeb, searchMaps, fastChat, thinkingChat } from '../services/gemini';
import ReactMarkdown from 'react-markdown';
import RecordingModal from '../components/RecordingModal';
import { Globe, MapPin, Zap, Search as SearchIcon, Loader2, Brain } from 'lucide-react';

export default function Dashboard() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRecordingModalOpen, setIsRecordingModalOpen] = useState(false);
  const [showAllMeetings, setShowAllMeetings] = useState(false);
  
  // AI State
  const [aiQuery, setAiQuery] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [isAskingAi, setIsAskingAi] = useState(false);
  const [aiMode, setAiMode] = useState('meeting');
  const [groundingSources, setGroundingSources] = useState([]);

  const { user } = useAuth();
  const { t, language: i18nLanguage } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    setLoading(true);
    try {
      const data = await getMeetings();
      setMeetings(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      loadMeetings();
      return;
    }
    setLoading(true);
    try {
      const results = await searchMeetings(searchQuery);
      setMeetings(results);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;

    setIsAskingAi(true);
    setAiAnswer('');
    setGroundingSources([]);
    
    try {
      if (aiMode === 'meeting') {
        const context = meetings
          .filter(m => m.transcript)
          .slice(0, 5)
          .map(m => ({
            title: m.title,
            transcript: m.transcript || '',
            date: m.date
          }));

        const answer = await askMyMeetings(aiQuery, context, i18nLanguage);
        setAiAnswer(answer);
      } else if (aiMode === 'web') {
        const result = await searchWeb(aiQuery, i18nLanguage);
        setAiAnswer(result.text);
        setGroundingSources(result.sources);
      } else if (aiMode === 'maps') {
        const result = await searchMaps(aiQuery);
        setAiAnswer(result.text);
        setGroundingSources(result.places);
      } else if (aiMode === 'fast') {
        const answer = await fastChat(aiQuery, '', i18nLanguage);
        setAiAnswer(answer);
      } else if (aiMode === 'thinking') {
        const context = meetings
          .filter(m => m.summary)
          .slice(0, 3)
          .map(m => `Meeting: ${m.title}\nSummary: ${m.summary}`)
          .join('\n\n');
        const answer = await thinkingChat(aiQuery, context, i18nLanguage);
        setAiAnswer(answer);
      }
    } catch (error) {
      console.error(error);
      setAiAnswer(t('ask_ai_error'));
    } finally {
      setIsAskingAi(false);
    }
  };

  const hour = new Date().getHours();
  const greeting = hour < 18 ? t('greeting_afternoon') : t('greeting_evening');

  // Stats
  const totalMinutes = Math.round(meetings.reduce((acc, m) => acc + m.duration, 0) / 60);
  const pendingActions = meetings.reduce((acc, m) => acc + (m.actionItems?.length || 0), 0);
  const avgProductivity = meetings.length > 0 
    ? Math.round(meetings.reduce((acc, m) => acc + (m.productivityScore || 0), 0) / meetings.length)
    : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Executive Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold text-zinc-900 tracking-tight">
            {greeting}, Theunis
          </h1>
          <p className="text-zinc-500 mt-1">
            {t('dashboard_summary', { actionCount: pendingActions, meetingCount: meetings.length })}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input 
              type="text" 
              placeholder={t('search_dashboard_placeholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 bg-white border border-zinc-200 rounded-lg text-sm focus:ring-2 focus:ring-multitel-orange/20 focus:border-multitel-orange outline-none w-64 transition-all"
            />
          </form>
          <button 
            onClick={() => setIsRecordingModalOpen(true)}
            className="flex items-center gap-2 bg-multitel-orange text-white px-4 py-2 rounded-lg font-medium hover:bg-multitel-orange/90 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {t('quick_action_record')}
          </button>
        </div>
      </header>

      {/* Stats Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-zinc-500 text-sm font-medium">{t('total_time')}</span>
            <Clock className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900">{totalMinutes}m</div>
          <div className="text-xs text-zinc-400 mt-1">{t('recorded_this_month')}</div>
        </div>
        <button 
          onClick={() => navigate('/files')}
          className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm text-left hover:border-multitel-orange/30 transition-all"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-zinc-500 text-sm font-medium">{t('dashboard_stats_action_items')}</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-zinc-900">{pendingActions}</div>
          <div className="text-xs text-zinc-400 mt-1">{t('dashboard_stats_requiring_attention')}</div>
        </button>
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-zinc-500 text-sm font-medium">{t('dashboard_stats_productivity')}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-zinc-900">{avgProductivity}%</div>
          <div className="text-xs text-zinc-400 mt-1">{t('dashboard_stats_avg_score')}</div>
        </div>
        <button 
          onClick={() => navigate('/archive')}
          className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm text-left hover:border-multitel-orange/30 transition-all"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-zinc-500 text-sm font-medium">{t('dashboard_stats_meetings')}</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-zinc-900">{meetings.length}</div>
          <div className="text-xs text-zinc-400 mt-1">{t('dashboard_stats_total_archived')}</div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content: Recent Meetings */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-zinc-900">{t('dashboard_recent_meetings')}</h2>
            <button 
              onClick={() => setShowAllMeetings(!showAllMeetings)}
              className="text-sm text-multitel-orange font-medium hover:underline"
            >
              {showAllMeetings ? t('dashboard_show_less') : t('dashboard_view_all')}
            </button>
          </div>

          <div className={cn(
            "bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden transition-all",
            showAllMeetings ? "max-h-[600px] overflow-y-auto" : ""
          )}>
            <div className="divide-y divide-zinc-100">
              {loading ? (
                <div className="p-12 text-center text-zinc-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                  {t('loading_meetings')}
                </div>
              ) : meetings.length === 0 ? (
                <div className="p-12 text-center text-zinc-400">
                  {t('dashboard_no_meetings_found')}
                </div>
              ) : (
                (showAllMeetings ? meetings : meetings.slice(0, 5)).map((meeting) => (
                  <Link 
                    key={meeting.id} 
                    to={`/meeting/${meeting.id}`}
                    className="flex items-center justify-between p-5 hover:bg-zinc-50 transition-colors group"
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center",
                        meeting.status === 'completed' ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
                      )}>
                        {meeting.status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : <RefreshCw className="w-5 h-5 animate-spin" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-zinc-900 group-hover:text-multitel-orange transition-colors">{meeting.title}</h3>
                          {meeting.isPublished && (
                            <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase tracking-wider">
                              <Globe className="w-2.5 h-2.5" />
                              {t('published_badge')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
                          <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {format(meeting.date, 'MMM d, yyyy')}</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {Math.floor(meeting.duration / 60)}m</span>
                          {meeting.client && <span className="bg-zinc-100 px-2 py-0.5 rounded text-zinc-600">{meeting.client}</span>}
                          {meeting.participantEmails && meeting.participantEmails.length > 0 && (
                            <span className="flex items-center gap-1 text-zinc-400">
                              <Mail className="w-3 h-3" /> {meeting.participantEmails.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {meeting.productivityScore && (
                        <div className="text-right hidden sm:block">
                          <div className="text-xs text-zinc-400 uppercase font-bold">{t('dashboard_score')}</div>
                          <div className="text-sm font-bold text-zinc-700">{meeting.productivityScore}%</div>
                        </div>
                      )}
                      <ChevronRight className="w-5 h-5 text-zinc-300 group-hover:text-zinc-500 transition-colors" />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* AI Assistant Section */}
          <div className="bg-zinc-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
              <Sparkles className="w-32 h-32" />
            </div>
            
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <h2 className="text-lg font-bold">{t('dashboard_ask_ai')}</h2>
                </div>
                <div className="flex bg-white/10 p-1 rounded-lg gap-1 backdrop-blur-sm">
                  <button
                    onClick={() => setAiMode('meeting')}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      aiMode === 'meeting' ? "bg-white text-zinc-900 shadow-sm" : "text-white/60 hover:text-white"
                    )}
                    title={t('ai_mode_meeting')}
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAiMode('web')}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      aiMode === 'web' ? "bg-white text-zinc-900 shadow-sm" : "text-white/60 hover:text-white"
                    )}
                    title={t('ai_mode_web')}
                  >
                    <Globe className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAiMode('maps')}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      aiMode === 'maps' ? "bg-white text-zinc-900 shadow-sm" : "text-white/60 hover:text-white"
                    )}
                    title={t('ai_mode_maps')}
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAiMode('fast')}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      aiMode === 'fast' ? "bg-white text-zinc-900 shadow-sm" : "text-white/60 hover:text-white"
                    )}
                    title={t('ai_mode_fast')}
                  >
                    <Zap className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setAiMode('thinking')}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      aiMode === 'thinking' ? "bg-white text-zinc-900 shadow-sm" : "text-white/60 hover:text-white"
                    )}
                    title={t('ai_mode_thinking')}
                  >
                    <Brain className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleAskAi} className="relative">
                <input
                  type="text"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder={
                    aiMode === 'meeting' ? t('dashboard_ask_ai_meeting_placeholder') :
                    aiMode === 'web' ? t('dashboard_ask_ai_web_placeholder') :
                    aiMode === 'maps' ? t('dashboard_ask_ai_maps_placeholder') :
                    aiMode === 'thinking' ? t('dashboard_ask_ai_thinking_placeholder') :
                    t('dashboard_ask_ai_fast_placeholder')
                  }
                  className="w-full pl-4 pr-12 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-multitel-orange/50 backdrop-blur-sm"
                />
                <button 
                  type="submit" 
                  disabled={isAskingAi || !aiQuery.trim()}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-multitel-orange text-white rounded-lg hover:bg-multitel-orange/90 disabled:opacity-50 transition-colors"
                >
                  {isAskingAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>

              {aiAnswer && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 bg-white/5 rounded-xl p-5 border border-white/10 backdrop-blur-sm"
                >
                  <div className="space-y-4">
                    <div className="prose prose-invert prose-sm max-w-none">
                      <ReactMarkdown>{aiAnswer}</ReactMarkdown>
                    </div>
                    {groundingSources.length > 0 && (
                      <div className="pt-4 border-t border-white/10">
                        <p className="text-[10px] font-bold text-white/40 mb-2 flex items-center gap-1 uppercase tracking-widest">
                          <SearchIcon className="w-3 h-3" />
                          {t('dashboard_sources_places')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {groundingSources.map((source, idx) => (
                            <a
                              key={idx}
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] bg-white/10 border border-white/10 px-2 py-1 rounded hover:bg-white/20 text-white/80 transition-colors flex items-center gap-1"
                            >
                              {source.title || 'Source'}
                              <Globe className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar: Action Items & Upcoming */}
        <div className="space-y-8">
          {/* Upcoming Meetings */}
          <section>
            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider mb-4 flex items-center justify-between">
              {t('dashboard_upcoming_meetings')}
              <Calendar className="w-4 h-4" />
            </h3>
            <div className="space-y-3">
              {[
                { title: 'Strategy Review', time: '14:00', date: t('dashboard_today'), attendees: 5 },
                { title: 'Client Onboarding', time: '10:30', date: t('dashboard_tomorrow'), attendees: 3 }
              ].map((meeting, idx) => (
                <div key={idx} className="bg-white p-4 rounded-xl border border-zinc-200 shadow-sm hover:border-indigo-200 transition-colors group">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">{meeting.time}</span>
                    <span className="text-xs text-zinc-400">{meeting.date}</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors">{meeting.title}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="flex -space-x-2">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className="w-5 h-5 rounded-full bg-zinc-200 border-2 border-white" />
                      ))}
                    </div>
                    <span className="text-[10px] text-zinc-400">+{meeting.attendees - 3} {t('dashboard_others')}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Pending Action Items */}
          <section>
            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider mb-4">{t('dashboard_pending_action_items')}</h3>
            <div className="space-y-3">
              {meetings.flatMap(m => m.actionItems || []).slice(0, 5).map((item, idx) => (
                <div key={idx} className="bg-white p-4 rounded-xl border border-zinc-200 shadow-sm hover:border-multitel-orange/30 transition-colors">
                  <p className="text-sm font-medium text-zinc-900">{item.task}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs text-zinc-500 flex items-center gap-1">
                      <Users className="w-3 h-3" /> {item.assignee}
                    </span>
                    <span className="text-xs font-bold text-multitel-orange">{item.dueDate}</span>
                  </div>
                </div>
              ))}
              {pendingActions === 0 && (
                <div className="text-center py-8 bg-zinc-50 rounded-xl border border-dashed border-zinc-200 text-zinc-400 text-sm">
                  {t('dashboard_no_pending_actions')}
                </div>
              )}
            </div>
          </section>

          {/* Quick Tools */}
          <section>
            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider mb-4">{t('dashboard_quick_tools')}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Link 
                to="/files"
                className="flex flex-col items-center justify-center p-4 bg-white border border-zinc-200 rounded-xl hover:border-multitel-orange/30 transition-all"
              >
                <Upload className="w-5 h-5 text-zinc-400 mb-2" />
                <span className="text-xs font-medium text-zinc-600">{t('dashboard_upload_audio')}</span>
              </Link>
              <button 
                onClick={() => setIsRecordingModalOpen(true)}
                className="flex flex-col items-center justify-center p-4 bg-white border border-zinc-200 rounded-xl hover:border-multitel-orange/30 transition-all"
              >
                <Mic className="w-5 h-5 text-multitel-orange mb-2" />
                <span className="text-xs font-medium text-zinc-600">{t('dashboard_live_record')}</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <RecordingModal 
        isOpen={isRecordingModalOpen} 
        onClose={() => setIsRecordingModalOpen(false)}
        onStart={(settings) => {
          setIsRecordingModalOpen(false);
          navigate('/record', { state: settings });
        }}
      />
    </div>
  );
}
