import { SavedDiaryEntry, SavedPlanEntry, ArchivedReading } from '../types';
import { getCurrentUser } from './userService';

// This is a mock service to simulate a backend for data synchronization.
// It uses localStorage for persistence in this demo, but in a real app,
// it would make network requests to a server.

const MOCK_LATENCY = 300;

const simulateNetworkRequest = <T>(data?: T): Promise<T | void> => {
  return new Promise(resolve => {
    setTimeout(() => {
      resolve(data);
    }, MOCK_LATENCY);
  });
};

const getUserKey = (key: string): string => {
  const user = getCurrentUser();
  if (!user) return key; // Should ideally ensure user is logged in
  return `${user}_${key}`;
};

// --- Diary Entries ---
export const getDiaryEntries = async (storageKey: string): Promise<SavedDiaryEntry[]> => {
  const key = getUserKey(storageKey);
  const data = window.localStorage.getItem(key);
  const entries = data ? JSON.parse(data) : [];
  return simulateNetworkRequest(entries) as Promise<SavedDiaryEntry[]>;
};

export const saveDiaryEntries = async (storageKey: string, entries: SavedDiaryEntry[]): Promise<void> => {
  const key = getUserKey(storageKey);
  window.localStorage.setItem(key, JSON.stringify(entries));
  return simulateNetworkRequest();
};

// --- Mission Plans ---
export const getMissionPlans = async (storageKey: string): Promise<SavedPlanEntry[]> => {
  const key = getUserKey(storageKey);
  const data = window.localStorage.getItem(key);
  const plans = data ? JSON.parse(data) : [];
  return simulateNetworkRequest(plans) as Promise<SavedPlanEntry[]>;
};

export const saveMissionPlans = async (storageKey: string, plans: SavedPlanEntry[]): Promise<void> => {
  const key = getUserKey(storageKey);
  window.localStorage.setItem(key, JSON.stringify(plans));
  return simulateNetworkRequest();
};

// --- Meditation Status ---
export type MeditationStatus = 'good' | 'ok' | 'bad';
export type MeditationRecord = Record<number, MeditationStatus>;

export const getMeditationStatus = async (): Promise<MeditationRecord> => {
  const key = getUserKey('meditation-status');
  const data = window.localStorage.getItem(key);
  const status = data ? JSON.parse(data) : {};
  return simulateNetworkRequest(status) as Promise<MeditationRecord>;
};

export const saveMeditationStatus = async (status: MeditationRecord): Promise<void> => {
  const key = getUserKey('meditation-status');
  window.localStorage.setItem(key, JSON.stringify(status));
  return simulateNetworkRequest();
};


// --- Archived Readings ---
export const getArchivedReadings = async (): Promise<Record<number, ArchivedReading>> => {
  const key = getUserKey('archived-readings');
  const data = window.localStorage.getItem(key);
  const readings = data ? JSON.parse(data) : {};
  return simulateNetworkRequest(readings) as Promise<Record<number, ArchivedReading>>;
};

export const saveArchivedReading = async (day: number, readingData: ArchivedReading): Promise<void> => {
  const allReadings = await getArchivedReadings();
  const updatedReadings = {
    ...allReadings,
    [day]: readingData,
  };
  const key = getUserKey('archived-readings');
  window.localStorage.setItem(key, JSON.stringify(updatedReadings));
  return simulateNetworkRequest();
};