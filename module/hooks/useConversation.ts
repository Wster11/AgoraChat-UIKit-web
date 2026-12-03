import { useContext } from 'react';
import { RootContext } from '../store/rootContext';
import { fromSdkMessage } from '../sdkMessage';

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
        const conversation = items
          .filter(cvs => {
            return !cvs.lastMessage?.isChatThread;
          })
          .map(cvs => {
            return {
              conversationType: cvs.conversationType,
              conversationId: cvs.conversationId,
              unreadCount: cvs.unreadCount,
              conversationName: cvs.conversationName,
              conversationAvatar: cvs.conversationAvatar,
              isPinned: cvs.isPinned,
              remindType: cvs.remindType,
              lastMessage: cvs.lastMessage ? fromSdkMessage(cvs.lastMessage as any) : null,
            };
          });
        conversationStore.getSilentModeForConversations(conversation || []);
        //@ts-ignore
        conversationStore.setConversation(conversation);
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
