import React, { useState, useMemo, useEffect } from 'react';
import { getReadingForDay, formatReadingRef } from './constants';
import { ActiveTab, DailyReading } from './types';
import BibleReading from './components/BibleReading';
import FaithDiary from './components/FaithDiary';
import EvangelismMission from './components/EvangelismMission';
import { useLanguage } from './i18n';
import Spinner from './components/common/Spinner';
import Login from './components/Login';
import ProfileModal from './components/ProfileModal';
import { getCurrentUser, loginUser, logoutUser, getUserProgress, saveUserProgress } from './services/userService';

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }

  interface Window {
    aistudio?: AIStudio;
  }
}

const App: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<ActiveTab>('reading');
  const [passage, setPassage] = useState<string>('');
  const [apiKeySelected, setApiKeySelected] = useState(false);
  const [isCheckingApiKey, setIsCheckingApiKey] = useState(true);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [currentProgressDay, setCurrentProgressDay] = useState<number>(1);

  useEffect(() => {
    const checkApiKey = async () => {
        setIsCheckingApiKey(true);
        // Check for existing user session
        const user = getCurrentUser();
        if (user) {
          setCurrentUser(user);
          const progress = getUserProgress(user);
          setCurrentProgressDay(progress + 1); // Start at next day
        }

        if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
            setApiKeySelected(true);
        }
        setIsCheckingApiKey(false);
    };
    checkApiKey();
  }, []);

  const handleSelectApiKey = async () => {
      if (window.aistudio) {
          await window.aistudio.openSelectKey();
          // Assume key selection is successful and re-render the app
          setApiKeySelected(true);
      }
  };
  
  const handleLogin = (username: string) => {
    loginUser(username);
    setCurrentUser(username);
    const progress = getUserProgress(username);
    setCurrentProgressDay(progress + 1);
  };

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    setIsProfileOpen(false);
    // Optional: reload to clear states
    window.location.reload();
  };

  const handleDayComplete = () => {
     if (currentUser) {
         const newDay = currentProgressDay; // Current day is now completed
         saveUserProgress(currentUser, newDay);
         setCurrentProgressDay(newDay + 1);
         // Scroll to top to show new reading clearly
         window.scrollTo({ top: 0, behavior: 'smooth' });
     }
  };

  const dailyReading: DailyReading = useMemo(() => {
      return getReadingForDay(currentProgressDay, language);
  }, [currentProgressDay, language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t('appName');
  }, [language, t]);

  const todayDateString = new Date().toLocaleDateString(language === 'ko' ? 'ko-KR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
  
  const readingRef = formatReadingRef(dailyReading, language);
  
  // Note: The syncService automatically prefixes this key with the current user
  // We use currentProgressDay for storage key instead of date to keep diary aligned with reading progress
  const storageKey = `Day-${currentProgressDay}`; 

  const NavButton = ({ tab, label }: { tab: ActiveTab; label: string }) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={`flex-1 py-3 px-2 text-sm md:text-base font-semibold transition-colors duration-300 rounded-t-lg ${
        activeTab === tab 
          ? 'bg-slate-800 text-sky-400' 
          : 'bg-sky-800 text-sky-200 hover:bg-sky-700'
      }`}
    >
      {label}
    </button>
  );

  const LanguageButton = ({ lang, label }: { lang: 'ko' | 'en', label: string }) => (
    <button
      onClick={() => setLanguage(lang)}
      className={`px-3 py-1 text-xs rounded-md transition-colors ${
        language === lang ? 'bg-sky-200 text-sky-800 font-bold' : 'bg-transparent text-sky-200 hover:bg-sky-700'
      }`}
    >
      {label}
    </button>
  );

  if (isCheckingApiKey) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <Spinner message={t('loading')} />
      </div>
    );
  }

  if (!apiKeySelected) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-center text-slate-300 p-4">
        <div className="max-w-md">
            <h1 className="text-3xl font-bold text-white mb-4">{t('apiKeyRequiredTitle')}</h1>
            <p className="mb-6">{t('apiKeyRequiredMessage')}</p>
            <button
                onClick={handleSelectApiKey}
                className="w-full px-6 py-3 bg-sky-600 text-white font-semibold rounded-lg hover:bg-sky-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-sky-500"
            >
                {t('selectApiKeyButton')}
            </button>
            <p className="text-xs text-slate-500 mt-4" dangerouslySetInnerHTML={{ __html: t('billingInfoLink') }} />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-900 font-sans text-slate-300">
      <header className="bg-sky-800 text-white shadow-lg sticky top-0 z-10">
        <div className="container mx-auto px-4 pt-4 pb-2 text-center relative">
          <div className="absolute top-3 left-4 flex items-center space-x-2">
            <span className="font-bold text-white tracking-widest text-sm uppercase hidden md:inline">Live in Wonder</span>
          </div>
          <div className="absolute top-3 right-4 flex items-center space-x-3">
             <div className="flex space-x-1 border border-sky-600 rounded-lg p-0.5 mr-2">
                <LanguageButton lang="ko" label={t('korean')} />
                <LanguageButton lang="en" label={t('english')} />
             </div>
             <button 
                onClick={() => setIsProfileOpen(true)}
                className="flex items-center space-x-1 text-sky-200 hover:text-white transition-colors"
                title={t('profileTitle')}
             >
                 <span className="text-sm font-semibold hidden md:inline">{currentUser}</span>
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                 </svg>
             </button>
          </div>
          
          <p className="text-sm md:text-base text-sky-200 mt-6 md:mt-0">{t('headerSubtitle')}</p>
          <h1 className="text-4xl md:text-5xl font-bold mt-1 tracking-wider">{t('headerTitle')}</h1>
          <p className="mt-4 text-sky-200">
             {t('day', { day: currentProgressDay })} ({todayDateString})
          </p>
          <p className="mt-1 font-semibold text-lg">{t('todaysWord')}: {readingRef}</p>
        </div>
        <nav className="container mx-auto px-2 md:px-4 flex justify-around mt-4">
          <NavButton tab="reading" label={t('navReading')} />
          <NavButton tab="diary" label={t('navDiary')} />
          <NavButton tab="mission" label={t('navMission')} />
        </nav>
      </header>

      <main className="container mx-auto p-4 md:p-6">
        {activeTab === 'reading' && (
            <BibleReading 
                reading={dailyReading} 
                onPassageLoaded={setPassage} 
                day={currentProgressDay}
                onComplete={handleDayComplete}
            />
        )}
        {activeTab === 'diary' && <FaithDiary storageKey={`diary-${storageKey}`} />}
        {activeTab === 'mission' && (passage ? <EvangelismMission passage={passage} storageKey={`mission-${storageKey}`}/> : <div className="text-center p-8 bg-slate-800 rounded-lg">{t('readingFirst')}</div>) }
      </main>

      <footer className="text-center py-6 text-slate-400">
        <p>{t('footer', { year: new Date().getFullYear() })}</p>
      </footer>

      {isProfileOpen && (
        <ProfileModal 
            username={currentUser} 
            onClose={() => setIsProfileOpen(false)} 
            onLogout={handleLogout} 
        />
      )}
    </div>
  );
};

export default App;