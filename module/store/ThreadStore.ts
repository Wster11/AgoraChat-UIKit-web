import { makeAutoObservable, observable, action, makeObservable, runInAction } from 'mobx';
import { ChatSDK, readUserId } from '../SDK';
import type { RootStore } from './index';
import { eventHandler } from '../../eventHandler';
import { BaseMessageType } from '../baseMessage/BaseMessage';
export interface ThreadData {
  [key: string]: {
    [key: string]: {
      info?: ChatSDK.ThreadChangeInfo & { owner?: string };
      originalMessage: ChatSDK.MessageBody;
    };
  };
}

export interface CurrentThread {
  visible: boolean;
  creating: boolean;
  info?: ChatSDK.ThreadChangeInfo & { owner?: string; members?: string[] };
  originalMessage: ChatSDK.MessageBody;
}

class ThreadStore {
  rootStore;
  thread: ThreadData;
  currentThread: CurrentThread;
  showThreadPanel: boolean;
  threadList: { [key: string]: (ChatSDK.ChatThreadDetail & { members?: string[] })[] };
  constructor(rootStore: RootStore) {
    this.rootStore = rootStore;
    this.thread = {};
    this.currentThread = {} as CurrentThread;
    this.showThreadPanel = false;
    this.threadList = {};

    makeObservable(this, {
      thread: observable,
      currentThread: observable,
      showThreadPanel: observable,
      threadList: observable,
      setThread: action,

      setCurrentThread: action,
      setThreadVisible: action,
      updateThreadInfo: action,
      updateMultiDeviceEvent: action,
      getChatThreadDetail: action,
      getGroupChatThreads: action,
      clear: action,
    });
  }

  setThread(thread: ThreadData) {
    this.thread = { ...this.thread, ...thread };
  }

  setCurrentThread(thread: CurrentThread) {
    if (!thread) {
      throw new Error('no thread');
    }
    this.currentThread = thread;
  }

  setThreadVisible(visible: boolean) {
    if (typeof visible !== 'boolean') {
      throw new Error('visible must be boolean');
    }
    this.showThreadPanel = visible;
  }

  updateThreadInfo(threadInfo: ChatSDK.ThreadChangeInfo) {
    let chatThreadOverview: ChatSDK.ThreadChangeInfo | undefined;

    const { operation, messageId, parentId, chatThreadId, operator } = threadInfo;
    const currentThreadInfo = this.currentThread.info;
    const originalMessage = this.currentThread.originalMessage;
    // @ts-ignore
    const orgMsgId = originalMessage?.msgServerId || originalMessage?.msgLocalId;

    let foundThread: ChatSDK.ThreadChangeInfo = {} as any as ChatSDK.ThreadChangeInfo;

    if (operation != 'create') {
      this.threadList[parentId]?.forEach(item => {
        if (item.chatThreadId === chatThreadId) {
          // @ts-ignore
          foundThread = item;
        }
      });
    }

    switch (operation) {
      case 'create':
        chatThreadOverview = threadInfo;
        // others create the chatThread of this message when I am creating the chatThread
        if (
          (messageId === currentThreadInfo?.messageId || orgMsgId === messageId) &&
          readUserId(this.rootStore.client) !== operator
        ) {
          // message.warn(i18next.t('Someone else created a thread for this message'));
          this.setCurrentThread({
            visible: false,
            creating: false,
            info: undefined,
            originalMessage: {} as ChatSDK.MessageBody,
          });
        }
        break;
      case 'update':
        if (messageId === currentThreadInfo?.messageId || orgMsgId === messageId) {
          this.setCurrentThread({
            ...this.currentThread,
            // owner: threadInfo.operator,
            creating: false,
            info: { ...threadInfo, owner: threadInfo.operator },
          });
        }
        chatThreadOverview = threadInfo;
        chatThreadOverview.lastMessage = threadInfo.lastMessage
          ? threadInfo.lastMessage
          : //@ts-ignore
            this.currentThread.originalMessage?.chatThreadOverview?.lastMessage;
        if (!foundThread) return;

        // if (threadInfo.lastMessage) {
        //   newThread.lastMessage = threadInfo.lastMessage;
        // } else {
        //   newThread.lastMessage = foundThread.lastMessage;
        // }

        this.threadList[parentId]?.splice(
          this.threadList[parentId]?.indexOf(foundThread as unknown as ChatSDK.ChatThreadDetail),
          1,
          {
            ...foundThread,
            ...threadInfo,
            name: threadInfo.name,
          } as unknown as ChatSDK.ChatThreadDetail,
        );
        break;

      case 'destroy':
      case 'userRemove':
        chatThreadOverview = undefined;
        if (chatThreadId === currentThreadInfo?.chatThreadId) {
          this.setCurrentThread({
            visible: false,
            creating: false,
            info: undefined,
            originalMessage: {} as ChatSDK.MessageBody,
          });

          // const warnText = operation === 'userRemove' ? t('You have been removed from the thread') : t('The thread has been disbanded')
          this.setThreadVisible(false);

          this.threadList[parentId]?.splice(
            this.threadList[parentId]?.indexOf(foundThread as unknown as ChatSDK.ChatThreadDetail),
            1,
          );
        }

        break;
      default:
        break;
    }

    // add chatThreadOverview into original message, or update chatThreadOverview

    const message = this.rootStore.messageStore.message['groupChat'][parentId as string] || [];

    message.forEach((item: any) => {
      if (item.msgServerId === messageId || item.msgLocalId === messageId) {
        item.chatThreadOverview = chatThreadOverview;
      }
    });
  }

  //thread member received changed
  updateMultiDeviceEvent(msg: any) {
    const currentThreadInfo = this.currentThread.info;
    if (
      msg.operation === 'chatThreadLeave' &&
      currentThreadInfo?.chatThreadId === msg.chatThreadId
    ) {
      this.setCurrentThread({
        ...this.currentThread,
        visible: false,
      });

      this.setThreadVisible(false);
    }
  }

  getChatThreadDetail(threadId: string): Promise<void> {
    if (!threadId) {
      throw new Error('no threadId');
    }
    const currentThreadInfo = this.currentThread.info;
    // if (currentThreadInfo) {
    return this.rootStore.client.chatThreadManager
      .getChatThreadInfo({ chatThreadId: threadId })
      .then(detail => {
        const message = this.rootStore.messageStore.message['groupChat'][detail.parentId] || [];
        const originalMessage = message.find(
          (item: any) =>
            item.msgServerId === detail.messageId || item.msgLocalId === detail.messageId,
        );
        this.setCurrentThread({
          ...this.currentThread,
          originalMessage: originalMessage || {},
          info: detail,
        });
      });
    // }
  }

  getThreadMembers(parentId: string, threadId: string, cursor?: string): Promise<string[]> {
    if (!parentId || !threadId) {
      throw new Error('no parentId or threadId');
    }
    return this.rootStore.client.chatThreadManager
      .getChatThreadMemberList({
        chatThreadId: threadId,
        pageSize: 50,
        cursor,
      })
      .then(res => {
        const members = res.items.map(item => item.memberId);
        runInAction(() => {
          if (!this.threadList[parentId]) {
            this.threadList[parentId] = [
              {
                chatThreadId: threadId,
                parentId: parentId,
                members,
                name: '',
                owner: '',
                created: 0,
                messageId: '',
              },
            ];
          }
          this.threadList[parentId]?.forEach(item => {
            if (item.chatThreadId === threadId) {
              item.members = members;
            }
          });

          if (this.currentThread.info?.chatThreadId === threadId) {
            this.currentThread.info.members = members;
          }
        });
        return members;
      });
  }

  removeChatThreadMember(parentId: string, threadId: string, userId: string) {
    if (!parentId || !threadId || !userId) {
      throw new Error('no parentId or threadId or userId');
    }
    return this.rootStore.client.chatThreadManager
      .removeChatThreadMember({
        chatThreadId: threadId,
        memberId: userId,
      })
      .then((res: any) => {
        this.getThreadMembers(parentId, threadId);
      });
  }

  joinChatThread(chatThreadId: string) {
    if (!chatThreadId) {
      throw new Error('no chatThreadId');
    }
    return this.rootStore.client.chatThreadManager
      .joinChatThread({ chatThreadId })
      .then((res: any) => {
        // this.getThreadMembers('', chatThreadId);
        eventHandler.dispatchSuccess('joinChatThread');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('joinChatThread', error);
      });
  }

  getGroupChatThreads(parentId: string, cursor?: string): Promise<string | null> {
    if (!parentId) {
      throw new Error('no parentId');
    }
    // if (this.threadList[parentId]?.length > 0 && !cursor) return console.error('no cursor', cursor);

    return this.rootStore.client.chatThreadManager
      .getChatThreadList({
        parentId,
        pageSize: 20,
        cursor,
      })
      .then(res => {
        const threads = res.items.map(item => ({ ...item }));
        let list = this.threadList[parentId] || [];
        if (!cursor) {
          list = [];
        }
        const chatThreadIds = threads?.map(item => item.chatThreadId);
        eventHandler.dispatchSuccess('getChatThreads');
        return this.rootStore.client.chatThreadManager
          .getChatThreadLastMessageList({
            chatThreadIds: chatThreadIds,
          })
          .then(data => {
            data.items?.forEach(item => {
              const idx = threads?.findIndex(thread => item.chatThreadId === thread.chatThreadId);
              (item.lastMessage as BaseMessageType).conversationType = 'groupChat';
              // @ts-ignore
              threads[idx].lastMessage = item.lastMessage;
            });

            runInAction(() => {
              this.threadList[parentId] = [...list, ...threads];
            });

            if (threads.length < 20) {
              return null;
            }
            eventHandler.dispatchSuccess('getChatThreadLastMessage');
            return res.cursor || null;
          })
          .catch((error: ChatSDK.ErrorEvent) => {
            eventHandler.dispatchError('getChatThreadLastMessage', error);
            return null;
          });
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('getChatThreads', error);
        return null;
      });
  }
  clear() {
    this.thread = {};
    this.currentThread = {} as CurrentThread;
    this.showThreadPanel = false;
    this.threadList = {};
  }
}

export default ThreadStore;
