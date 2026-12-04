import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ChatEventHandlerMap, ConversationItem, EventHandlerMap } from 'agora-chat';
import { afterEach, expect, test, vi } from 'vitest';
import { ChatClient, ChatManager } from '../../SDK';
import rootStore from '../../store';
import Provider from '../../store/Provider';
import { ConversationList } from '../ConversationList';

afterEach(() => {
  cleanup();
  rootStore.setLoginState(false);
  rootStore.clear();
  vi.restoreAllMocks();
});

test('renders translated conversations from the first mount', () => {
  render(
    <Provider initConfig={{ appId: 'test-app-id', useUserInfo: true }} local={{ lng: 'zh' }}>
      <ConversationList />
    </Provider>,
  );

  expect(screen.getByText('会话列表').textContent).toBe('会话列表');
});

test('renders cached and synced conversations after an early empty refresh', async () => {
  const clientEvents = vi.spyOn(ChatClient.prototype, 'addEventHandler');
  const chatEvents = vi.spyOn(ChatManager.prototype, 'addEventHandler');
  const refresh = vi.spyOn(ChatManager.prototype, 'refreshSessionList').mockResolvedValue([]);

  render(
    <Provider initConfig={{ appId: 'test-app-id' }}>
      <ConversationList
        renderItem={item => (
          <div key={item.conversationId}>{`${item.conversationName}: ${item.unreadCount}`}</div>
        )}
      />
    </Provider>,
  );

  const connection = clientEvents.mock.calls.find(([id]) => id === 'UIKitConnection')?.[1];
  await act(async () => {
    (connection as EventHandlerMap).onConnected?.({
      state: 'connected',
      reason: 'login',
      attempt: 0,
      maxAttempts: 0,
      isLoginPhase: true,
      isOnline: true,
      timestamp: 0,
    });
  });
  expect(refresh).toHaveBeenCalledTimes(1);

  const messages = chatEvents.mock.calls.find(([id]) => id === 'UIKitMessage')?.[1];
  const cached: ConversationItem = {
    conversationType: 'singleChat',
    conversationId: 'friend',
    conversationName: 'Cached friend',
    lastMessage: null,
    unreadCount: 0,
    marks: [],
    remindType: 'ALL',
  };
  const publish = (version: number, item: ConversationItem) => {
    act(() => {
      (messages as ChatEventHandlerMap).onConversationListUpdate?.({
        version,
        items: [item],
        reason: 'conversation',
        patch: {
          reset: version === 1,
          upserted: [item],
          removed: [],
          affectedKeys: ['singleChat:friend'],
          orderChanged: version === 1,
        },
      });
    });
  };

  publish(1, cached);
  expect(screen.getByText('Cached friend: 0').textContent).toBe('Cached friend: 0');

  publish(2, { ...cached, conversationName: 'Synced friend', unreadCount: 2 });
  expect(screen.getByText('Synced friend: 2').textContent).toBe('Synced friend: 2');
  expect(screen.queryByText('Cached friend: 0')).toBeNull();
});
