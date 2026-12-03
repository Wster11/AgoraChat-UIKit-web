import type {
  CombineMessageBody,
  CustomMessageBody,
  FileMessageBody,
  ImageMessageBody,
  Message,
  TextMessageBody,
  VideoMessageBody,
  VoiceMessageBody,
} from 'agora-chat';
export type ChatType = 'singleChat' | 'groupChat' | 'chatRoom';

export type UIMessage = Message & {
  status?: MessageStatus;
  bySelf?: boolean;
  printed?: boolean;
};

export type MessageStatus =
  | 'received'
  | 'read'
  | 'unread'
  | 'sent'
  | 'failed'
  | 'sending'
  | 'default';

export interface FileObj {
  url: string;
  filename: string;
  filetype: string;
  data: File;
}

type MessagePriority = 'high' | 'normal' | 'low';

interface Reaction {
  /** 消息 Reaction，最大长度 128 字符。 */
  reaction: string;
  /** 该 Reaction 的数量。 */
  count: number;
  /** 更新 Reaction 的操作。Reaction 更新后会触发 onReactionChange 回调。*/
  op?: { operator: string; reactionType: 'create' | 'delete' }[];
  /** 添加 Reaction 的用户 ID。 */
  userList: string[];
  /** 当前用户是否添加过此 reaction。
   * - `true`：是；
   * - `false`：否。
   */
  isAddedBySelf?: boolean;
}

interface LastMessage {
  /** 消息 ID */
  id: string;
  /** 发送方的用户 ID */
  from: string;
  /** 接收方的用户 ID */
  to: string;
  /** 消息发送的 Unix 时间戳，单位为毫秒。 */
  timestamp: number;
  /** 消息内容。 */
  payload: any;
}

interface ChatThreadOverview {
  /** 子区 ID。 */
  id: string;
  /** 子区所属群组的 ID。 */
  parentId: string;
  /** 子区名称。 */
  name: string;
  /** 子区的最新一条消息。 */
  lastMessage: LastMessage;
  /** 子区创建的 Unix 时间戳，单位为毫秒。 */
  createTimestamp: number;
  /** 子区概览信息更新的 Unix 时间戳，单位为毫秒。 */
  updateTimestamp: number;
  /** 子区的回复消息数量。 */
  messageCount: number;
}

enum ONLINESTATETYPE {
  /** 离线消息。 */
  OFFLINE = 0,
  /** 在线消息。 */
  ONLINE = 1,
  /** 未知状态。 */
  UNKNOWN = 2,
  /** 未启用消息在线状态。 */
  NONE = 3,
}

export type TextMessageType = UIMessage & { type: 'text'; body: TextMessageBody };
export type ImageMessageType = UIMessage & { type: 'image'; body: ImageMessageBody };
export type FileMessageType = UIMessage & { type: 'file'; body: FileMessageBody };
export type AudioMessageType = UIMessage & { type: 'voice'; body: VoiceMessageBody };
export type VideoMessageType = UIMessage & { type: 'video'; body: VideoMessageBody };
export type CustomMessageType = UIMessage & { type: 'custom'; body: CustomMessageBody };
export type CombineMessageType = UIMessage & { type: 'combine'; body: CombineMessageBody };
