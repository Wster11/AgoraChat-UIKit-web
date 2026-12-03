import type { WithManagers } from 'agora-chat';
import {
  ChatClient,
  ChatManager,
  ChatRoomManager,
  ChatThreadManager,
  ContactManager,
  GroupManager,
  PresenceManager,
  PushManager,
  UserInfoManager,
  setConsoleLogEnabled,
} from 'agora-chat';

export const UIKIT_MANAGERS = [
  ChatManager,
  ContactManager,
  GroupManager,
  ChatRoomManager,
  PresenceManager,
  PushManager,
  ChatThreadManager,
  UserInfoManager,
] as const;

export type UIKitClient = WithManagers<ChatClient, typeof UIKIT_MANAGERS>;

export function readUserId(client?: { getCurrentUserId?: () => string | null } | null) {
  return client?.getCurrentUserId?.() || '';
}

export {
  ChatClient,
  ChatManager,
  ChatRoomManager,
  ChatThreadManager,
  ContactManager,
  GroupManager,
  PresenceManager,
  PushManager,
  UserInfoManager,
  setConsoleLogEnabled,
};

export function messageKey(message: { msgLocalId?: string; msgServerId?: string; id?: string }) {
  return message.msgLocalId || message.msgServerId || message.id || '';
}

type SdkObject = { [key: string]: any };

// Shared type names used across the UIKit. A namespace keeps the existing ChatSDK.X imports.
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace ChatSDK {
  export type AsyncResult = any;
  export type AudioMsgBody = SdkObject;
  export type BaseGroupInfo = SdkObject;
  export type CONVERSATIONTYPE = string;
  export type ChannelMsgBody = SdkObject;
  export type ChatThreadDetail = SdkObject;
  export type ChatThreadLastMessage = SdkObject;
  export type ChatThreadOverview = SdkObject;
  export type CombineMsgBody = SdkObject;
  export type ConfigurableKey = string;
  export type Connection = ChatClient;
  export type ConnectionParameters = SdkObject;
  export type ContactItem = SdkObject;
  export type CreateCustomMsgParameters = SdkObject;
  export type CreateFileMsgParameters = SdkObject;
  export type CreateGroupResult = SdkObject;
  export type CreateImgMsgParameters = SdkObject;
  export type CustomMsgBody = SdkObject;
  export type DeliveryMsgBody = SdkObject;
  export type ErrorEvent = any;
  export type ExcludeAckMessageBody = SdkObject;
  export type FileMsgBody = SdkObject;
  export type GetChatRoomDetailsResult = SdkObject;
  export type GetReactionDetailResult = SdkObject;
  export type GroupDetailInfo = SdkObject;
  export type GroupMember = SdkObject;
  export type ImgMsgBody = SdkObject;
  export type MemberAttributes = SdkObject;
  export type MessageBody = any;
  export type MessagesType = SdkObject;
  export type ModifiedEventMessage = SdkObject;
  export type ModifiedMsg = SdkObject;
  export type ModifiedMsgInfo = SdkObject;
  export type NotificationConMultiDeviceInfo = SdkObject;
  export type PinConversation = SdkObject;
  export type PinnedMessageInfo = SdkObject;
  export type ReadMsgBody = SdkObject;
  export type SILENTMODETYPE = string;
  export type ServerConversations = SdkObject;
  export type SubscribePresence = SdkObject;
  export type TextMsgBody = SdkObject;
  export type ThreadChangeInfo = SdkObject;
  export type UserId = string;
  export type VideoMsgBody = SdkObject;
}
