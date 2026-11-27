import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';

export type HistoryItem = {
  id: string;
  date: string;
  text: string;
  score: number;
  level: string;
  color: string;
  insights: any[];
};

const HISTORY_KEY = '@scamshield_history';

export function useHistory() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadHistory = async () => {
    try {
      setIsLoading(true);
      const jsonValue = await AsyncStorage.getItem(HISTORY_KEY);
      if (jsonValue != null) {
        setHistory(JSON.parse(jsonValue));
      } else {
        setHistory([]);
      }
    } catch (e) {
      console.error('Failed to load history:', e);
    } finally {
      setIsLoading(false);
    }
  };

  // Automatically load history when the screen using this hook comes into focus
  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [])
  );

  const addHistoryItem = async (item: Omit<HistoryItem, 'id' | 'date'>) => {
    try {
      const newItem: HistoryItem = {
        ...item,
        id: Date.now().toString(),
        date: new Date().toLocaleString('en-US', { 
          month: 'short', day: 'numeric', 
          hour: '2-digit', minute: '2-digit' 
        }),
      };
      
      const newHistory = [newItem, ...history];
      setHistory(newHistory);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
      return newItem;
    } catch (e) {
      console.error('Failed to save history item:', e);
    }
  };

  const removeHistoryItem = async (id: string) => {
    try {
      const newHistory = history.filter((item) => item.id !== id);
      setHistory(newHistory);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
    } catch (e) {
      console.error('Failed to remove history item:', e);
    }
  };

  const clearHistory = async () => {
    try {
      await AsyncStorage.removeItem(HISTORY_KEY);
      setHistory([]);
    } catch (e) {
      console.error('Failed to clear history:', e);
    }
  };

  return { history, isLoading, addHistoryItem, removeHistoryItem, clearHistory, loadHistory };
}
