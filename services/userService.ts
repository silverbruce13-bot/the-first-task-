export const getCurrentUser = (): string | null => {
  return window.localStorage.getItem('currentUser');
};

export const loginUser = (username: string): void => {
  window.localStorage.setItem('currentUser', username);
};

export const logoutUser = (): void => {
  window.localStorage.removeItem('currentUser');
};

export const getUserProgress = (username: string): number => {
  const key = `${username}_lastCompletedDay`;
  const saved = window.localStorage.getItem(key);
  return saved ? parseInt(saved, 10) : 0;
};

export const saveUserProgress = (username: string, day: number): void => {
  const currentMax = getUserProgress(username);
  if (day > currentMax) {
    const key = `${username}_lastCompletedDay`;
    window.localStorage.setItem(key, day.toString());
  }
};

export const backupUserData = (username: string): string => {
  const data: Record<string, string | null> = {};
  const prefix = `${username}_`;
  
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith(prefix)) {
      data[key] = window.localStorage.getItem(key);
    }
  }
  
  // Also include the current user key to make restoration smoother if needed
  data['currentUser'] = username;

  return JSON.stringify(data, null, 2);
};

export const restoreUserData = (username: string, jsonData: string): boolean => {
  try {
    const data = JSON.parse(jsonData);
    const prefix = `${username}_`;

    // Validate that at least some keys match the user or it's a valid backup structure
    const keys = Object.keys(data);
    const hasValidKeys = keys.some(key => key.startsWith(prefix) || key === 'currentUser');

    if (!hasValidKeys && keys.length > 0) {
        console.warn("No matching user data found in backup for current user.");
    }

    // Restore the data
    keys.forEach(key => {
       if (typeof data[key] === 'string') {
           window.localStorage.setItem(key, data[key]);
       }
    });
    
    // Ensure the current user is set to the one we are restoring for (or keep existing)
    window.localStorage.setItem('currentUser', username);
    
    return true;
  } catch (e) {
    console.error("Failed to parse or restore backup data", e);
    return false;
  }
};