import { message as staticMessage } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone: ToastTone;
}

interface ToastState {
  toasts: ToastItem[];
  show: (message: string, tone?: ToastTone, title?: string) => void;
  dismiss: (id: string) => void;
}

let antdMessageApi: MessageInstance | null = null;

export function registerAntdMessageApi(api: MessageInstance | null) {
  antdMessageApi = api;
}

function dispatchAntdMessage(content: string, tone: ToastTone, title?: string) {
  const api = antdMessageApi ?? staticMessage;
  const formatted = title ? `${title}: ${content}` : content;
  const duration = tone === 'error' ? 4.5 : 3.5;

  switch (tone) {
    case 'success':
      api.success({ content: formatted, duration });
      break;
    case 'error':
      api.error({ content: formatted, duration });
      break;
    case 'warning':
      api.warning({ content: formatted, duration });
      break;
    default:
      api.info({ content: formatted, duration });
      break;
  }
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  show: (message, tone = 'info', title) => {
    dispatchAntdMessage(message, tone, title);
  },
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (message: string, title?: string) =>
    useToastStore.getState().show(message, 'success', title),
  error: (message: string, title?: string) =>
    useToastStore.getState().show(message, 'error', title),
  warning: (message: string, title?: string) =>
    useToastStore.getState().show(message, 'warning', title),
  info: (message: string, title?: string) =>
    useToastStore.getState().show(message, 'info', title),
};
