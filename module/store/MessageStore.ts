// import client from './agoraChatConfig';
import { ChatSDK, readUserId } from '../SDK';
import { sendThroughClient } from '../sdkMessage';
import { observable, action, computed, makeObservable, autorun, runInAction } from 'mobx';
import { CurrentConversation, Conversation } from './ConversationStore';
import type { ReactionData } from '../reaction/ReactionMessage';
import { getCvsIdFromMessage, getMessages, getMessageIndex, getReactionByEmoji } from '../utils';
import { RootStore } from './index';
import { AT_ALL } from '../messageInput/suggestList/SuggestList';
import type { ChatType, TextMessageType, UIMessage } from '../types/messageType';
import { eventHandler } from '../../eventHandler';
import { BaseMessageType } from '../baseMessage/BaseMessage';
import { NoticeMessageBody } from '../noticeMessage/NoticeMessage';
import {
  getGroupMemberIndexByUserId,
  getGroupItemFromGroupsById,
  getGroupMemberNickName,
  getMsgSenderNickname,
} from '../utils/index';

import { resetCache } from '../hooks/useHistoryMsg';
let debounceTimer: any = null;
const sentReadReceiptIds = new Set<string>();
const receiptExcludedTypes = new Set(['voice', 'audio', 'video', 'file', 'combine', 'cmd']);
export interface Message {
  singleChat: { [key: string]: (ChatSDK.MessageBody | NoticeMessageBody)[] };
  groupChat: { [key: string]: (ChatSDK.MessageBody | NoticeMessageBody)[] };
  chatRoom: { [key: string]: (ChatSDK.MessageBody | NoticeMessageBody)[] };
  byId: Map<string, ChatSDK.MessageBody | NoticeMessageBody>;
  broadcast: ChatSDK.MessageBody[];
}

export interface SelectedMessage {
  singleChat: {
    [key: string]: {
      selectable: boolean;
      selectedMessage: (ChatSDK.MessageBody | NoticeMessageBody)[];
    };
  };
  groupChat: {
    [key: string]: {
      selectable: boolean;
      selectedMessage: (ChatSDK.MessageBody | NoticeMessageBody)[];
    };
  };
}

export interface Typing {
  [key: string]: boolean;
}
class MessageStore {
  rootStore;
  message: Message;
  selectedMessage: SelectedMessage;
  currentCVS: CurrentConversation;
  repliedMessage: ChatSDK.MessageBody | null;
  typing: Typing;
  holding: boolean;
  unreadMessageCount: number;
  constructor(rootStore: RootStore) {
    this.rootStore = rootStore;

    this.message = {
      singleChat: {},
      groupChat: {},
      chatRoom: {},
      byId: new Map(),
      broadcast: [],
    };

    this.selectedMessage = {
      singleChat: {},
      groupChat: {},
      // chatRoom: {},
    };
    this.currentCVS = {} as CurrentConversation;
    this.repliedMessage = null;
    this.typing = {};
    this.holding = false;
    this.unreadMessageCount = 0;
    makeObservable(this, {
      currentCVS: observable,
      message: observable,
      selectedMessage: observable,
      repliedMessage: observable,
      typing: observable,
      unreadMessageCount: observable,
      setCurrentCVS: action,
      currentCvsMsgs: computed,
      sendMessage: action,
      receiveMessage: action,
      modifyMessage: action,
      sendChannelAck: action,
      updateMessageStatus: action,
      clearMessage: action,
      setRepliedMessage: action,
      addReaction: action,
      updateReactions: action,
      recallMessage: action,
      modifyLocalMessage: action,
      modifyServerMessage: action,
      translateMessage: action,
      setSelectedMessage: action,
      setTyping: action,
      sendTypingCmd: action,
      clear: action,
      deleteMessage: action,
      setHoldingStatus: action,
      setUnreadMessageCount: action,
      shiftBroadcastMessage: action,
      setKeyValue: action,
    });

    autorun(() => {
      // console.log('message', this.message.singleChat.zd3);
    });
  }

  get currentCvsMsgs() {
    const { conversationId, conversationType } = this.currentCVS;
    if (!conversationId || !conversationType) {
      console.warn('No specified conversation.');
      return [];
    }
    return this.message[conversationType][conversationId] || [];
  }

  setKeyValue(key: string, value: ChatSDK.MessageBody | NoticeMessageBody) {
    const MAX_LENGTH = this.rootStore.initConfig.maxMessages || 200;
    if (this.message.byId.size >= MAX_LENGTH) {
      // 删除最早添加的键值
      const firstKey = this.message.byId.keys().next().value || '';
      this.message.byId.delete(firstKey);
    }
    this.message.byId.set(key, value);
  }

  setCurrentCVS(currentCVS: CurrentConversation) {
    this.currentCVS = currentCVS;
  }

  sendMessage(message: UIMessage) {
    if (!message) {
      throw new Error('no message');
    }
    // @ts-ignore
    const to = message.conversationId;
    const conversationType = message.conversationType;
    // @ts-ignore
    message.bySelf = true;
    // @ts-ignore
    message.msgServerId = '';
    message.from = readUserId(this.rootStore.client);
    // @ts-ignore
    if (this.message.byId.get(message.msgLocalId)?.status !== 'failed') {
      // @ts-ignore
      message.status = 'sending';
    }
    // 添加引用消息
    if (
      this.repliedMessage != null &&
      message.type != 'read' &&
      message.type != 'delivery' &&
      message.type != 'channel'
    ) {
      const ext = message.ext || {};
      let msgPreview = '';
      switch (this.repliedMessage.type) {
        case 'text':
          msgPreview =
            this.repliedMessage.body && 'content' in this.repliedMessage.body
              ? this.repliedMessage.body.content
              : '';
          break;
        case 'image':
          msgPreview = '[Image]';
          break;
        case 'voice':
          msgPreview = '[Voice]';
          break;
        case 'video':
          msgPreview = '[Video]';
          break;
        case 'file':
          msgPreview = '[File]';
          break;
        case 'custom':
          msgPreview = '[Custom]';
          break;
        default:
          msgPreview = '[unknown]';
          break;
      }
      ext.msgQuote = {
        // @ts-ignore
        msgID: this.repliedMessage.msgServerId || this.repliedMessage.msgLocalId,
        msgPreview: msgPreview,
        msgSender:
          getMsgSenderNickname(this.repliedMessage as BaseMessageType) ||
          readUserId(this.rootStore.client),
        msgType: this.repliedMessage.type,
      };
      message.ext = ext;
    }
    if (message.isChatThread) {
      const { currentThread } = this.rootStore.threadStore;
      // @ts-ignore
      message.chatThread = {
        parentId: currentThread.info?.parentId || currentThread.originalMessage.to,
      };
    }
    const myInfo =
      this.rootStore.addressStore.appUsersInfo[readUserId(this.rootStore.client)] || {};
    //聊天室消息，在消息的ext里添加自己的信息
    if (conversationType === 'chatRoom') {
      (message as TextMessageType).ext = {
        ...(message as TextMessageType).ext,
        chatroom_uikit_userInfo: {
          userId: myInfo?.userId,
          nickname: myInfo?.nickname,
          avatarURL: myInfo?.avatarurl,
          gender: Number(myInfo?.gender),
          identify: myInfo?.ext?.identify,
        },
      };
    } else {
      if (conversationType == 'groupChat') {
        const groupItem = getGroupItemFromGroupsById(to);
        if (groupItem) {
          const memberIdx =
            getGroupMemberIndexByUserId(groupItem, readUserId(this.rootStore.client)) ?? -1;
          if (memberIdx > -1) {
            const memberItem = groupItem?.members?.[memberIdx] || { userId: '', role: 'member' };
            myInfo.nickname = getGroupMemberNickName(memberItem);
          }
        }
      }
      (message as TextMessageType).ext = {
        ...(message as TextMessageType).ext,
        ease_chat_uikit_user_info: {
          nickname: myInfo?.nickname,
          avatarURL: myInfo?.avatarurl,
        },
      };
    }
    let msgWithById = this.message.byId.get(message.msgLocalId);
    // @ts-ignore
    if (message.type != 'read' && message.type != 'delivery' && message.type != 'channel') {
      if (!msgWithById) {
        this.setKeyValue(message.msgLocalId, message);
        msgWithById = message;
      }
    }
    if (conversationType !== 'chatRoom') {
      // @ts-ignore
      if (!this.message[conversationType][to]) {
        // @ts-ignore
        this.message[conversationType][to] = [msgWithById];
      } else {
        // 处理重发的消息，重发的消息不push
        // @ts-ignore
        if (msgWithById.status !== 'failed') {
          // @ts-ignore
          this.message[conversationType][to].push(msgWithById);
        }
      }
    }
    if (this.repliedMessage != null) {
      this.setRepliedMessage(null);
    }
    return sendThroughClient(this.rootStore.client, message)
      .then(sent => {
        const msgWithById = this.message.byId.get(message.msgLocalId);
        if (conversationType == 'chatRoom') {
          // @ts-ignore
          if (!this.message[conversationType][to]) {
            runInAction(() => {
              // @ts-ignore
              this.message[conversationType][to] = [msgWithById];
            });
          } else {
            // 处理重发的消息，重发的消息不push
            // @ts-ignore
            if (this.message.byId.get(message.msgLocalId).status !== 'failed') {
              runInAction(() => {
                // @ts-ignore
                this.message[conversationType][to].push(msgWithById);
              });
            }
          }
        }
        // message.status = 'sent';
        const msg = msgWithById || {};
        // @ts-ignore
        msg.status = 'sent';
        // @ts-ignore
        msg.msgServerId = sent.msgServerId;
        msg.sendStatus = 'sent';
        // this.message.byId[data.serverMsgId] = { ...msg };

        if (message.type == 'combine' && message.body && 'messageList' in message.body) {
          let level = 0;
          message.body.messageList?.forEach(item => {
            if ((item.combineLevel || 0) > level) {
              level = item.combineLevel || 0;
            }
          });
          msg.combineLevel = level + 1;
        }
        if (sent.body) {
          msg.body = sent.body;
        }

        runInAction(() => {
          const msgWithById = this.message.byId.get(message.msgLocalId) as ChatSDK.MessageBody;
          this.setKeyValue(sent.msgServerId, msgWithById);
          const newMsg = this.message.byId.get(message.msgLocalId) as ChatSDK.MessageBody;
          // @ts-ignore
          newMsg.status = 'sent';
          // @ts-ignore
          newMsg.msgServerId = sent.msgServerId;
          // @ts-ignore
          // const i = this.message[conversationType][to].indexOf(this.message.byId[message.msgLocalId]);
          // @ts-ignore
          const i = this.message[conversationType][to]?.findIndex(item => {
            if (item.msgServerId === sent.msgServerId || message.msgLocalId === item.msgLocalId) {
              return true;
            }
          });
          // @ts-ignore
          this.message[conversationType][to].splice(i, 1, msg);
          // this.message[conversationType][to][i] = msg;
        });
        // 更新会话last message
        let cvs: Conversation = this.rootStore.conversationStore.getConversation(
          // @ts-ignore
          message.conversationType,
          to,
        ) as unknown as Conversation;
        // 没有会话时创建会话, thread 不创建会话
        if (message.isChatThread) {
          return;
        }
        if (!cvs) {
          cvs = {
            // @ts-ignore
            conversationType: message.conversationType,
            conversationId: message.to,
            lastMessage: message as unknown as Conversation['lastMessage'],
            unreadCount: 0,
          };
          this.rootStore.conversationStore.addConversation(cvs);
          return;
        }
        cvs.lastMessage = message as unknown as Conversation['lastMessage'];
        this.rootStore.conversationStore.modifyConversation({ ...cvs });
        eventHandler.dispatchSuccess('sendMessage');
      })
      .catch((error: ChatSDK.ErrorEvent) => {
        this.updateMessageStatus(message.msgLocalId, 'failed');
        eventHandler.dispatchError('sendMessage', error);
        // throw error;
      });
  }

  receiveMessage(message: BaseMessageType) {
    const curCvs = this.rootStore.conversationStore.currentCvs;
    const conversationId = getCvsIdFromMessage(message);
    const conversationType = message.conversationType as ChatType;
    //@ts-ignore
    if (
      curCvs &&
      curCvs.conversationType === message.conversationType &&
      curCvs.conversationId === conversationId &&
      message.conversationType != 'chatRoom'
    ) {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        this.sendChannelAck(curCvs);
      }, 1000);
    }
    const isChatbot = message.from?.includes?.('chatbot_');
    if (isChatbot) {
      //@ts-ignore
      message.printed = false;
    }
    this.setKeyValue(message.msgLocalId, message);
    if (message.from !== readUserId(this.rootStore.client)) {
      // @ts-ignore
      message.bySelf = false;
    } else {
      // @ts-ignore
      message.bySelf = true;
    }

    // @ts-ignore
    if (message.isBroadcast) {
      this.message.broadcast.push(message);
      return;
    }
    // @ts-ignore
    if (!this.message[conversationType][conversationId]) {
      // @ts-ignore
      this.message[conversationType][conversationId] = [message];
    } else {
      const MAX_LENGTH = this.rootStore.initConfig.maxMessages || 200;
      if (this.message[conversationType][conversationId].length > MAX_LENGTH) {
        this.message[conversationType][conversationId].splice(
          0,
          this.message[conversationType][conversationId].length - MAX_LENGTH,
        );
        // this.message[conversationType][conversationId].shift();
        resetCache(conversationType, conversationId);
      }
      this.message[conversationType][conversationId].push(message);
    }
    // 是当前会话的消息，并且是holding状态， unreadMessageCount +1
    if (this.holding && this.currentCVS.conversationId == conversationId) {
      this.unreadMessageCount += 1;
    }

    // @ts-ignore
    if (message.isChatThread || message.chatThread) {
      return;
    }

    if (message.type === 'cmd') {
      return;
    }
    // @ts-ignore
    if (message.conversationType == 'chatRoom') {
      // @ts-ignore
      const ext = message.ext || {};
      const senderInfo =
        typeof ext.chatroom_uikit_userInfo == 'string'
          ? JSON.parse(ext.chatroom_uikit_userInfo)
          : ext.chatroom_uikit_userInfo || {};
      const appUsersInfo = this.rootStore.addressStore.appUsersInfo;
      this.rootStore.addressStore.setAppUserInfo({
        ...appUsersInfo,
        [senderInfo.userId]: {
          nickname: senderInfo.nickname,
          userId: senderInfo.userId,
          avatarurl: senderInfo.avatarURL,
          gender: senderInfo.gender,
        },
      });
      return;
    }

    if (message.ext && message.ext.ease_chat_uikit_user_info) {
      const appUsersInfo = this.rootStore.addressStore.appUsersInfo;
      message.from &&
        appUsersInfo[message.from] == undefined &&
        this.rootStore.addressStore.setAppUserInfo({
          ...appUsersInfo,
          [message.from]: {
            nickname: message.ext.ease_chat_uikit_user_info.nickname,
            userId: message.from,
            avatarurl: message.ext.ease_chat_uikit_user_info.avatarURL,
          },
        });
    }

    const isCurrentCvs =
      // @ts-ignore
      this.currentCVS.conversationType == message.conversationType &&
      this.currentCVS.conversationId == conversationId;
    let cvs: Conversation = this.rootStore.conversationStore.getConversation(
      // @ts-ignore
      message.conversationType,
      conversationId,
    ) as unknown as Conversation;

    // 没有会话时创建会话
    if (!cvs) {
      let name = '';
      const groupData = this.rootStore.addressStore.groups;
      groupData.forEach(group => {
        if (conversationId == group.groupid) {
          name = group.groupname;
        }
      });
      cvs = {
        // @ts-ignore
        conversationType: message.conversationType,
        conversationId: conversationId,
        lastMessage: message,
        unreadCount: isCurrentCvs ? 0 : 1,
        conversationName: name,
      };
      this.rootStore.conversationStore.addConversation(cvs);
      return;
    }

    // 更新最后一条消息，置顶
    const lastTime = cvs.lastMessage?.timestamp || 0;
    if (lastTime < message.timestamp && !isCurrentCvs) {
      cvs.unreadCount = cvs.unreadCount + 1;
    }
    cvs.lastMessage = message;
    this.rootStore.conversationStore.topConversation({ ...cvs });
    // show at tag
    if (!isCurrentCvs && message.type === 'text') {
      const mentionList = message?.ext?.em_at_list;
      if (mentionList && message.from !== readUserId(this.rootStore.client)) {
        if (mentionList === AT_ALL || mentionList.includes(readUserId(this.rootStore.client))) {
          this.rootStore.conversationStore.setAtType(
            cvs.conversationType,
            cvs.conversationId,
            mentionList === AT_ALL ? 'ALL' : 'ME',
          );
        }
      }
    }
  }

  modifyMessage(id: string, message: ChatSDK.MessageBody | NoticeMessageBody) {
    this.setKeyValue(id, message);
  }

  sendChannelAck(cvs: CurrentConversation) {
    if (cvs.conversationType === 'singleChat') {
      this.sendSingleChatReadReceipts(cvs.conversationId);
    }
    return this.rootStore.client.chatManager.clearConversationUnreadMessageCount({
      conversationId: cvs.conversationId,
      conversationType: cvs.conversationType,
    });
  }

  sendSingleChatReadReceipts(conversationId: string) {
    const userId = readUserId(this.rootStore.client);
    const list = this.message.singleChat[conversationId] || [];
    const messageIds = list.flatMap(message => {
      const item = message as ChatSDK.MessageBody & { isChatThread?: boolean };
      const messageId = item.msgServerId;
      const from = item.from || '';
      if (!messageId || sentReadReceiptIds.has(messageId)) return [];
      if (!from || from === userId || from.startsWith(`${userId}/`)) return [];
      if (item.isChatThread || receiptExcludedTypes.has(item.type)) return [];
      return [messageId];
    });
    for (let start = 0; start < messageIds.length; start += 50) {
      const batch = messageIds.slice(start, start + 50);
      this.rootStore.client.chatManager
        .sendMessageReadReceipts({
          conversationId,
          conversationType: 'singleChat',
          messageIds: batch,
        })
        .then(() => {
          batch.forEach(id => sentReadReceiptIds.add(id));
        });
    }
  }

  updateMessageStatus(msgId: string, status: string) {
    setTimeout(() => {
      runInAction(() => {
        const conversationTypes: ChatType[] = ['singleChat', 'groupChat', 'chatRoom'];
        for (const conversationType of conversationTypes) {
          const conversations = this.message[conversationType];
          for (const conversationId of Object.keys(conversations)) {
            const list = conversations[conversationId];
            const index = getMessageIndex(list, msgId);
            if (index < 0) continue;
            const msg = list[index] as ChatSDK.MessageBody & { status?: string };
            msg.status = status;
            list.splice(index, 1, msg);
            return;
          }
        }
      });
    }, 10);
  }

  addHistoryMsgs(cvs: CurrentConversation, msgs: any) {
    if (!cvs || !msgs.length) return;
    if (!this.message[cvs.conversationType]?.[cvs.conversationId]) {
      this.message[cvs.conversationType][cvs.conversationId] = msgs;
    } else {
      this.message[cvs.conversationType][cvs.conversationId] = msgs.concat(
        this.message[cvs.conversationType]?.[cvs.conversationId] || [],
      );
    }
  }

  clearMessage(cvs: CurrentConversation) {
    if (!cvs) return;
    this.rootStore.client.chatManager.removeHistoryMessages({
      conversationId: cvs.conversationId,
      conversationType: cvs.conversationType as 'singleChat' | 'groupChat',
      beforeTimestamp: Date.now(),
    });
    this.message[cvs.conversationType][cvs.conversationId] = [];
  }

  setRepliedMessage(message: ChatSDK.MessageBody | null) {
    if (typeof message === 'undefined') return;
    this.repliedMessage = message;
  }

  deleteMessage(cvs: CurrentConversation, messageId: string | string[]) {
    if (!cvs || !messageId) {
      throw new Error('deleteMessage params error');
    }

    let msgIds: string[] = [];
    if (Array.isArray(messageId)) {
      msgIds = messageId;
    } else {
      msgIds = [messageId];
    }

    const localMsgIds: string[] = [];
    msgIds = msgIds.filter(id => {
      if (id.length < 13) {
        localMsgIds.push(id);
      }
      return id.length > 13;
    });

    const _deleteMessage = (msgIds: string[]) => {
      const messages = this.message[cvs.conversationType][cvs.conversationId];
      const filterMsgs = messages.filter(msg => {
        // @ts-ignore
        return !msgIds.includes(msg.msgLocalId) && !msgIds.includes(msg.msgServerId);
        // return msg.id != messageId && msg.mid != messageId;
      });
      runInAction(() => {
        this.message[cvs.conversationType][cvs.conversationId] = filterMsgs;
      });
    };
    // delete local message
    if (localMsgIds.length > 0) {
      return _deleteMessage(localMsgIds);
    }
    // delete server message
    return this.rootStore.client.chatManager
      .removeHistoryMessages({
        conversationId: cvs.conversationId,
        conversationType: cvs.conversationType as 'singleChat' | 'groupChat',
        messageIds: msgIds,
      })
      .then(() => {
        _deleteMessage(msgIds);
        const conversation: Conversation = this.rootStore.conversationStore.getConversation(
          // @ts-ignore
          cvs.conversationType,
          cvs.conversationId,
        ) as unknown as Conversation;
        // @ts-ignore
        conversation.lastMessage = {};
        this.rootStore.conversationStore.modifyConversation(conversation);
        eventHandler.dispatchSuccess('removeHistoryMessages');
      })
      .catch(error => {
        eventHandler.dispatchError('removeHistoryMessages', error);
      });
  }

  recallMessage(
    cvs: CurrentConversation,
    messageId: string,
    isChatThread: boolean = false,
    recallMySelfMsg: boolean = false,
  ) {
    if (!cvs || !messageId) {
      throw new Error('recallMessage params error');
    }
    let conversation: Conversation = this.rootStore.conversationStore.getConversation(
      // @ts-ignore
      cvs.conversationType,
      cvs.conversationId,
    ) as unknown as Conversation;

    if (!conversation && cvs.conversationType == 'groupChat') {
      conversation = this.rootStore.conversationStore.getConversation(
        // @ts-ignore
        'chatRoom',
        cvs.conversationId,
      ) as unknown as Conversation;
    }

    // the others recall the message
    const messages = getMessages(conversation);
    if (!messages) return;
    const msgIndex = getMessageIndex(messages, messageId);
    if (!recallMySelfMsg) {
      if (msgIndex > -1) {
        const time = Date.now();
        const noticeMessage = new NoticeMessageBody({
          time,
          type: 'recall',
          noticeType: 'recall',
          ext: { ...messages[msgIndex] },
        });
        messages[msgIndex] = noticeMessage;
      }
      if (!conversation) return;
      //@ts-ignore
      conversation.lastMessage = messages[msgIndex];
      if (conversation.unreadCount > 0) {
        conversation.unreadCount -= 1;
      }
      // remove pinned message when recall message
      this.rootStore.pinnedMessagesStore.deletePinnedMessage(
        conversation.conversationType,
        conversation.conversationId,
        messageId,
      );
      this.rootStore.conversationStore.modifyConversation(conversation);
      return;
    }

    // mySelf recall the message
    return this.rootStore.client.chatManager
      .recallMessage({
        conversationId: cvs.conversationId,
        conversationType: cvs.conversationType,
        messageId,
      })
      .then(() => {
        const messages = getMessages(cvs);
        const msgIndex = getMessageIndex(messages, messageId);
        if (msgIndex > -1) {
          const time = Date.now();
          const noticeMessage = new NoticeMessageBody({
            time,
            type: 'recall',
            noticeType: 'recall',
            ext: { ...messages[msgIndex] },
          });
          messages[msgIndex] = noticeMessage;
          if (!conversation) return;
          // @ts-ignore
          conversation.lastMessage = messages[msgIndex];
          this.rootStore.conversationStore.modifyConversation(conversation);
          // remove pinned message when recall message
          this.rootStore.pinnedMessagesStore.deletePinnedMessage(
            conversation.conversationType,
            conversation.conversationId,
            messageId,
          );
          eventHandler.dispatchSuccess('recallMessage');
        }
      })
      .catch(err => {
        eventHandler.dispatchError('recallMessage', err);
      });
  }

  addReaction(cvs: CurrentConversation, messageId: string, emoji: string) {
    if (!cvs || !messageId || !emoji) return;
    return this.rootStore.client.chatManager
      .addReaction({
        messageId,
        reaction: emoji,
      })
      .then(() => {
        const messages = getMessages(cvs);
        const messageIndex = getMessageIndex(messages, messageId);
        if (messageIndex > -1) {
          runInAction(() => {
            const message = messages[messageIndex];
            const reaction = getReactionByEmoji(message, emoji);
            if (reaction) {
              reaction.count += 1;
              reaction.isAddedBySelf = true;
              reaction.userList.unshift(readUserId(this.rootStore.client));
            } else {
              const newAction = {
                count: 1,
                isAddedBySelf: true,
                reaction: emoji,
                userList: [readUserId(this.rootStore.client)],
              };
              if (Array.isArray((message as BaseMessageType).reactions)) {
                // @ts-ignore
                messages[messageIndex].reactions.push(newAction);
              } else {
                // @ts-ignore
                messages[messageIndex].reactions = [newAction];
              }
            }
          });
        }
        // const filterMsgs = messages.filter(msg => {
        //   // @ts-ignore
        //   return msg.id != messageId && msg.mid != messageId;
        // });
        // this.message[cvs.conversationType][cvs.conversationId] = filterMsgs;
        eventHandler.dispatchSuccess('addReaction');
      })
      .catch((err: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('addReaction', err);
      });
  }

  deleteReaction(cvs: CurrentConversation, messageId: string, emoji: string) {
    if (!cvs || !messageId || !emoji) {
      throw new Error('deleteReaction params error');
    }
    return this.rootStore.client.chatManager
      .removeReaction({
        messageId,
        reaction: encodeURIComponent(emoji),
      })
      .then(() => {
        const messages = getMessages(cvs);
        const messageIndex = getMessageIndex(messages, messageId);
        if (messageIndex > -1) {
          const message = messages[messageIndex];
          const reaction = getReactionByEmoji(message, emoji);
          if (reaction) {
            reaction.count -= 1;
            if (reaction.count <= 0) {
              (message as BaseMessageType).reactions?.splice(
                // @ts-ignore
                message.reactions?.indexOf(reaction),
                1,
              );
            }
            const index = reaction.userList?.indexOf(readUserId(this.rootStore.client));
            if (index > -1) {
              reaction.userList.splice(index, 1);
            }
          }
        }
        eventHandler.dispatchSuccess('deleteReaction');
      })
      .catch((err: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('deleteReaction', err);
      });
  }

  updateReactions(cvs: CurrentConversation, messageId: string, reactions: ReactionData[]) {
    if (!cvs || !messageId) return;
    const messages = getMessages(cvs);
    const messageIndex = getMessageIndex(messages, messageId);
    const filterActs = reactions.filter(item => {
      return item.op?.length && item.op?.length > 0;
    });
    if (messageIndex > -1) {
      const message = messages[messageIndex];
      // has reaction list
      if (
        !(message as BaseMessageType).reactions ||
        (message as BaseMessageType).reactions?.length === 0
      ) {
        reactions.forEach((item: ReactionData) => {
          if (item.op) {
            item.isAddedBySelf = !!item?.op?.find(
              op =>
                op.operator === readUserId(this.rootStore.client) && op.reactionType === 'create',
            );
          }
        });
        (message as BaseMessageType).reactions = reactions;
      } else {
        filterActs.forEach(item => {
          const reaction = getReactionByEmoji(message, item.reaction);
          if (reaction) {
            reaction.count = item.count;
            reaction.userList = item.userList;
            reaction.op = item.op;
            item?.op?.forEach(op => {
              if (op.operator === readUserId(this.rootStore.client)) {
                if (op.reactionType === 'create') {
                  reaction.isAddedBySelf = true;
                } else {
                  reaction.isAddedBySelf = false;
                }
              }
            });
            // @ts-ignore
            (message as BaseMessageType).reactions = [...message.reactions];
          } else {
            item.isAddedBySelf = !!item?.op?.find(
              op =>
                op.operator === readUserId(this.rootStore.client) && op.reactionType === 'create',
            );
            // @ts-ignore
            message.reactions.push(item);
          }
        });
      }
    }
  }

  getReactionUserList(cvs: CurrentConversation, messageId: string, reaction: string) {
    if (!cvs || !messageId) return;
    return this.rootStore.client.chatManager
      .getReactionDetail({
        messageId,
        reaction,
        pageSize: 100,
      })
      .then(reactionData => {
        const messages = getMessages(cvs);
        const messageIndex = getMessageIndex(messages, messageId);
        if (!reactionData) return;
        if (messageIndex > -1) {
          const message = messages[messageIndex];
          // @ts-ignore
          message.reactions.userList = reactionData.reactionUsers.map(user => user.userId);
        }
        eventHandler.dispatchSuccess('getReactionDetail');
      })
      .catch(error => {
        eventHandler.dispatchError('getReactionDetail', error);
      });
  }

  translateMessage(cvs: CurrentConversation, messageId: string, language: string) {
    if (!cvs || !messageId) {
      throw new Error('translateMessage params error');
    }
    const messages = getMessages(cvs);
    const messageIndex = getMessageIndex(messages, messageId);
    return new Promise((res, rej) => {
      if (messageIndex > -1) {
        const currentMsg = messages[messageIndex];
        if (currentMsg.type !== 'text' || !('content' in currentMsg.body)) {
          rej(false);
          return console.warn('message type is not text');
        }
        const sdkMessage = this.rootStore.client.chatManager.createTextMessage({
          conversationId: cvs.conversationId,
          conversationType: cvs.conversationType,
          content: currentMsg.body.content,
        });
        this.rootStore.client.chatManager
          .translateMessage({
            message: sdkMessage,
            targetLanguages: [language],
          })
          .then(data => {
            currentMsg.body.translations = Object.fromEntries(
              data.translations.map(item => [item.to, item.text]),
            );
            res(true);
            eventHandler.dispatchSuccess('translateMessage');
          })
          .catch(error => {
            rej(false);
            eventHandler.dispatchError('translateMessage', error);
          });
      }
    });
  }

  modifyLocalMessage(
    messageId: string,
    msg: ChatSDK.ModifiedEventMessage,
    isReceivedModify?: boolean,
  ) {
    if (msg.conversationType !== 'chatRoom') {
      let cvsId = '';
      if (isReceivedModify) {
        cvsId = msg.conversationType === 'groupChat' ? msg.to : msg.from || '';
      } else {
        cvsId = msg.to;
      }
      const conversationType = msg.conversationType as ChatType;
      this.rootStore.pinnedMessagesStore.modifyPinnedMessage(conversationType, cvsId, msg);
      const msgIndex = this.message[conversationType][cvsId].findIndex(
        //@ts-ignore
        msgItem => msgItem.msgLocalId === messageId || msgItem.msgServerId === messageId,
      );
      if (msgIndex > -1) {
        const msgItem = this.message[conversationType][cvsId][msgIndex];
        if (
          msg.type === 'text' &&
          msgItem.type === 'text' &&
          'content' in msg.body &&
          'content' in msgItem.body
        ) {
          msgItem.body = { ...msgItem.body, content: msg.body.content };
          msgItem.modifiedInfo = msg.modifiedInfo;
        }
        if (msg.type === 'custom' && msgItem.type === 'custom') {
          msgItem.body = msg.body;
          msgItem.modifiedInfo = msg.modifiedInfo;
          msgItem.ext = msg.ext;
        }
      }
    }
  }

  modifyServerMessage(messageId: string, msg: ChatSDK.ModifiedMsg) {
    if (!messageId || !msg) {
      throw new Error('modifyServerMessage params error');
    }
    const { client } = this.rootStore;
    return client.chatManager
      .modifyMessage({
        conversationId: msg.conversationId,
        conversationType: msg.conversationType,
        messageId,
        message: {
          type: 'text',
          body: { content: msg.body && 'content' in msg.body ? msg.body.content : '' },
          ext: msg.ext,
        },
      })
      .then(sent => {
        const content =
          sent.body && 'content' in sent.body
            ? (sent.body.content as string)
            : msg.body && 'content' in msg.body
            ? msg.body.content
            : '';
        this.modifyLocalMessage(messageId, {
          ...msg,
          body: { ...(msg.body || {}), content },
        });
        eventHandler.dispatchSuccess('modifyMessage');
      })
      .catch(err => {
        eventHandler.dispatchError('modifyMessage', err);
      });
  }

  setSelectedMessage(
    cvs: CurrentConversation,
    selectedData: {
      selectable: boolean;
      selectedMessage: (ChatSDK.MessageBody | NoticeMessageBody)[];
    },
  ) {
    this.selectedMessage[cvs.conversationType as 'singleChat' | 'groupChat'][cvs.conversationId] =
      selectedData;
  }

  setTyping(cvs: CurrentConversation, typing: boolean) {
    if (cvs.conversationType !== 'singleChat') return console.warn('typing is only for singleChat');

    this.typing[cvs.conversationId] = typing;
  }

  sendTypingCmd(cvs: CurrentConversation) {
    const msg = this.rootStore.client.chatManager.createCmdMessage({
      conversationId: cvs.conversationId,
      conversationType: cvs.conversationType,
      action: 'TypingBegin',
      isChatThread: false,
    });
    sendThroughClient(this.rootStore.client, msg)
      .then(() => {
        // console.log('send cmd success');
      })
      .catch((err: ChatSDK.ErrorEvent) => {
        eventHandler.dispatchError('sendMessage', err);
      });
  }

  setHoldingStatus(status: boolean) {
    this.holding = status;
  }

  setUnreadMessageCount(count: number) {
    this.unreadMessageCount = count;
  }

  shiftBroadcastMessage() {
    this.message.broadcast.shift();
  }

  sendReadAck(messageId: string, to: string) {
    if (!messageId || !to) {
      return console.error(`Invalid parameter, messageId: ${messageId}, to: ${to}`);
    }

    return this.rootStore.client.chatManager.sendMessageReadReceipts({
      conversationId: to,
      conversationType: 'singleChat',
      messageIds: [messageId],
    });
  }

  clear() {
    this.message = {
      singleChat: {},
      groupChat: {},
      byId: new Map(),
      chatRoom: {},
      broadcast: [],
    };

    this.selectedMessage = {
      singleChat: {},
      groupChat: {},
    };
    this.currentCVS = {} as CurrentConversation;
    this.repliedMessage = null;
    this.typing = {};
  }
}

export default MessageStore;
