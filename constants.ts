import { Reading, DailyReading } from './types';
import { Language } from './i18n';

export const PAULINE_EPISTLES = [
  { book: { ko: '갈라디아서', en: 'Galatians' }, chapters: 6 },
  { book: { ko: '데살로니가전서', en: '1 Thessalonians' }, chapters: 5 },
  { book: { ko: '데살로니가후서', en: '2 Thessalonians' }, chapters: 3 },
  { book: { ko: '고린도전서', en: '1 Corinthians' }, chapters: 16 },
  { book: { ko: '고린도후서', en: '2 Corinthians' }, chapters: 13 },
  { book: { ko: '로마서', en: 'Romans' }, chapters: 16 },
  { book: { ko: '골로새서', en: 'Colossians' }, chapters: 4 },
  { book: { ko: '빌레몬서', en: 'Philemon' }, chapters: 1 },
  { book: { ko: '에베소서', en: 'Ephesians' }, chapters: 6 },
  { book: { ko: '빌립보서', en: 'Philippians' }, chapters: 4 },
  { book: { ko: '디모데전서', en: '1 Timothy' }, chapters: 6 },
  { book: { ko: '디도서', en: 'Titus' }, chapters: 3 },
  { book: { ko: '디모데후서', en: '2 Timothy' }, chapters: 4 },
];

type ReadingPlanItem = {
    book: { ko: string; en: string };
    chapter: number;
}

const generateReadingPlan = (): ReadingPlanItem[] => {
  const plan: ReadingPlanItem[] = [];
  PAULINE_EPISTLES.forEach(({ book, chapters }) => {
    for (let i = 1; i <= chapters; i++) {
      plan.push({ book, chapter: i });
    }
  });
  return plan;
};

export const readingPlan = generateReadingPlan();
const totalChapters = readingPlan.length;

// Retrieve reading for a specific day number (1-based index)
export const getReadingForDay = (day: number, language: Language): DailyReading => {
    // Ensure day is at least 1
    const safeDay = Math.max(1, day);
    // 0-based index for the plan array
    const startIndex = ((safeDay - 1) * 2) % totalChapters;
  
    const firstChapterItem = readingPlan[startIndex];
    const secondChapterItem = readingPlan[(startIndex + 1) % totalChapters];
  
    return [
      { book: firstChapterItem.book[language], chapter: firstChapterItem.chapter },
      { book: secondChapterItem.book[language], chapter: secondChapterItem.chapter },
    ];
};

export const getDailyReading = (date: Date, language: Language): DailyReading => {
  // Use UTC dates to calculate the difference in days regardless of local time or DST.
  // The schedule starts on July 27, 2024.
  const startYear = 2024;
  const startMonth = 6; // July (0-indexed)
  const startDay = 27;

  // Create UTC timestamps for start date and current date (ignoring time)
  // This is robust against daylight savings time shifts which can cause a day to be 23 or 25 hours long.
  const utcStart = Date.UTC(startYear, startMonth, startDay);
  const utcCurrent = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

  const oneDay = 1000 * 60 * 60 * 24;
  let dayOfSchedule = Math.floor((utcCurrent - utcStart) / oneDay);

  if (dayOfSchedule < 0) {
      dayOfSchedule = 0;
  }
  
  // Convert 0-based day index to 1-based day number for our helper
  return getReadingForDay(dayOfSchedule + 1, language);
};

export const formatReadingRef = (reading: DailyReading, language: Language): string => {
    const book1 = reading[0].book;
    const chapter1 = reading[0].chapter;
    const book2 = reading[1].book;
    const chapter2 = reading[1].chapter;

    if (book1 === book2) {
        return language === 'ko'
            ? `${book1} ${chapter1}-${chapter2}장`
            : `${book1} ${chapter1}-${chapter2}`;
    } else {
        return language === 'ko'
            ? `${book1} ${chapter1}장, ${book2} ${chapter2}장`
            : `${book1} ${chapter1}, ${book2} ${chapter2}`;
    }
};

export interface ScheduleItem {
  day: number;
  reading: string;
}

export const getFullSchedule = (language: Language): ScheduleItem[] => {
    const schedule: ScheduleItem[] = [];
    const totalDays = Math.ceil(readingPlan.length / 2);

    for (let dayIndex = 0; dayIndex < totalDays; dayIndex++) {
        const startIndex = dayIndex * 2;
        const firstChapter = readingPlan[startIndex];
        const secondChapter = readingPlan[startIndex + 1];

        let readingText: string;

        const firstBookName = firstChapter.book[language];

        if (!secondChapter) {
            readingText = language === 'ko' ? `${firstBookName} ${firstChapter.chapter}장` : `${firstBookName} ${firstChapter.chapter}`;
        } else {
            const secondBookName = secondChapter.book[language];
            if (firstBookName === secondBookName) {
                readingText = language === 'ko' 
                    ? `${firstBookName} ${firstChapter.chapter}-${secondChapter.chapter}장` 
                    : `${firstBookName} ${firstChapter.chapter}-${secondChapter.chapter}`;
            } else {
                const firstReading = language === 'ko' ? `${firstBookName} ${firstChapter.chapter}장` : `${firstBookName} ${firstChapter.chapter}`;
                const secondReading = language === 'ko' ? `${secondBookName} ${secondChapter.chapter}장` : `${secondBookName} ${secondChapter.chapter}`;
                readingText = `${firstReading} & ${secondReading}`;
            }
        }
        
        schedule.push({
            day: dayIndex + 1,
            reading: readingText,
        });
    }
    return schedule;
};