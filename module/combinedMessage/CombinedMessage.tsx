import React, { ReactNode, useState, useContext } from 'react';
import BaseMessage, { BaseMessageProps, renderUserProfileProps } from '../baseMessage';
import type { Message } from 'agora-chat';
import { ChatSDK, readUserId } from '../SDK';
import rootStore from '../store/index';
import { getCvsIdFromMessage } from '../utils';
import classNames from 'classnames';
import { ConfigContext } from '../../component/config/index';
import './style/style.scss';
import Icon from '../../component/icon';
import Modal from '../../component/modal';
import { TextMessage } from '../textMessage';
import ImageMessage from '../imageMessage';
import FileMessage from '../fileMessage';
import AudioMessage from '../audioMessage';
import UserCardMessage from '../userCardMessage';
import VideoMessage from '../videoMessage';
import { observer } from 'mobx-react-lite';
import Loading from '../../component/loading';
import { useTranslation } from 'react-i18next';
import { RootContext } from '../store/rootContext';
import { BaseMessageType } from '../baseMessage/BaseMessage';
import type {
  AudioMessageType,
  ImageMessageType,
  TextMessageType,
  FileMessageType,
  CustomMessageType,
  VideoMessageType,
} from '../types/messageType';
import { usePinnedMessage } from '../hooks/usePinnedMessage';
export interface CombinedMessageProps extends BaseMessageProps {
  prefix?: string;
  className?: string;
  // @ts-ignore
  combinedMessage: ChatSDK.CombineMsgBody & {
    bySelf?: boolean;
    messages?: (BaseMessageType & { bySelf: boolean })[];
    messageList?: (BaseMessageType & { bySelf?: boolean })[];
  };
  style?: React.CSSProperties;
  nickName?: string;
  type?: 'primary' | 'secondly';
  bubbleClass?: string;
  // @ts-ignore
  onShowDetail?: (msg: ChatSDK.CombineMsgBody) => void;
  renderUserProfile?: (props: renderUserProfileProps) => React.ReactNode;
  showSummary?: boolean; // whether show summary
  onlyContent?: boolean; // only show message content
}

const CombinedMessage = (props: CombinedMessageProps) => {
  const {
    combinedMessage,
    style,
    nickName,
    bubbleClass,
    prefix: customizePrefixCls,
    className,
    renderUserProfile,
    thread,
    showSummary = true,
    onlyContent = false,
    onClick,
    ...others
  } = props;
  //   combinedMessage = comMsg;
  let { bySelf, from, reactions, body } = combinedMessage;
  const time = combinedMessage.timestamp;
  const title = body?.title;
  const summary = body?.summary;
  const conversationId = getCvsIdFromMessage(combinedMessage);
  const { pinMessage } = usePinnedMessage({
    conversation: {
      conversationId: conversationId,
      conversationType: combinedMessage.conversationType,
    },
  });
  if (typeof bySelf == 'undefined') {
    bySelf = from == readUserId(rootStore.client);
  }
  let type = props.type;
  if (!type) {
    type = bySelf ? 'primary' : 'secondly';
  }
  const { t } = useTranslation();
  const handleReplyMsg = () => {
    // TODO: reply message add combine type
    rootStore.messageStore.setRepliedMessage(combinedMessage);
  };

  const handleDeleteMsg = () => {
    const conversationId = getCvsIdFromMessage(combinedMessage);
    rootStore.messageStore.deleteMessage(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      combinedMessage.msgServerId || combinedMessage.msgLocalId,
    );
  };

  let repliedMsg: undefined | ChatSDK.MessageBody;
  if (combinedMessage.ext?.msgQuote) {
    repliedMsg = combinedMessage;
  }

  const handleClickEmoji = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(combinedMessage);
    rootStore.messageStore.addReaction(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      combinedMessage.msgServerId || combinedMessage.msgLocalId,
      emojiString,
    );
  };

  const handleDeleteEmoji = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(combinedMessage);
    rootStore.messageStore.deleteReaction(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      combinedMessage.msgServerId || combinedMessage.msgLocalId,
      emojiString,
    );
  };

  const handleShowReactionUserList = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(combinedMessage);
    reactions?.forEach(
      (item: { reaction: string; count: number; userList: string[]; isAddedBySelf?: boolean }) => {
        if (item.reaction === emojiString) {
          if (item.count > 3 && item.userList.length <= 3) {
            rootStore.messageStore.getReactionUserList(
              {
                conversationType: combinedMessage.conversationType,
                conversationId: conversationId,
              },
              // @ts-ignore
              combinedMessage.msgServerId || combinedMessage.msgLocalId,
              emojiString,
            );
          }

          if (item.isAddedBySelf) {
            const index = item.userList.indexOf(readUserId(rootStore.client));
            if (index > -1) {
              const findItem = item.userList.splice(index, 1)[0];
              item.userList.unshift(findItem);
            } else {
              item.userList.unshift(readUserId(rootStore.client));
            }
          }
        }
      },
    );
  };

  const handleRecallMessage = () => {
    const conversationId = getCvsIdFromMessage(combinedMessage);
    rootStore.messageStore.recallMessage(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      combinedMessage.msgServerId || combinedMessage.msgLocalId,
      combinedMessage.isChatThread,
      true,
    );
  };
  const { getPrefixCls } = React.useContext(ConfigContext);
  const prefixCls = getPrefixCls('message-combine', customizePrefixCls);
  const context = useContext(RootContext);
  const { theme, features } = context;
  const themeMode = theme?.mode || 'light';
  const classString = classNames(
    prefixCls,
    {
      [`${prefixCls}-secondly`]: type == 'secondly',
      [`${prefixCls}-primary`]: type == 'primary',
      [`${prefixCls}-${themeMode}`]: !!themeMode,
    },
    className,
  );

  const [detailContent, setDetailContent] = useState<ReactNode>(
    <Loading size={48} visible={true} />,
  );

  const createDetailContent = (data: (BaseMessageType & { bySelf: boolean })[]) => {
    const node = data.map(msg => {
      let content;
      msg.bySelf = false;
      switch (msg?.type) {
        case 'text':
          content = (
            <TextMessage
              select={false}
              customAction={{ visible: false }}
              reaction={false}
              key={msg.msgLocalId || msg.msgServerId}
              bubbleType="none"
              textMessage={msg as TextMessageType}
              direction="ltr"
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;
        case 'image':
          content = (
            <ImageMessage
              select={false}
              imageMessage={msg as ImageMessageType}
              direction="ltr"
              key={msg.msgLocalId || msg.msgServerId}
              reaction={false}
              customAction={{ visible: false }}
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;
        case 'file':
          content = (
            <FileMessage
              select={false}
              key={msg.msgLocalId || msg.msgServerId}
              fileMessage={msg as FileMessageType}
              direction="ltr"
              type="secondly"
              reaction={false}
              customAction={{ visible: false }}
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;
        case 'voice':
          content = (
            <AudioMessage
              select={false}
              key={msg.msgLocalId || msg.msgServerId}
              audioMessage={msg as AudioMessageType}
              type="secondly"
              reaction={false}
              customAction={{ visible: false }}
              direction="ltr"
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;
        case 'video':
          content = (
            <VideoMessage
              select={false}
              key={msg.msgLocalId || msg.msgServerId}
              videoMessage={msg as VideoMessageType & ChatSDK.VideoMsgBody}
              direction="ltr"
              type="secondly"
              reaction={false}
              customAction={{ visible: false }}
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;
        case 'custom':
          if (msg.body && 'event' in msg.body && msg.body.event == 'userCard') {
            content = (
              <UserCardMessage
                select={false}
                key={msg.msgLocalId || msg.msgServerId}
                customMessage={msg as CustomMessageType}
                direction="ltr"
                type="secondly"
                reaction={false}
                customAction={{ visible: false }}
                thread={false}
                renderUserProfile={renderUserProfile}
                showNicknamesForAllMessages={true}
              />
            );
          } else {
            content = (
              <TextMessage
                select={false}
                key={msg.msgLocalId || msg.msgServerId}
                bubbleType="none"
                textMessage={msg as unknown as TextMessageType}
                direction="ltr"
                thread={false}
                renderUserProfile={renderUserProfile}
                showNicknamesForAllMessages={true}
              >
                {t('customMessage') as string}
              </TextMessage>
            );
          }
          break;
        case 'combine':
          content = (
            <CombinedMessage
              select={false}
              key={msg.msgLocalId || msg.msgServerId}
              combinedMessage={msg as CombinedMessageProps['combinedMessage']}
              direction="ltr"
              type="secondly"
              reaction={false}
              customAction={{ visible: false }}
              thread={false}
              renderUserProfile={renderUserProfile}
              showNicknamesForAllMessages={true}
            />
          );
          break;

        default:
          content = null;
          break;
      }

      return content;
    });
    setDetailContent(node);
  };

  const showCombinedMsgs = () => {
    const preventDefault = onClick?.(combinedMessage);
    if (preventDefault === true) {
      return;
    }
    setModalOpen(true);
    if (combinedMessage.body?.messageList) {
      createDetailContent(
        combinedMessage.body.messageList as (BaseMessageType & { bySelf: boolean })[],
      );
      return;
    }
    rootStore.client.chatManager
      .downloadAndParseCombineMessage({
        message: combinedMessage as unknown as Message,
      })
      .then((data: any) => {
        if (combinedMessage.body) {
          combinedMessage.body = { ...combinedMessage.body, messageList: data };
        }
        createDetailContent(data);

        // 消息是发给自己的单聊消息，回复read ack， 引用、转发的消息、已经是read状态的消息，不发read ack
        if (
          combinedMessage.conversationType == 'singleChat' &&
          combinedMessage.from != readUserId(rootStore.client) &&
          // @ts-ignore
          combinedMessage.status != 'read' &&
          !combinedMessage.isChatThread &&
          combinedMessage.to == readUserId(rootStore.client)
        ) {
          rootStore.messageStore.sendReadAck(
            combinedMessage.msgServerId || combinedMessage.msgLocalId,
            combinedMessage.from || '',
          );
        }
      })
      .catch(() => {
        setDetailContent(<div>download message failed</div>);
      });
  };
  const [modalOpen, setModalOpen] = useState(false);

  const handleSelectMessage = () => {
    const selectable =
      // @ts-ignore
      rootStore.messageStore.selectedMessage[combinedMessage.conversationType][conversationId]
        ?.selectable;
    if (selectable) return; // has shown checkbox

    rootStore.messageStore.setSelectedMessage(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      {
        selectable: true,
        selectedMessage: [],
      },
    );
  };

  const handleResendMessage = () => {
    rootStore.messageStore.sendMessage(combinedMessage);
  };

  const select =
    // @ts-ignore
    rootStore.messageStore.selectedMessage[combinedMessage.conversationType][conversationId]
      ?.selectable;

  const handleMsgCheckChange = (checked: boolean) => {
    const checkedMessages =
      // @ts-ignore
      rootStore.messageStore.selectedMessage[combinedMessage.conversationType][conversationId]
        ?.selectedMessage;

    let changedList = checkedMessages;
    if (checked) {
      changedList.push(combinedMessage);
    } else {
      // @ts-ignore
      changedList = checkedMessages.filter(item => {
        // @ts-ignore
        return !(
          item.msgLocalId == combinedMessage.msgLocalId ||
          item.msgServerId == combinedMessage.msgServerId
        );
      });
    }
    rootStore.messageStore.setSelectedMessage(
      {
        conversationType: combinedMessage.conversationType,
        conversationId: conversationId,
      },
      {
        selectable: true,
        selectedMessage: changedList,
      },
    );
  };

  // @ts-ignore
  const _thread =
    // @ts-ignore
    combinedMessage.conversationType == 'groupChat' &&
    thread &&
    // @ts-ignore
    !combinedMessage.chatThread &&
    !combinedMessage.isChatThread;

  // open thread panel to create thread
  const handleCreateThread = () => {
    rootStore.threadStore.setCurrentThread({
      visible: true,
      creating: true,
      originalMessage: combinedMessage,
    });
    rootStore.threadStore.setThreadVisible(true);
  };

  // join the thread
  const handleClickThreadTitle = () => {
    rootStore.threadStore.joinChatThread(combinedMessage.chatThreadOverview?.chatThreadId || '');
    rootStore.threadStore.setCurrentThread({
      visible: true,
      creating: false,
      originalMessage: combinedMessage,
      info: combinedMessage.chatThreadOverview as unknown as ChatSDK.ThreadChangeInfo,
    });
    rootStore.threadStore.setThreadVisible(true);

    rootStore.threadStore.getChatThreadDetail(
      combinedMessage?.chatThreadOverview?.chatThreadId || '',
    );
  };

  const handlePinMessage = () => {
    //@ts-ignore
    pinMessage(combinedMessage.msgServerId || combinedMessage.msgLocalId);
  };

  return (
    <>
      {!onlyContent ? (
        <BaseMessage
          id={combinedMessage.msgLocalId}
          message={combinedMessage}
          direction={bySelf ? 'rtl' : 'ltr'}
          time={time}
          nickName={nickName}
          bubbleType={type}
          className={bubbleClass}
          onReplyMessage={handleReplyMsg}
          onDeleteMessage={handleDeleteMsg}
          repliedMessage={repliedMsg}
          reactionData={reactions}
          onAddReactionEmoji={handleClickEmoji}
          onDeleteReactionEmoji={handleDeleteEmoji}
          onShowReactionUserList={handleShowReactionUserList}
          onRecallMessage={handleRecallMessage}
          renderUserProfile={renderUserProfile}
          //   onTranslateMessage={handleTranslateMessage}

          onSelectMessage={handleSelectMessage}
          onResendMessage={handleResendMessage}
          select={select}
          onMessageCheckChange={handleMsgCheckChange}
          onCreateThread={handleCreateThread}
          thread={_thread}
          chatThreadOverview={combinedMessage.chatThreadOverview}
          onClickThreadTitle={handleClickThreadTitle}
          onPinMessage={handlePinMessage}
          {...others}
        >
          <div className={classString} style={style}>
            <div className={`${prefixCls}-title`} onClick={showCombinedMsgs}>
              <Icon className={`${prefixCls}-icon`} type="TIME" width={20} height={20}></Icon>
              <p>{title}</p>
              {showSummary && (
                <Icon
                  className={`${prefixCls}-icon`}
                  type="ARROW_RIGHT"
                  width={20}
                  height={20}
                ></Icon>
              )}
            </div>
            {showSummary && (
              <>
                <span className={`${prefixCls}-line`}></span>
                <div className={`${prefixCls}-content`}>{summary}</div>
              </>
            )}
          </div>
        </BaseMessage>
      ) : (
        <div className={classString} style={style}>
          <div className={`${prefixCls}-title`} onClick={showCombinedMsgs}>
            <Icon className={`${prefixCls}-icon`} type="TIME" width={20} height={20}></Icon>
            <p>{title}</p>
            {showSummary && (
              <Icon
                className={`${prefixCls}-icon`}
                type="ARROW_RIGHT"
                width={20}
                height={20}
              ></Icon>
            )}
          </div>
          {showSummary && (
            <>
              <span className={`${prefixCls}-line`}></span>
              <div className={`${prefixCls}-content`}>{summary}</div>
            </>
          )}
        </div>
      )}
      <Modal
        open={modalOpen}
        title={t('chatHistory')}
        footer=""
        onCancel={() => {
          setModalOpen(false);
        }}
      >
        <div className={`${prefixCls}-detail`}>{detailContent}</div>
      </Modal>
    </>
  );
};
const CombinedMessageOut = observer(CombinedMessage);
CombinedMessageOut.displayName = 'CombinedMessage';
export default CombinedMessageOut;
