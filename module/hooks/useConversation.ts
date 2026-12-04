import { useContext } from 'react';
import { RootContext } from '../store/rootContext';
import { toUIKitConversations } from '../store/ConversationStore';

const pageSize = 20;
let pageNum = 1;
const useConversations = () => {
  const rootStore = useContext(RootContext).rootStore;
  const { client, conversationStore } = rootStore;
  const { hasConversationNext } = conversationStore;
  const getConversationList = () => {
    return client.chatManager
      .refreshSessionList()
      .then(items => {
        conversationStore.setHasConversationNext(false);
        const conversations = toUIKitConversations(items);
        conversationStore.getSilentModeForConversations(conversations);
        conversationStore.setConversation(conversations);
      })
      .catch(err => {
        console.warn('get conversation list failed', err);
      });
  };

  return { getConversationList, hasConversationNext };
};

const clearPageNum = () => {
  pageNum = 1;
};
export { useConversations, clearPageNum };
