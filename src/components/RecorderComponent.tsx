import { useState, useRef, useEffect } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Mic, Square, Save, Loader2, AlertCircle, Trash2, Monitor, Settings2, FileText, Tag as TagIcon, X, Upload } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../lib/i18n';

export default function RecorderComponent({ 
  onSave,
  onCancel,
  onTranscriptionUpdate,
  language = 'af-ZA'
}: { 
  onSave: (blob: Blob, title: string, transcription: string, participants: string, participantEmails: string) => void,
  onCancel: () => void,
  onTranscriptionUpdate: (text: string) => void,
  language?: string
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const { t } = useTranslation();
  
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState('');
  const [participantEmails, setParticipantEmails] = useState('');
  
  const mediaRecorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const chunksRef = useRef([]);
  const waveformRef = useRef(null);
  const wavesurferRef = useRef(null);
  const timerRef = useRef(null);
  const streamsRef = useRef([]);
  const fileInputRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    if (waveformRef.current && !wavesurferRef.current) {
      wavesurferRef.current = WaveSurfer.create({
        container: waveformRef.current,
        waveColor: '#4A4A4A', // multitel-gray
        progressColor: '#FF6321', // multitel-orange
        cursorColor: 'transparent',
        barWidth: 2,
        barGap: 3,
        height: 100,
        normalize: true,
      });
    }

    return () => {
      if (wavesurferRef.current) {
        wavesurferRef.current.destroy();
        wavesurferRef.current = null;
      }
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close();
    };
  }, []);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
      alert('Slegs oudio- of videolêers word ondersteun.');
      return;
    }

    if (!title) {
      setTitle(file.name.split('.')[0]);
    }

    setAudioBlob(file);
    if (wavesurferRef.current) {
      wavesurferRef.current.loadBlob(file);
    }
    
    // Get duration from audio/video element if possible
    const media = document.createElement(file.type.startsWith('audio/') ? 'audio' : 'video');
    media.src = URL.createObjectURL(file);
    media.onloadedmetadata = () => {
      setDuration(Math.round(media.duration));
      URL.revokeObjectURL(media.src);
    };
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const startRecording = async () => {
    console.log('startRecording called');
    try {
      console.log('Requesting microphone access...');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log('Microphone access granted');
      streamsRef.current = [stream];

      // Speech Recognition
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        console.error('SpeechRecognition not supported');
        alert('Speech recognition is not supported in this browser.');
        return;
      }
      console.log('Initializing SpeechRecognition...');
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language;
      
      recognition.onresult = (event: any) => {
        console.log('Speech recognition result received', event);
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript + ' ';
          }
        }
        if (finalTranscript.trim()) {
          console.log('Final transcript:', finalTranscript.trim());
          // Clean the text: remove leading symbols, capitalize first letter
          let cleanedText = finalTranscript.trim()
            .replace(/^[^a-zA-Z0-9]+/, '') 
            .replace(/^[a-z]/, (match) => match.toUpperCase());

          setTranscription(prev => {
            const trimmedPrev = prev.trim();
            if (trimmedPrev && !trimmedPrev.endsWith('.') && !trimmedPrev.endsWith('?') && !trimmedPrev.endsWith('!')) {
                return trimmedPrev + ' ' + cleanedText;
            }
            return trimmedPrev ? trimmedPrev + ' ' + cleanedText : cleanedText;
          });
          onTranscriptionUpdate(cleanedText);
        }
      };
      recognition.onerror = (event: any) => {
        console.error('Recognition error:', event.error);
        if (event.error === 'not-allowed') {
          alert('Microphone access denied for speech recognition. Please check browser permissions.');
        } else if (event.error === 'no-speech') {
          console.warn('No speech detected.');
        } else {
          alert('Transcription error: ' + event.error);
        }
      };
      recognition.onstart = () => {
        console.log('Recognition started');
      };
      recognition.onend = () => {
        console.log('Recognition ended');
      };
      console.log('Starting SpeechRecognition...');
      try {
        recognition.start();
      } catch (err) {
        console.error('Error calling recognition.start():', err);
      }
      recognitionRef.current = recognition;

      console.log('Initializing MediaRecorder...');
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped');
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        if (wavesurferRef.current) {
          wavesurferRef.current.loadBlob(blob);
        }
        stream.getTracks().forEach(track => track.stop());
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
      };

      console.log('Starting MediaRecorder...');
      mediaRecorder.start(1000);
      
      // Setup Volume Meter
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;
        setVolumeLevel(average);
        
        animationFrameRef.current = requestAnimationFrame(updateVolume);
      };
      
      updateVolume();

      setIsRecording(true);
      setDuration(0);
      timerRef.current = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);

    } catch (err: any) {
      console.error('Error starting recording:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert('Microphone access denied. Please allow microphone permissions in your browser settings.');
      } else {
        alert('Could not start recording: ' + (err.message || 'Unknown error'));
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setVolumeLevel(0);
    if (timerRef.current) clearInterval(timerRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (audioContextRef.current) audioContextRef.current.close();
    
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const discardRecording = () => {
    setAudioBlob(null);
    setDuration(0);
    if (wavesurferRef.current) {
      wavesurferRef.current.empty();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getQualityColor = (level: number) => {
    if (level < 5) return 'bg-slate-300'; // No sound
    if (level < 15) return 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'; // Poor (too quiet)
    if (level < 30) return 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.6)]'; // Fair
    if (level < 70) return 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'; // Good
    if (level < 90) return 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.6)]'; // Fair (loud)
    return 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'; // Poor (clipping)
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-2">{t('meeting_title_label')}</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('meeting_title_placeholder')}
          className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none mb-4"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">{t('participants_label')}</label>
          <input
            type="text"
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            placeholder={t('participants_placeholder')}
            className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">{t('participant_emails_label')}</label>
          <input
            type="text"
            value={participantEmails}
            onChange={(e) => setParticipantEmails(e.target.value)}
            placeholder={t('participant_emails_placeholder')}
            className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-multitel-orange focus:outline-none"
          />
        </div>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="audio/*,video/*"
        className="hidden"
      />

      <div 
        className={cn(
          "flex flex-col items-center justify-center py-12 bg-slate-50 rounded-xl border-2 border-dashed transition-all",
          isDragging ? "bg-multitel-orange/5 border-multitel-orange scale-[1.02]" : "border-slate-200",
          !audioBlob && !isRecording && "cursor-pointer hover:bg-slate-100/50"
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isRecording && !audioBlob && fileInputRef.current?.click()}
      >
        {!audioBlob && !isRecording ? (
          <div className="text-center">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-100">
              <Upload className="w-8 h-8 text-slate-400" />
            </div>
            <p className="text-slate-600 font-medium mb-1">{t('click_upload')}</p>
            <p className="text-slate-400 text-xs">{t('supported_formats')}</p>
            
            <div className="flex items-center gap-4 my-8">
              <div className="h-px bg-slate-200 flex-1 w-24" />
              <span className="text-xs text-slate-400 uppercase font-bold tracking-widest">of</span>
              <div className="h-px bg-slate-200 flex-1 w-24" />
            </div>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => {
                e.stopPropagation();
                startRecording();
              }}
              disabled={!title}
              className={cn(
                "px-8 py-3 rounded-full font-bold flex items-center gap-3 transition-all mx-auto",
                title 
                  ? "bg-multitel-orange text-white shadow-lg shadow-multitel-orange/30 hover:bg-multitel-orange/90" 
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              )}
            >
              <Mic className="w-5 h-5" />
              {t('start_recording')}
            </motion.button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4 mb-8">
              <div className="text-4xl font-mono font-bold text-slate-900">
                {formatTime(duration)}
              </div>
              {isRecording && (
                <div className="flex flex-col items-center gap-1">
                  <div className={cn(
                    "w-3 h-3 rounded-full transition-all duration-200",
                    getQualityColor(volumeLevel)
                  )} />
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1">
                    <span className="text-slate-400">Quality:</span>
                    {volumeLevel < 5 ? 'Silent' : 
                     volumeLevel < 15 ? 'Poor' : 
                     volumeLevel < 30 ? 'Fair' : 
                     volumeLevel < 70 ? 'Good' : 
                     volumeLevel < 90 ? 'Fair' : 'Poor'}
                  </span>
                </div>
              )}
            </div>
            
            <div ref={waveformRef} className="w-full max-w-lg h-24 mb-8" />

            <div className="flex gap-4">
              {isRecording && (
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    stopRecording();
                  }}
                  className="w-16 h-16 rounded-full bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 shadow-lg"
                >
                  <Square className="w-6 h-6 fill-current" />
                </motion.button>
              )}

              {audioBlob && !isProcessing && (
                <div className="flex gap-4">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      discardRecording();
                    }}
                    className="px-6 py-3 rounded-xl border border-slate-200 font-medium text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    {t('discard')}
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSave(audioBlob, title, transcription, participants, participantEmails);
                    }}
                    className="px-6 py-3 rounded-xl bg-multitel-orange text-white font-medium hover:bg-multitel-orange/90 shadow-lg shadow-multitel-orange/20 flex items-center gap-2"
                  >
                    <Save className="w-5 h-5" />
                    {t('save_transcribe')}
                  </motion.button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
