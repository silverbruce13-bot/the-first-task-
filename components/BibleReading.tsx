import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { DailyReading, ArchivedReading } from '../types';
import { generateComprehensiveReadingContent, generateContextImage, explainPassageSelection } from '../services/geminiService';
import { readingPlan, getFullSchedule, formatReadingRef } from '../constants';
import { getMeditationStatus, saveMeditationStatus, MeditationRecord, MeditationStatus, getArchivedReadings, saveArchivedReading } from '../services/syncService';
import Card from './common/Card';
import Spinner from './common/Spinner';
import MusicRecommendation from './MusicRecommendation';
import PrayerTraining from './PrayerTraining';
import SermonOutline from './SermonOutline';
import BibleChat from './BibleChat';
import StoryKeywords from './StoryKeywords';
import ArchivedReadingModal from './ArchivedReadingModal';
import ExplanationModal from './ExplanationModal';
import { useLanguage } from '../i18n';

interface BibleReadingProps {
  reading: DailyReading;
  onPassageLoaded: (passage: string) => void;
  day: number;
  onComplete: () => void;
}

interface CachedReadingData {
  passage: string;
  preReadingQuestions: string[];
  meditationGuide: string;
  context: string;
  intention: string;
  imagePrompt: string;
  summary: string;
  contextImageUrl: string | null;
}

const BibleReading: React.FC<BibleReadingProps> = ({ reading, onPassageLoaded, day, onComplete }) => {
  const { language, t } = useLanguage();
  const [passage, setPassage] = useState<string>('');
  const [preReadingQuestions, setPreReadingQuestions] = useState<string[]>([]);
  const [passageIntention, setPassageIntention] = useState<string>('');
  const [meditationGuide, setMeditationGuide] = useState<string>('');
  const [passageContext, setPassageContext] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [contextImageUrl, setContextImageUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isImageLoading, setIsImageLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isPassageCopied, setIsPassageCopied] = useState<boolean>(false);
  const [isTocVisible, setIsTocVisible] = useState(false);
  const [meditationStatus, setMeditationStatus] = useState<MeditationRecord>({});
  const [isSaving, setIsSaving] = useState(false);
  const [archivedReadings, setArchivedReadings] = useState<Record<number, ArchivedReading>>({});
  const [viewingArchivedDay, setViewingArchivedDay] = useState<number | null>(null);
  const [isDayCompleted, setIsDayCompleted] = useState(false);
  
  const passageContainerRef = useRef<HTMLDivElement>(null);
  const [selectionPopover, setSelectionPopover] = useState({ visible: false, x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState('');
  const [selectionRange, setSelectionRange] = useState<Range | null>(null);
  const [explanationModal, setExplanationModal] = useState({
    isOpen: false,
    isLoading: false,
    error: null as string | null,
    content: '',
  });

  const fullSchedule = useMemo(() => getFullSchedule(language), [language]);

  useEffect(() => {
    const fetchInitialData = async () => {
        try {
            const [status, archives] = await Promise.all([
                getMeditationStatus(),
                getArchivedReadings()
            ]);
            setMeditationStatus(status);
            setArchivedReadings(archives);
            // Check if current day is already in archives
            if (archives[day]) {
                setIsDayCompleted(true);
            } else {
                setIsDayCompleted(false);
            }
        } catch (error) {
            console.error("Failed to fetch initial data:", error);
        }
    };
    fetchInitialData();
  }, [day]);

  // Reset completion state when day changes
  useEffect(() => {
     setIsDayCompleted(!!archivedReadings[day]);
  }, [day, archivedReadings]);

  const totalDays = useMemo(() => Math.ceil(readingPlan.length / 2), []);
  const currentDay = day;

  const handleStatusChange = async (targetDay: number, status: MeditationStatus) => {
    const newStatus = { ...meditationStatus };
    if (newStatus[targetDay] === status) {
      delete newStatus[targetDay];
    } else {
      newStatus[targetDay] = status;
    }
    setMeditationStatus(newStatus);

    try {
        await saveMeditationStatus(newStatus);
    } catch (error) {
        console.error("Failed to save meditation status:", error);
    }
  };

  const handleCompleteReading = async () => {
    if (!passage || !meditationGuide) return;
    setIsSaving(true);
    
    const readingReference = `${reading[0].book} ${reading[0].chapter}-${reading[1].chapter}`;

    const dataToArchive: ArchivedReading = {
        day: currentDay,
        dateSaved: new Date().toISOString(),
        readingReference,
        passage,
        meditationGuide,
        context: passageContext,
        intention: passageIntention,
        contextImageUrl,
    };

    try {
        await saveArchivedReading(currentDay, dataToArchive);
        setArchivedReadings(prev => ({...prev, [currentDay]: dataToArchive}));
        // Automatically mark as 'good'
        if (meditationStatus[currentDay] !== 'good') {
            handleStatusChange(currentDay, 'good');
        }
        setIsDayCompleted(true);
    } catch (error) {
        console.error("Failed to save archived reading:", error);
    } finally {
        setTimeout(() => setIsSaving(false), 1000);
    }
  };

  const handleProceedToNextDay = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onComplete();
  };

  const formatText = (text: string) => {
    return text.split('\n').map((line, index) => {
      if (line.match(/^\d+\./) || line.match(/^\d+:/) || line.match(/^\d+\s/)) {
        return <p key={index} className="mb-2"><span className="font-semibold text-sky-400 mr-2">{line.split(' ')[0]}</span>{line.substring(line.indexOf(' ') + 1)}</p>;
      }
      if(line.startsWith('**') && line.endsWith('**')) {
        return <h3 key={index} className="text-xl font-bold text-slate-200 mt-4 mb-2">{line.replace(/\*\*/g, '')}</h3>
      }
      return <p key={index} className="mb-2">{line}</p>;
    });
  };

  const formatQuestionText = (text: string) => {
    // Looks for a pattern where text ends with parentheses, e.g. "Question? (Answer)"
    const match = text.match(/(.*)(\(.*\))$/);
    if (match && match.length >= 3) {
      return (
        <>
          {match[1]}
          <span className="text-sky-400 font-semibold ml-1">{match[2]}</span>
        </>
      );
    }
    return text;
  };

  const handleCopy = (textToCopy: string, setCopiedState: React.Dispatch<React.SetStateAction<boolean>>) => {
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy)
      .then(() => {
        setCopiedState(true);
        setTimeout(() => setCopiedState(false), 2000);
      })
      .catch(err => {
        console.error('Clipboard copy failed:', err);
        alert(t('copyFailed'));
      });
  };

  const handleMouseUp = () => {
    if (!passageContainerRef.current) return;
    const container = passageContainerRef.current;
    const selection = window.getSelection();
    
    if (selection && selection.toString().trim().length > 5 && selection.rangeCount > 0 && selection.anchorNode && container.contains(selection.anchorNode)) {
      const selected = selection.toString().trim();
      setSelectedText(selected);
      const range = selection.getRangeAt(0);
      setSelectionRange(range);
      const rect = range.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      
      setSelectionPopover({
        visible: true,
        x: rect.left - containerRect.left + rect.width / 2,
        y: rect.top - containerRect.top + container.scrollTop,
      });
    } else {
      setSelectionPopover({ visible: false, x: 0, y: 0 });
      setSelectionRange(null);
    }
  };

  useEffect(() => {
    const container = passageContainerRef.current;
    const handleScroll = () => {
        if (selectionRange && container) {
            const rect = selectionRange.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            const isVisible = rect.top < containerRect.bottom && rect.bottom > containerRect.top;

            if (isVisible) {
                setSelectionPopover({
                    visible: true,
                    x: rect.left - containerRect.left + rect.width / 2,
                    y: rect.top - containerRect.top + container.scrollTop,
                });
            } else {
                setSelectionPopover(p => ({ ...p, visible: false }));
            }
        }
    };

    if (container) {
        container.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('scroll', handleScroll, { passive: true });
    }
    return () => {
        if (container) {
            container.removeEventListener('scroll', handleScroll);
            window.removeEventListener('scroll', handleScroll);
        }
    };
  }, [selectionRange]);


  const handleExplainClick = async () => {
    if (!selectedText) return;

    setSelectionPopover({ visible: false, x: 0, y: 0 });
    setSelectionRange(null);
    setExplanationModal({ isOpen: true, isLoading: true, error: null, content: '' });

    try {
        const result = await explainPassageSelection(selectedText, passage, language);
        setExplanationModal({ isOpen: true, isLoading: false, error: null, content: result });
    } catch (err) {
        console.error(err);
        setExplanationModal({ 
            isOpen: true, 
            isLoading: false, 
            error: t('explanationApiError'), 
            content: '' 
        });
    }
  };

  const closeExplanationModal = () => {
    setExplanationModal({ isOpen: false, isLoading: false, error: null, content: '' });
    setSelectedText('');
    setSelectionRange(null);
  };

  const fetchContent = useCallback(async () => {
    if (!reading || reading.length < 2) return;

    // Use reading reference for cache key to ensure 1:1 mapping with title.
    const readingRefKey = formatReadingRef(reading, language).replace(/\s+/g, '').replace(/[^a-zA-Z0-9가-힣]/g, '');
    // Bumping cache key to v6 to include summary
    const cacheKey = `reading-content-v6-${readingRefKey}`;

    // Helper to fetch image and update state
    const fetchImageAndUpdateState = async (prompt: string, fallback: string) => {
      setIsImageLoading(true);
      try {
        const imageUrl = await generateContextImage({
          initialPrompt: prompt,
          fallbackContext: fallback,
          language: language,
        });
        setContextImageUrl(imageUrl);
      } catch (e) {
        console.error("Failed to generate context image:", e);
        // Silently fail, or show a placeholder/error for the image
      } finally {
        setIsImageLoading(false);
      }
    };

    // 1. Try to load text content from cache
    try {
      const cachedItem = window.localStorage.getItem(cacheKey);
      if (cachedItem) {
        const cachedData: CachedReadingData = JSON.parse(cachedItem);
        setPassage(cachedData.passage);
        onPassageLoaded(cachedData.passage);
        setPreReadingQuestions(cachedData.preReadingQuestions || []);
        setMeditationGuide(cachedData.meditationGuide);
        setPassageContext(cachedData.context);
        setPassageIntention(cachedData.intention);
        setSummary(cachedData.summary || '');
        setIsLoading(false);

        // After loading text, fetch the image
        if (cachedData.imagePrompt) {
          fetchImageAndUpdateState(cachedData.imagePrompt, cachedData.intention);
        } else {
          setIsImageLoading(false);
        }
        return;
      }
    } catch (e) {
      console.error("Failed to read from cache", e);
      // If cache is corrupted, remove it and proceed to fetch from API
      window.localStorage.removeItem(cacheKey);
    }

    // 2. If no cache, fetch everything from API
    setIsLoading(true);
    setError(null);
    setContextImageUrl(null);

    try {
      // Updated: Pass the full reading object to handle complex references (e.g. Gal 6 & Eph 1)
      const comprehensiveData = await generateComprehensiveReadingContent(reading, language);

      if (!comprehensiveData) {
        throw new Error("Failed to get data from API.");
      }
      
      // Update state with new text data
      setPassage(comprehensiveData.passage);
      onPassageLoaded(comprehensiveData.passage);
      setPreReadingQuestions(comprehensiveData.preReadingQuestions || []);
      setMeditationGuide(comprehensiveData.meditationGuide);
      setPassageContext(comprehensiveData.context);
      setPassageIntention(comprehensiveData.intention);
      setSummary(comprehensiveData.summary);
      setIsLoading(false);

      // Fetch the image
      if (comprehensiveData.imagePrompt) {
        fetchImageAndUpdateState(comprehensiveData.imagePrompt, comprehensiveData.intention);
      } else {
        setIsImageLoading(false);
      }
      
      // 3. Cache the new text data (WITHOUT the image)
      const dataToCache: CachedReadingData = {
        ...comprehensiveData,
        contextImageUrl: null, // Explicitly exclude image from cache
      };
      
      try {
        window.localStorage.setItem(cacheKey, JSON.stringify(dataToCache));
      } catch (storageError: any) {
        console.error("Could not write to localStorage:", storageError);
        if (storageError?.name === 'QuotaExceededError') {
             console.warn("LocalStorage quota exceeded. Caching is disabled for this session.");
        }
      }

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : JSON.stringify(err);
      if (errorMessage.includes("429") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
          setError(t('apiQuotaExceeded'));
      } else {
          setError(t('contentError'));
      }
      console.error(err);
      setIsLoading(false);
      setIsImageLoading(false);
    }
  }, [reading, onPassageLoaded, language, t]);

  useEffect(() => {
    fetchContent();
  }, [fetchContent]);
  
  const readingPlanInfoParts = t('readingPlanInfo').split(/\{(\w+)\}/);

  return (
    <div className="space-y-6">
       <Card>
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold text-slate-100">{t('readingPlanTitle')}</h2>
          <button
            onClick={() => setIsTocVisible(!isTocVisible)}
            className="flex items-center px-3 py-1 text-sm bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-sky-500"
          >
            {isTocVisible ? (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                </svg>
                <span>{t('hideButton')}</span>
              </>
            ) : (
               <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
                <span>{t('showAllButton')}</span>
              </>
            )}
          </button>
        </div>
        {isTocVisible && (
          <div className="mt-4 border-t border-slate-700 pt-4">
              <p className="text-sm text-slate-400 mb-2">
                {readingPlanInfoParts.map((part, i) => {
                    if (part === 'totalDays') return <strong key={i} className="text-sky-400">{totalDays}</strong>;
                    if (part === 'currentDay') return <strong key={i} className="text-sky-400">{currentDay}</strong>;
                    return <span key={i}>{part}</span>
                })}
              </p>
              <div className="text-sm text-slate-400 mb-3 p-2 bg-slate-900 rounded-md border border-slate-700">
                <strong>{t('meditationRecordGuide')}</strong> {t('meditationRecordInstruction')}
                <br />
                <span className="font-semibold text-green-400">{t('meditationGood').split(': ')[0]}:</span> {t('meditationGood').split(': ')[1]},{' '}
                <span className="font-semibold text-amber-400">{t('meditationOk').split(': ')[0]}:</span> {t('meditationOk').split(': ')[1]},{' '}
                <span className="font-semibold text-red-400">{t('meditationBad').split(': ')[0]}:</span> {t('meditationBad').split(': ')[1]}
              </div>
              <div className="max-h-60 overflow-y-auto pr-2">
                <ul className="space-y-1">
                  {fullSchedule.map(item => {
                    const status = meditationStatus[item.day];
                    const isArchived = !!archivedReadings[item.day];
                    
                    const liClasses = ['p-2 rounded-md transition-all text-sm flex justify-between items-center'];

                    if (status === 'good') liClasses.push('bg-green-500/10 text-green-400');
                    else if (status === 'ok') liClasses.push('bg-amber-500/10 text-amber-400');
                    else if (status === 'bad') liClasses.push('bg-red-500/10 text-red-400');
                    else if (item.day === currentDay) liClasses.push('bg-sky-500/10 text-sky-400 font-bold');
                    else liClasses.push('text-slate-300');
                    
                    if(item.day === currentDay) liClasses.push('ring-2 ring-sky-400');

                    return (
                        <li key={item.day} className={liClasses.join(' ')}>
                            <div className="flex items-center flex-grow">
                                <span className="font-mono mr-3 text-slate-500 w-20 inline-block">{t('day', {day: item.day})}:</span>
                                <span>{item.reading}</span>
                                {isArchived && (
                                    <button
                                        onClick={() => setViewingArchivedDay(item.day)}
                                        className="ml-4 px-2 py-0.5 text-xs bg-slate-600 text-slate-300 rounded hover:bg-slate-500 transition-colors focus:outline-none focus:ring-1 focus:ring-sky-500"
                                        title={t('reviewButton')}
                                    >
                                        {t('reviewButton')}
                                    </button>
                                )}
                            </div>
                        </li>
                    )
                  })}
                </ul>
              </div>
          </div>
        )}
      </Card>
      
      {/* Pre-reading Questions Card */}
      {!isLoading && preReadingQuestions.length > 0 && (
          <Card className="border border-sky-500/30 shadow-sky-500/10 shadow-lg">
              <div className="flex items-center mb-4">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-sky-400 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <h2 className="text-xl font-bold text-sky-100">{t('preReadingTitle')}</h2>
              </div>
              <p className="text-slate-400 mb-4 text-sm">{t('preReadingSubtitle')}</p>
              <ul className="space-y-3">
                  {preReadingQuestions.map((question, index) => (
                      <li key={index} className="flex items-start bg-slate-700/50 p-3 rounded-lg">
                          <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-sky-500/20 text-sky-400 text-xs font-bold mr-3 mt-0.5">
                              {index + 1}
                          </span>
                          <span className="text-slate-200 leading-relaxed">
                            {formatQuestionText(question)}
                          </span>
                      </li>
                  ))}
              </ul>
          </Card>
      )}

      <Card>
        <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-slate-100">{t('todaysPassage')}</h2>
            {!isLoading && passage && (
                <button
                onClick={() => handleCopy(passage, setIsPassageCopied)}
                className="flex items-center px-3 py-1 text-sm bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-sky-500"
                >
                {isPassageCopied ? (
                    <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    <span>{t('copied')}</span>
                    </>
                ) : (
                    <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12s-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.368a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z" />
                    </svg>
                    <span>{t('copyButton')}</span>
                    </>
                )}
                </button>
            )}
        </div>
        
        {!isLoading && summary && (
            <div className="mb-6 p-4 bg-indigo-900/30 border-l-4 border-indigo-400 rounded-r-lg">
                <h3 className="text-sm font-bold text-indigo-300 mb-2 flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {t('todaysSummary')}
                </h3>
                <p className="text-slate-300 leading-relaxed text-sm">
                    {summary}
                </p>
            </div>
        )}

        {isLoading ? <Spinner message={t('loadingPassage')} /> : error ? <p className="text-red-400 p-4 bg-red-500/10 rounded-lg">{error}</p> : (
          <div
            ref={passageContainerRef}
            onMouseUp={handleMouseUp}
            className="max-h-[50vh] overflow-y-auto p-4 bg-slate-900 rounded-lg text-slate-300 leading-loose relative"
          >
            {selectionPopover.visible && (
              <button
                onClick={handleExplainClick}
                className="absolute z-10 p-2 bg-sky-500 text-white rounded-full shadow-lg hover:bg-sky-400 transition-transform transform -translate-x-1/2 -translate-y-full animate-fade-in"
                style={{ left: `${selectionPopover.x}px`, top: `${selectionPopover.y}px` }}
                title={t('explainSelection')}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-3a1 1 0 00-.867.5 1 1 0 11-1.731-1A3 3 0 0113 8a3.001 3.001 0 01-2 2.83V11a1 1 0 11-2 0v-1a1 1 0 011-1 1 1 0 100-2zm0 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                </svg>
              </button>
            )}
            {formatText(passage)}
          </div>
        )}
      </Card>

      {!isLoading && passage && (
        <>
            <StoryKeywords passage={passage} />
            <BibleChat passage={passage} />
        </>
      )}

      <Card>
        <h2 className="text-2xl font-bold text-slate-100 mb-4 flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 inline-block mr-3 text-sky-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{t('lordsWill')}</span>
        </h2>
        {isLoading ? <Spinner message={t('analyzingIntent')} /> : error ? null : (
            <div className="text-slate-300 space-y-4 whitespace-pre-wrap leading-relaxed">
            {passageIntention}
            </div>
        )}
      </Card>

      <Card>
        <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-slate-100">{t('meditationGuide')}</h2>
            {!isLoading && meditationGuide && (
                <button
                onClick={() => handleCopy(meditationGuide, setIsCopied)}
                className="flex items-center px-3 py-1 text-sm bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-sky-500"
                >
                {isCopied ? (
                    <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    <span>{t('copied')}</span>
                    </>
                ) : (
                    <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12s-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.368a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z" />
                    </svg>
                    <span>{t('copyButton')}</span>
                    </>
                )}
                </button>
            )}
        </div>
        {isLoading ? <Spinner message={t('generatingGuide')} /> : error ? null : (
          <div className="text-slate-300 space-y-4 whitespace-pre-wrap leading-relaxed">
            {formatText(meditationGuide)}
          </div>
        )}
      </Card>
      <Card>
        <h2 className="text-2xl font-bold text-slate-100 mb-4 flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 inline-block mr-3 text-sky-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9V3m0 18a9 9 0 009-9m-9 9a9 9 0 00-9-9" />
            </svg>
            <span>{t('timeAndPlace')}</span>
        </h2>
        {isLoading ? <Spinner message={t('generatingBg')} /> : error ? null : (
          <div>
            {isImageLoading && (
                <div className="w-full bg-slate-700 rounded-lg h-64 mb-4 flex items-center justify-center">
                   <Spinner message={t('generatingBgImage')} />
                </div>
            )}
            {contextImageUrl && !isImageLoading && (
                <div className="mb-4 rounded-lg overflow-hidden shadow-lg">
                    <img src={contextImageUrl} alt={t('biblicalContextAlt')} className="w-full h-auto object-cover" />
                </div>
            )}
            <div className="text-slate-300 space-y-4 whitespace-pre-wrap leading-relaxed">
              {passageContext}
            </div>
          </div>
        )}
      </Card>

      {!isLoading && passage && !error && (
        <div className="my-6 text-center">
            {isDayCompleted ? (
                <div className="space-y-4">
                    <button
                        disabled={true}
                        className="w-full md:w-auto px-8 py-4 bg-slate-700 text-green-400 font-bold text-lg rounded-lg shadow-none flex items-center justify-center mx-auto cursor-default border border-green-500/30"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                           <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {t('meditationAlreadySaved')}
                    </button>
                    <button
                         onClick={handleProceedToNextDay}
                         className="w-full md:w-auto px-8 py-3 bg-sky-600 text-white font-bold text-base rounded-lg shadow-lg hover:bg-sky-700 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-sky-500 animate-fade-in"
                    >
                        {language === 'ko' ? `${currentDay + 1}일차로 이동하기` : `Go to Day ${currentDay + 1}`}
                    </button>
                </div>
            ) : (
                <button
                    onClick={handleCompleteReading}
                    disabled={isLoading || isSaving}
                    className="w-full md:w-auto px-8 py-4 bg-green-600 text-white font-bold text-lg rounded-lg shadow-lg hover:bg-green-700 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-800 focus:ring-green-500 disabled:bg-slate-600 disabled:cursor-not-allowed disabled:shadow-none flex items-center justify-center mx-auto"
                >
                    {isSaving ? (
                        <>
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            {t('meditationSaved')}
                        </>
                    ) : (
                        <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                            {t('completeMeditation')}
                        </>
                    )}
                </button>
            )}
        </div>
      )}


      {!isLoading && passage && (
        <>
            <MusicRecommendation 
                context={passage} 
                title={t('passageMusicTitle')} 
                id="passage-music-recommender"
            />
            <PrayerTraining passage={passage} />
            <SermonOutline passage={passage} />
        </>
      )}

      <ArchivedReadingModal
        reading={viewingArchivedDay ? archivedReadings[viewingArchivedDay] : null}
        onClose={() => setViewingArchivedDay(null)}
        formatText={formatText}
      />
      <ExplanationModal
        isOpen={explanationModal.isOpen}
        onClose={closeExplanationModal}
        isLoading={explanationModal.isLoading}
        error={explanationModal.error}
        selectedText={selectedText}
        explanation={explanationModal.content}
      />
    </div>
  );
};

export default BibleReading;