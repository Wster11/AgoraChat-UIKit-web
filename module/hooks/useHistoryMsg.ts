import { readUserId } from '../SDK';
import { useEffect, useContext, useState } from 'react';
import { RootContext } from '../store/rootContext';
import { CurrentConversation } from '../store/ConversationStore';
import { fromSdkMessage } from '../sdkMessage';
import { ChatType } from '../types/messageType';

const cache: { [key: string]: boolean } = {};

export function resetCache(conversationType: ChatType, conversationId: string) {
  cache[`${conversationType}${conversationId}`] = false;
}

const useHistoryMessages = (cvs: CurrentConversation) => {
  const rootStore = useContext(RootContext).rootStore;

  const { client, messageStore } = rootStore;
  const [historyMsgs, setHistoryMsgs] = useState<any>([]);

  const [cursor, setCursor] = useState<number | string>(-1);
  const [isLoading, setLoading] = useState(false);
  const pageSize = 25;

  useEffect(() => {
    if (!cvs.conversationId) {
      console.warn('Invalid conversationId:', cvs);
      return;
    }

    const currentChatMsgs = messageStore.message[cvs.conversationType][cvs.conversationId] || [];
    // 第一次加载过的缓存和加载更多之后的缓存
    if (
      currentChatMsgs.length > 0 &&
      (cursor === -1 || cursor != currentChatMsgs[0].id) &&
      cache[`${cvs.conversationType}${cvs.conversationId}`]
    ) {
      return setHistoryMsgs(currentChatMsgs);
    }

    const userId = readUserId(rootStore.client);
    if (!userId) return;
    const msg = historyMsgs[0] || {};
    const cvsId =
      msg.conversationType == 'groupChat' ? msg.to : msg.from == userId ? msg.to : msg.from;
    let useCursor = cursor;
    if (cvs.conversationId != cvsId) {
      useCursor = -1;
    }

    if (currentChatMsgs.length > 0) {
      const message = currentChatMsgs.find(msg => {
        return msg.type !== 'notice' && msg.type !== 'recall';
      });
      if (message) {
        //@ts-ignore
        useCursor = message.msgServerId || message.msgLocalId;
      }
    }

    setLoading(true);
    rootStore.loginState &&
      client.chatManager
        .getHistoryMessages({
          conversationId: cvs.conversationId,
          conversationType: cvs.conversationType as 'singleChat' | 'groupChat',
          cursor: useCursor === -1 ? '' : String(useCursor),
          pageSize: pageSize,
          searchDirection: 'up',
        })
        .then(res => {
          cache[`${cvs.conversationType}${cvs.conversationId}`] = true;
          let msgs = res.items.map(fromSdkMessage).reverse();

          // 连续调用，第一次没返回又调用第二次，两次结果是一样的
          if (msgs.length > 0) {
            let hasMsg = false;
            const currentChatMsgs =
              messageStore.message[cvs.conversationType][cvs.conversationId] || [];
            currentChatMsgs.forEach(msg => {
              if (msg.msgLocalId == msgs[0].msgLocalId || msg.msgServerId == msgs[0].msgServerId) {
                hasMsg = true;
              }
            });
            if (hasMsg) return;
            setHistoryMsgs(msgs);

            // 去重，防止接口慢，新发的消息也拉回来，导致重复
            msgs = msgs.filter((msg: any) => {
              return !currentChatMsgs?.find?.(item => {
                //@ts-ignore
                return item.msgLocalId === msg.msgLocalId || item.msgServerId === msg.msgServerId;
              });
            });
            messageStore.addHistoryMsgs(cvs, msgs);
          }
          setLoading(false);
        })
        .catch(err => {
          console.warn('get history messages failed', err);
          setLoading(false);
        });
  }, [cvs.conversationId, cursor]);

  const loadMore = () => {
    const currentChatMsgs = messageStore.message[cvs.conversationType][cvs.conversationId] || [];
    // @ts-ignore
    let nextCursor = currentChatMsgs[0]?.msgServerId || currentChatMsgs[0]?.msgLocalId || -1;
    // let nextCursor = historyMsgs[0]?.msgServerId || historyMsgs[0]?.msgLocalId || -1;
    const msg = currentChatMsgs[0] || {};
    const userId = readUserId(rootStore.client);
    // @ts-ignore
    const cvsId =
      msg.conversationType == 'groupChat' ? msg.to : msg.from == userId ? msg.to : msg.from;
    if (cvs.conversationId != cvsId) {
      nextCursor = -1;
    }
    setCursor(nextCursor);
  };

  return { historyMsgs, loadMore, isLoading };
};

export { useHistoryMessages };
