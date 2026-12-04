import { makeAutoObservable, observable, action, makeObservable, runInAction } from 'mobx';
import type {
  ConversationItem,
  ConversationListUpdatePayload,
  SessionListRemindType,
} from 'agora-chat';
import { ChatType } from '../types/messageType';
import { ChatSDK } from '../SDK';
import type { RootStore } from './index';
import { sortByPinned } from '../utils';
import { eventHandler } from '../../eventHandler';
export type AT_TYPE = 'NONE' | 'ALL' | 'ME';
export interface Conversation {
  conversationType: ChatType;
  conversationId: string;
  lastMessage: ChatSDK.MessageBody;
  unreadCount: number;
  conversationName?: string;
  atType?: AT_TYPE;
  isOnline?: boolean;
  conversationAvatar?: string;
  isPinned?: boolean;
  remindType?: SessionListRemindType;
}

export interface CurrentConversation {
  conversationId: string;
  conversationType: ChatType;
  conversationName?: string;
  unreadCount?: number;
}

export interface ById {
  [key: string]: Conversation;
}

function conversationKey(item: Pick<Conversation, 'conversationType' | 'conversationId'>) {
  return `${item.conversationType}_${item.conversationId}`;
}

export function toUIKitConversations(items: ReadonlyArray<ConversationItem>): Conversation[] {
  return items
    .filter(item => !item.lastMessage?.isChatThread)
    .map(item => ({
      conversationType: item.conversationType,
      conversationId: item.conversationId,
      unreadCount: item.unreadCount,
      conversationName: item.conversationName,
      conversationAvatar: item.conversationAvatar,
      isPinned: item.isPinned,
      remindType: item.remindType,
      lastMessage: item.lastMessage,
    }));
}

class ConversationStore {
  rootStore;
  currentCvs: CurrentConversation;
  conversationList: Conversation[];
  searchList: Conversation[];
  hasConversationNext: boolean;
  byId: ById;
  constructor(rootStore: RootStore) {
    this.rootStore = rootStore;

    this.currentCvs = {
      conversationId: '',
      conversationType: '' as ChatType,
    };

    this.conversationList = [];
    this.searchList = [];
    this.hasConversationNext = true;
    this.byId = {};
    makeObservable(this, {
      currentCvs: observable,
      conversationList: observable,
      searchList: observable,
      hasConversationNext: observable,
      byId: observable,
      setCurrentCvs: action,
      setConversation: action,
      syncSdkConversations: action,
      setSearchList: action,
      deleteConversation: action,
      getConversation: action,
      addConversation: action,
      modifyConversation: action,
      topConversation: action,
      setAtType: action,
      updateConversationName: action,
      pinConversation: action,
      getServerPinnedConversations: action,
      setSilentModeForConversation: action,
      setSilentModeForConversationSync: action,
      clearRemindTypeForConversation: action,
      getSilentModeForConversations: action,
      setOnlineStatus: action,
      setHasConversationNext: action,
      clear: action,
    });
  }

  setCurrentCvs = (currentCvs: CurrentConversation) => {
    this.currentCvs = currentCvs;
    this.rootStore.messageStore.setCurrentCVS(currentCvs);

    this.conversationList.forEach((cvs, index) => {
      if (
        cvs.conversationType == currentCvs.conversationType &&
        cvs.conversationId == currentCvs.conversationId
      ) {
        if (this.conversationList[index].unreadCount > 0) {
          this.conversationList[index].unreadCount = 0;
          this.rootStore.messageStore.sendChannelAck(currentCvs);
        }
      }
      this.conversationList = [...this.conversationList];
    });
  };

  setConversation(conversations: Conversation[]) {
    if (!Array.isArray(conversations)) {
      return console.error('Invalid parameter: conversations');
    }

    const currentCvsId = this.conversationList.map(item => item.conversationId);
    const filteredGroups = conversations.filter(
      ({ conversationId }) => !currentCvsId.find(id => id === conversationId),
    );

    filteredGroups.forEach(cvs => {
      this.byId[`${cvs.conversationType}_${cvs.conversationId}`] = cvs;
    });

    this.conversationList = [...this.conversationList, ...filteredGroups];
  }

  syncSdkConversations({ items, patch }: ConversationListUpdatePayload) {
    const current = new Map(this.conversationList.map(item => [conversationKey(item), item]));
    const synced = toUIKitConversations(items).map(item => ({
      ...current.get(conversationKey(item)),
      ...item,
    }));

    // Keep UIKit-only conversations until the SDK includes them or reports their removal.
    for (const item of items) current.delete(conversationKey(item));
    for (const item of patch.removed) current.delete(conversationKey(item));

    this.conversationList = [...synced, ...current.values()];
    this.byId = Object.fromEntries(
      this.conversationList.map(item => [conversationKey(item), item]),
    );
  }

  addConversation(conversation: Conversation) {
    if (typeof conversation !== 'object') {
      return console.error('Invalid parameter: conversation');
    }
    const exist = this.conversationList.find(item => {
      return item.conversationId === conversation.conversationId;
    });
    if (exist) return;
    this.conversationList = [conversation, ...this.conversationList].sort(sortByPinned);
    this.byId[`${conversation.conversationType}_${conversation.conversationId}`] = conversation;
    this.getSilentModeForConversations([conversation]);
  }

  setSearchList(conversations: Conversation[]) {
    if (!Array.isArray(conversations)) {
      return console.error('Invalid parameter: conversations');
    }
    this.searchList = conversations;
  }

  deleteConversation(conversation: CurrentConversation) {
    if (typeof conversation != 'object') {
      return console.error('Invalid parameter: conversation');
    }
    // TODO: 改造，把调api移到这里面，增加是否删除历史消息的参数
    this.conversationList = this.conversationList?.filter(cvs => {
      if (
        cvs.conversationType == conversation.conversationType &&
        cvs.conversationId == conversation.conversationId
      ) {
        return false;
      }
      return true;
    });
    this.searchList = this.searchList?.filter(cvs => {
      if (
        cvs.conversationType == conversation.conversationType &&
        cvs.conversationId == conversation.conversationId
      ) {
        return false;
      }
      return true;
    });
    this.setCurrentCvs({} as CurrentConversation);
  }

  modifyConversation(conversation: Conversation) {
    this.conversationList?.forEach((cvs, index) => {
      if (
        cvs.conversationType == conversation.conversationType &&
        cvs.conversationId == conversation.conversationId
      ) {
        // cvs = conversation;
        this.conversationList[index] = conversation;
      }
    });
    this.conversationList = [...this.conversationList].sort(sortByPinned);
  }

  topConversation(conversation: Conversation) {
    this.conversationList = [...this.conversationList.sort(sortByPinned)];

    // let findCvs: Conversation = {} as Conversation;
    // const filteredList = this.conversationList?.filter(cvs => {
    //   if (
    //     cvs.conversationType == conversation.conversationType &&
    //     cvs.conversationId == conversation.conversationId
    //   ) {
    //     findCvs = cvs;
    //     return false;
    //   }
    //   return true;
    //   // return (
    //   //   cvs.conversationType !== conversation.conversationType || cvs.conversationId !== conversation.conversationId
    //   // );
    // });
    // if (JSON.stringify(findCvs) === '{}') {
    //   console.warn('not find conversation');
    //   return;
    // }

    // this.conversationList = [findCvs, ...filteredList];
  }

  getConversation(conversationType: ChatType, cvsId: string) {
    let cvs;
    this.conversationList?.forEach(item => {
      if (item.conversationType == conversationType && item.conversationId == cvsId) {
        cvs = item;
      }
    });

    return cvs;
  }

  setAtType(conversationType: ChatType, cvsId: string, atType: AT_TYPE) {
    const idx = this.conversationList.findIndex(item => {
      return item.conversationType === conversationType && item.conversationId === cvsId;
    });
    if (idx > -1 && this.conversationList[idx].atType !== atType) {
      this.conversationList[idx].atType = atType;
    }
  }

  setHasConversationNext(hasNext: boolean) {
    this.hasConversationNext = hasNext;
  }

  updateConversationName(conversationType: ChatType, cvsId: string) {
    this.rootStore.client.groupManager
      .getGroupInfo({ groupId: cvsId })
      .then(group => {
        this.conversationList?.forEach(cvs => {
          if (cvs.conversationId === cvsId) {
            cvs.conversationName = group.name;
          }
        });

        runInAction(() => {
          this.conversationList = [...this.conversationList];
        });
        eventHandler.dispatchSuccess('getGroupInfo');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('getGroupInfo', error);
      });
  }

  sortConversationList(sort: (cvsList: Conversation[]) => Conversation[]) {
    this.conversationList = sort(this.conversationList);
  }

  pinConversation(conversationType: ChatType, cvsId: string, isPinned: boolean) {
    this.rootStore.client.chatManager
      .setConversationPinned({
        conversationType,
        conversationId: cvsId,
        pinned: isPinned,
      })
      .then(() => {
        this.conversationList?.forEach(cvs => {
          if (cvs.conversationId === cvsId) {
            cvs.isPinned = isPinned;
          }
        });

        runInAction(() => {
          this.conversationList = [...this.conversationList.sort(sortByPinned)];
        });

        eventHandler.dispatchSuccess('pinConversation');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('pinConversation', error);
      });
  }

  getServerPinnedConversations() {
    try {
      const conversations = this.rootStore.client.chatManager.getConversationList({
        isPinned: true,
      });

      const mergedList = [...this.conversationList];
      conversations.forEach(item => {
        const idx = this.conversationList.findIndex(
          cvs => cvs.conversationId === item.conversationId,
        );
        if (idx === -1) {
          const newCvs = {
            ...item,
            conversationType: item.conversationType,
            unreadCount: 0,
          };
          // @ts-ignore
          delete newCvs.conversationType;
          // @ts-ignore
          delete newCvs.unReadCount;
          // @ts-ignore
          delete newCvs.pinnedTime;
          mergedList.push(newCvs as Conversation);
        } else {
          this.conversationList[idx].isPinned = true;
        }
      });

      runInAction(() => {
        this.conversationList = [...mergedList.sort(sortByPinned)];
      });

      eventHandler.dispatchSuccess('getServerPinnedConversations');
    } catch (error) {
      eventHandler.dispatchError('getServerPinnedConversations', error as any);
    }
  }

  setSilentModeForConversationSync(cvs: CurrentConversation, muted: boolean) {
    this.conversationList?.forEach(item => {
      if (item.conversationId === cvs.conversationId) {
        item.remindType = muted ? (item.conversationType === 'groupChat' ? 'AT' : 'NONE') : 'ALL';
      }
    });
    this.conversationList = [...this.conversationList];
  }
  setSilentModeForConversation(cvs: CurrentConversation) {
    if (cvs.conversationType !== 'singleChat' && cvs.conversationType !== 'groupChat') {
      return;
    }
    const target = { conversationId: cvs.conversationId, conversationType: cvs.conversationType };
    this.rootStore.client.pushManager
      .setConversationSilentMode({
        conversationId: target.conversationId,
        conversationType: target.conversationType,
        rule: {
          mode: 'REMIND_TYPE',
          remindType: target.conversationType == 'groupChat' ? 'AT' : 'NONE',
        },
      })
      .then(() => {
        this.setSilentModeForConversationSync(target, true);
        this.rootStore.addressStore.setSilentModeForConversationSync(target, true);
        eventHandler.dispatchSuccess('setSilentModeForConversation');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('setSilentModeForConversation', error);
      });
  }

  clearRemindTypeForConversation(cvs: CurrentConversation) {
    if (cvs.conversationType !== 'singleChat' && cvs.conversationType !== 'groupChat') {
      return;
    }
    const target = { conversationId: cvs.conversationId, conversationType: cvs.conversationType };
    this.rootStore.client.pushManager
      .clearConversationRemindType({
        conversationId: target.conversationId,
        conversationType: target.conversationType,
      })
      .then(() => {
        this.setSilentModeForConversationSync(target, false);
        this.rootStore.addressStore.setSilentModeForConversationSync(target, false);
        eventHandler.dispatchSuccess('clearRemindTypeForConversation');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('clearRemindTypeForConversation', error);
      });
  }

  getSilentModeForConversations(cvs: CurrentConversation[]) {
    if (!cvs || cvs.length == 0) {
      return;
    }
    this.rootStore.client.pushManager
      .getConversationSilentModes({
        conversationList: cvs
          .filter(
            (
              item,
            ): item is CurrentConversation & { conversationType: 'singleChat' | 'groupChat' } =>
              item.conversationType === 'singleChat' || item.conversationType === 'groupChat',
          )
          .map(item => ({
            conversationId: item.conversationId,
            conversationType: item.conversationType,
          })),
      })
      .then(res => {
        const userSetting: Record<string, { type?: string }> = {};
        const groupSetting: Record<string, { type?: string }> = {};
        res.conversations.forEach(item => {
          const setting = { type: item.rule.remindType };
          if (item.conversationType === 'groupChat') {
            groupSetting[item.conversationId] = setting;
          } else {
            userSetting[item.conversationId] = setting;
          }
        });
        this.conversationList?.forEach(item => {
          if (item.conversationType === 'singleChat') {
            if (userSetting[item.conversationId]?.type == 'NONE') {
              item.remindType = 'NONE';
            } else if (userSetting[item.conversationId]?.type) {
              item.remindType = userSetting[item.conversationId].type as Conversation['remindType'];
            }
          } else if (
            item.conversationType === 'groupChat' &&
            groupSetting[item.conversationId]?.type
          ) {
            item.remindType = groupSetting[item.conversationId].type as Conversation['remindType'];
          }
        });
        eventHandler.dispatchSuccess('getSilentModeForConversations');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('getSilentModeForConversations', error);
      });
  }

  setOnlineStatus(result: ChatSDK.SubscribePresence[]) {
    result.forEach(item => {
      if (
        Object.prototype.toString.call(item.status) === '[object Object]' &&
        Object.values(item.status).indexOf('1') > -1
      ) {
        this.conversationList?.forEach(cvsItem => {
          if (cvsItem.conversationId === item.uid) {
            cvsItem.isOnline = true;
          }
        });
      } else {
        this.conversationList?.forEach(cvsItem => {
          if (cvsItem.conversationId === item.uid) {
            cvsItem.isOnline = false;
          }
        });
      }
    });

    this.conversationList = [...this.conversationList];
  }

  clear() {
    this.currentCvs = {
      conversationId: '',
      conversationType: '' as ChatType,
    };

    this.conversationList = [];
    this.searchList = [];
    this.hasConversationNext = true;
    this.byId = {};
  }
}

export default ConversationStore;
