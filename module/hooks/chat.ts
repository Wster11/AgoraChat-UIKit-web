import { useCallback, useEffect, MutableRefObject, useContext } from 'react';
import { ChatSDK, readUserId } from 'module/SDK';
import { fromSdkMessage } from '../sdkMessage';
import { RootContext } from '../store/rootContext';
import { useClient } from './useClient';
import { getStore } from '../store';
import { getCvsIdFromMessage, getGroupItemFromGroupsById } from '../utils';
import { useGroupMembersAttributes } from '../hooks/useAddress';
import { BaseMessageType } from '../baseMessage/BaseMessage';
import ts from 'typescript';
import { ProviderProps } from '../store/Provider';
import { runInAction } from 'mobx';

const useEventHandler = (props: ProviderProps) => {
  const { initConfig, features } = props;
  const rootStore = getStore();
  const { messageStore, threadStore, conversationStore, addressStore } = rootStore;
  const client = rootStore.client;
  const { useUserInfo } = initConfig;

  useEffect(() => {
    const receive = (message: Parameters<typeof fromSdkMessage>[0]) => {
      const localMessage = fromSdkMessage(message);
      if (localMessage.type === 'cmd') {
        const conversationId = getCvsIdFromMessage(localMessage as BaseMessageType);
        const cvs = {
          conversationType: localMessage.conversationType,
          conversationId,
        };
        switch (localMessage.action) {
          case 'TypingBegin':
            messageStore.setTyping(cvs, true);
            return;
          case 'TypingEnd':
            messageStore.setTyping(cvs, false);
            return;
          default:
            break;
        }
      }
      messageStore.receiveMessage(localMessage);
    };

    client?.addEventHandler?.('UIKitConnection', {
      onConnected: () => {
        rootStore.setLoginState(true);
      },
      onDisconnected: () => {
        rootStore.setLoginState(false);
      },
      onSyncDataFinished: payload => {
        if (payload.status !== 'success') return;
        if (payload.dataType === 'contact') {
          addressStore.setContacts(
            client.contactManager.getContacts().map(item => ({
              userId: item.userId,
              nickname: item.remark || '',
              remark: item.remark,
            })),
          );
          return;
        }
        if (payload.dataType === 'group') {
          addressStore.setGroups(
            client.groupManager.getJoinedGroupList().map(group => ({
              groupid: group.groupId,
              groupname: group.name,
            })) as any,
          );
        }
      },
    });

    client.chatManager?.addEventHandler('UIKitMessage', {
      onMessage: receive,
      onConversationListUpdate: update => {
        if (update.reason === 'conversation') {
          conversationStore.syncSdkConversations(update);
        }
      },
      onMessageDelivered: message => {
        messageStore.updateMessageStatus(message.messageId, 'received');
      },
      onMessageReadReceipts: receipts => {
        receipts.forEach(receipt => {
          receipt.messageIds.forEach(messageId => {
            messageStore.updateMessageStatus(messageId, 'read');
          });
        });
      },
      onMessageRecalled: message => {
        messageStore.recallMessage(
          {
            conversationType: message.conversationType,
            conversationId: message.conversationId,
          },
          message.messageId,
        );
      },
      onReactionChanged: data => {
        rootStore.messageStore.updateReactions(
          {
            conversationType: data.conversationType,
            conversationId: data.conversationId,
          },
          data.messageId,
          data.reactions as any,
        );
      },
      onMessageUpdated: event => {
        const localMessage = fromSdkMessage({
          ...event.message,
          conversationId: event.conversationId,
          conversationType: event.conversationType,
          msgLocalId: event.messageId,
          to: event.conversationId,
        } as Parameters<typeof fromSdkMessage>[0]);
        getStore().messageStore.modifyLocalMessage(event.messageId, localMessage, true);
      },
      onPinnedMessageChanged: message => {
        const { messageId, conversationType, conversationId, operation, pinTime, operatorId } =
          message;
        const time = pinTime ?? Date.now();
        switch (operation) {
          case 'pin':
            getStore().pinnedMessagesStore.updatePinnedMessage(
              conversationType,
              conversationId,
              messageId,
              time,
              operatorId || '',
            );
            getStore().pinnedMessagesStore.pushPinNoticeMessage({
              conversationId,
              conversationType,
              operatorId: operatorId || '',
              noticeType: 'pin',
              time,
            });
            // Only one message is allowed to be pinned in the chat room
            if (conversationType === 'chatRoom') {
              const pinedMsg = getStore().messageStore.message[conversationType][
                conversationId
                //@ts-ignore
              ].find(
                item => (item.msgServerId === messageId || item.msgLocalId === messageId) && item,
              );
              if (pinedMsg) {
                getStore().pinnedMessagesStore.clearPinnedMessages(
                  conversationType,
                  conversationId,
                );
                getStore().pinnedMessagesStore.pushPinnedMessage(conversationType, conversationId, {
                  operatorId: operatorId,
                  pinTime: time,
                  message: pinedMsg as ChatSDK.TextMsgBody,
                });
              }
            }
            break;
          case 'unpin':
            getStore().pinnedMessagesStore.deletePinnedMessage(
              conversationType,
              conversationId,
              messageId,
            );
            getStore().pinnedMessagesStore.pushPinNoticeMessage({
              conversationId,
              conversationType,
              operatorId: operatorId || '',
              noticeType: 'unpin',
              time,
            });
            break;
          default:
            break;
        }
      },
    });

    client.groupManager?.addEventHandler('UIKitGroup', {
      onGroupMemberAttributeChanged: message => {
        if (message.user?.userId) {
          addressStore.setGroupMemberAttributes(
            message.groupId,
            message.user.userId,
            message.attribute,
          );
        }
      },
      onAdminAdded: message => {
        const groupItem = getGroupItemFromGroupsById(message.groupId);
        const userId = message.administrator?.userId;
        if (groupItem && userId) {
          addressStore.setGroupAdmins(message.groupId, [...(groupItem.admins || []), userId]);
        }
      },
      onAdminRemoved: message => {
        const groupItem = getGroupItemFromGroupsById(message.groupId);
        const userId = message.administrator?.userId;
        if (groupItem && userId) {
          addressStore.setGroupAdmins(
            message.groupId,
            (groupItem.admins || []).filter(item => item !== userId),
          );
        }
      },
      onMembersJoined: message => {
        const groupItem = getGroupItemFromGroupsById(message.groupId);
        const memberIds = message.members.map(member => member.userId);
        if (groupItem?.members) {
          addressStore.setGroupMembers(
            message.groupId,
            memberIds.map(member => ({ member })) as any,
          );
          useGroupMembersAttributes(message.groupId, memberIds);
        }
      },
      onMembersExited: message => {
        const groupItem = getGroupItemFromGroupsById(message.groupId);
        message.members.forEach(member => {
          if (groupItem?.members) {
            addressStore.removeGroupMember(message.groupId, member.userId);
          }
          if (groupItem?.admins?.includes(member.userId)) {
            addressStore.setGroupAdmins(
              message.groupId,
              groupItem.admins.filter(item => item !== member.userId),
            );
          }
        });
      },
      onAutoAcceptInvitationFromGroup: message => {
        addressStore.setGroups([
          {
            groupid: message.groupId,
            groupname: '',
          },
        ]);
      },
      onGroupDestroyed: message => {
        addressStore.removeGroupFromContactList(message.groupId);
      },
      onOwnerChanged: message => {
        if (message.newOwner?.userId) {
          addressStore.setGroupOwner(message.groupId, message.newOwner.userId);
        }
      },
      onUserRemoved: message => {
        if (readUserId(client)) {
          addressStore.removeGroupFromContactList(message.groupId);
        }
      },
    });

    client.presenceManager?.addEventHandler('UIKitPresence', {
      onPresenceStatusChange: message => {
        if (features?.conversationList?.item?.presence == false) return;
        message.length > 0 &&
          message.forEach(presenceInfo => {
            const appUserInfo = addressStore.appUsersInfo;
            if (appUserInfo[presenceInfo.userId]) {
              const detailList = presenceInfo.statusDetails;
              let isOnline = false;
              detailList.forEach(item => {
                if (item.status === 1) {
                  isOnline = true;
                }
              });

              runInAction(() => {
                appUserInfo[presenceInfo.userId].isOnline = isOnline;
                appUserInfo[presenceInfo.userId].presenceExt = presenceInfo.ext;
                addressStore.setAppUserInfo({ ...appUserInfo });
              });
            }
          });
        const changeList = message.map(item => {
          const status: Record<string, string> = {};
          item.statusDetails.forEach(statusDetail => {
            status[statusDetail.device] = String(statusDetail.status);
          });
          return {
            ...item,
            uid: item.userId,
            status: status,
            expiry: item.expire,
            last_time: item.lastTime,
            presenceExt: item.ext,
          };
        });
        conversationStore.setOnlineStatus(changeList);
      },
    });

    client.chatThreadManager?.addEventHandler('UIKitThread', {
      onChatThreadCreated: message => {
        threadStore.updateThreadInfo({
          operation: 'create',
          chatThreadId: message.chatThreadId,
          parentId: message.parentId,
          messageId: message.messageId,
          operator: message.operatorId,
          name: message.chatThreadName,
        } as ChatSDK.ThreadChangeInfo);
      },
      onChatThreadUpdated: message => {
        threadStore.updateThreadInfo({
          operation: 'update',
          chatThreadId: message.chatThreadId,
          parentId: message.parentId,
          messageId: message.messageId,
          operator: message.operatorId,
          name: message.chatThreadName,
          lastMessage: message.lastMessage,
        } as ChatSDK.ThreadChangeInfo);
      },
      onChatThreadDestroyed: message => {
        threadStore.updateThreadInfo({
          operation: 'destroy',
          chatThreadId: message.chatThreadId,
          parentId: message.parentId,
          operator: message.operatorId,
        } as ChatSDK.ThreadChangeInfo);
      },
      onChatThreadUserRemoved: message => {
        if (
          message.memberId == readUserId(client) &&
          threadStore.currentThread?.info?.chatThreadId == message.chatThreadId
        ) {
          threadStore.setThreadVisible(false);
        }
        threadStore.updateThreadInfo({
          operation: 'userRemove',
          chatThreadId: message.chatThreadId,
          parentId: message.parentId,
          userName: message.memberId,
          operator: message.operatorId,
        } as ChatSDK.ThreadChangeInfo);
      },
    });

    client.contactManager?.addEventHandler('UIKitContact', {
      onContactInvited: message => {
        addressStore.addContactRequest({
          ...message,
          type: 'subscribe',
          requestStatus: 'pending',
        });
        if (useUserInfo) {
          addressStore.getUserInfo(message.from);
        }
      },
      onContactDeleted: message => {
        addressStore.deleteContactFromContactList(message.from);
      },
      onContactAdded: message => {
        const presence = features?.conversationList?.item?.presence ?? false;
        addressStore.addContactToContactList(message.from, presence);
      },
      onContactAgreed: message => {
        const presence = features?.conversationList?.item?.presence ?? false;
        addressStore.addContactToContactList(message.from, presence);
      },
    });

    client.chatManager?.addEventHandler('UIKitMultiDevice', {
      onMultiDeviceConversation: message => {
        if (
          message.operation !== 'CONVERSATION_MUTE_INFO_CHANGED' ||
          !('conversationId' in message)
        ) {
          return;
        }
        const silent = message.remindType != null && message.remindType !== 'NONE';
        const cvs = {
          conversationType: (message.conversationType || 'singleChat') as
            | 'singleChat'
            | 'groupChat',
          conversationId: message.conversationId,
        };
        rootStore.conversationStore.setSilentModeForConversationSync(cvs, silent);
        rootStore.addressStore.setSilentModeForConversationSync(cvs, silent);
      },
    });

    client.chatRoomManager?.addEventHandler('UIKitChatroom', {
      onMembersJoined: message => {
        const room = addressStore.chatroom.find(item => item.id === message.chatRoomId);
        const current = Number(room?.affiliations_count || 0);
        addressStore.updateChatroomMemberCount(
          message.chatRoomId,
          current + message.members.length,
        );
      },
      onMembersExited: message => {
        const room = addressStore.chatroom.find(item => item.id === message.chatRoomId);
        const current = Number(room?.affiliations_count || 0);
        addressStore.updateChatroomMemberCount(
          message.chatRoomId,
          Math.max(0, current - message.members.length),
        );
      },
    });

    return () => {
      client?.removeEventHandler?.('UIKitConnection');
      client.chatManager?.removeEventHandler('UIKitMessage');
      client.chatManager?.removeEventHandler('UIKitMultiDevice');
      client.groupManager?.removeEventHandler('UIKitGroup');
      client.presenceManager?.removeEventHandler('UIKitPresence');
      client.chatThreadManager?.removeEventHandler('UIKitThread');
      client.contactManager?.removeEventHandler('UIKitContact');
      client.chatRoomManager?.removeEventHandler('UIKitChatroom');
    };
  }, [client]);
};

export { useEventHandler };
