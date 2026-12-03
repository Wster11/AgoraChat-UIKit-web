import React, { useContext } from 'react';
import classNames from 'classnames';
import BaseMessage, { BaseMessageProps, renderUserProfileProps } from '../baseMessage';
import { ConfigContext } from '../../component/config/index';
import Icon, { IconProps } from '../../component/icon';
import './style/style.scss';
import type { FileMessageType } from '../types/messageType';
import Avatar from '../../component/avatar';
import download from '../utils/download';
import rootStore from '../store/index';
import { getCvsIdFromMessage } from '../utils';
import { observer } from 'mobx-react-lite';
import { ChatSDK, readUserId } from '../SDK';
import { RootContext } from '../store/rootContext';
import { usePinnedMessage } from '../hooks/usePinnedMessage';
export interface FileMessageProps extends BaseMessageProps {
  fileMessage: FileMessageType; // 从SDK收到的文件消息
  iconType?: IconProps['type'];
  prefix?: string;
  className?: string;
  style?: React.CSSProperties;
  bubbleClass?: string;
  nickName?: string;
  type?: 'primary' | 'secondly';
  renderUserProfile?: (props: renderUserProfileProps) => React.ReactNode;
}

const FileMessage = (props: FileMessageProps) => {
  let {
    iconType = 'DOC',
    bubbleClass,
    fileMessage,
    shape,
    prefix: customizePrefixCls,
    style,
    type,
    className,
    nickName,
    renderUserProfile,
    thread,
    onClick,
    ...baseMsgProps
  } = props;

  const filename = fileMessage.body?.filename;
  const fileLength = fileMessage.body?.fileLength || 0;
  const { from, reactions, status } = fileMessage;
  const { getPrefixCls } = React.useContext(ConfigContext);
  const prefixCls = getPrefixCls('message-file', customizePrefixCls);
  let { bySelf } = fileMessage;
  const conversationId = getCvsIdFromMessage(fileMessage);
  const context = useContext(RootContext);
  const { rootStore, theme } = context;
  const themeMode = theme?.mode || 'light';
  const { pinMessage } = usePinnedMessage({
    conversation: {
      conversationId: conversationId,
      conversationType: fileMessage.conversationType,
    },
  });
  if (typeof bySelf == 'undefined') {
    bySelf = fileMessage.from === readUserId(rootStore.client);
  }
  if (!type) {
    type = bySelf ? 'primary' : 'secondly';
  }

  const classString = classNames(
    prefixCls,
    {
      [`${prefixCls}-${type}`]: !!type,
      [`${prefixCls}-${themeMode}`]: !!themeMode,
    },
    className,
  );

  const handleClick = () => {
    const preventDefault = onClick && onClick(fileMessage);
    if (preventDefault === true) return;
    fetch(fileMessage.body?.url || '')
      .then(res => {
        return res.blob();
      })
      .then(blob => {
        download(blob, filename);

        // 消息是发给自己的单聊消息，回复read ack， 引用、转发的消息、已经是read状态的消息，不发read ack
        if (
          fileMessage.conversationType == 'singleChat' &&
          fileMessage.from != readUserId(rootStore.client) &&
          // @ts-ignore
          fileMessage.status != 'read' &&
          !fileMessage.isChatThread &&
          fileMessage.to == readUserId(rootStore.client)
        ) {
          rootStore.messageStore.sendReadAck(
            fileMessage.msgServerId || fileMessage.msgLocalId,
            fileMessage.from || '',
          );
        }
      })
      .catch(err => {
        return false;
      });
  };
  const handleReplyMsg = () => {
    rootStore.messageStore.setRepliedMessage(fileMessage);
  };

  const handleDeleteMsg = () => {
    const conversationId = getCvsIdFromMessage(fileMessage);

    rootStore.messageStore.deleteMessage(
      {
        conversationType: fileMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      fileMessage.msgServerId || fileMessage.msgLocalId,
    );
  };

  const handlePinMessage = () => {
    //@ts-ignore
    pinMessage(fileMessage.msgServerId || fileMessage.msgLocalId);
  };

  const handleClickEmoji = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(fileMessage);

    rootStore.messageStore.addReaction(
      {
        conversationType: fileMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      fileMessage.msgServerId || fileMessage.msgLocalId,
      emojiString,
    );
  };

  const handleDeleteEmoji = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(fileMessage);
    rootStore.messageStore.deleteReaction(
      {
        conversationType: fileMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      fileMessage.msgServerId || fileMessage.msgLocalId,
      emojiString,
    );
  };

  const handleShowReactionUserList = (emojiString: string) => {
    const conversationId = getCvsIdFromMessage(fileMessage);
    reactions?.forEach(item => {
      if (item.reaction === emojiString) {
        if (item.count > 3 && item.userList.length <= 3) {
          rootStore.messageStore.getReactionUserList(
            {
              conversationType: fileMessage.conversationType,
              conversationId: conversationId,
            },
            // @ts-ignore
            fileMessage.msgServerId || fileMessage.msgLocalId,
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
    });
  };

  const handleRecallMessage = () => {
    const conversationId = getCvsIdFromMessage(fileMessage);
    rootStore.messageStore.recallMessage(
      {
        conversationType: fileMessage.conversationType,
        conversationId: conversationId,
      },
      // @ts-ignore
      fileMessage.msgServerId || fileMessage.msgLocalId,
      fileMessage.isChatThread,
      true,
    );
  };

  const handleSelectMessage = () => {
    const selectable =
      rootStore.messageStore.selectedMessage[
        fileMessage.conversationType as 'singleChat' | 'groupChat'
      ][conversationId]?.selectable;
    if (selectable) return; // has shown checkbox

    rootStore.messageStore.setSelectedMessage(
      {
        conversationType: fileMessage.conversationType,
        conversationId: conversationId,
      },
      {
        selectable: true,
        selectedMessage: [],
      },
    );
  };

  const handleResendMessage = () => {
    rootStore.messageStore.sendMessage(fileMessage);
  };

  const select =
    rootStore.messageStore &&
    rootStore.messageStore.selectedMessage[
      fileMessage.conversationType as 'singleChat' | 'groupChat'
    ][conversationId]?.selectable;

  const handleMsgCheckChange = (checked: boolean) => {
    const checkedMessages =
      rootStore.messageStore.selectedMessage[
        fileMessage.conversationType as 'singleChat' | 'groupChat'
      ][conversationId]?.selectedMessage;

    let changedList = checkedMessages;
    if (checked) {
      changedList.push(fileMessage);
    } else {
      changedList = checkedMessages.filter(item => {
        // @ts-ignore
        return !(
          item.msgLocalId == fileMessage.msgLocalId || item.msgServerId == fileMessage.msgServerId
        );
      });
    }
    rootStore.messageStore.setSelectedMessage(
      {
        conversationType: fileMessage.conversationType,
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
    fileMessage.conversationType == 'groupChat' &&
    thread &&
    // @ts-ignore
    !fileMessage.chatThread &&
    !fileMessage.isChatThread;

  // open thread panel to create thread
  const handleCreateThread = () => {
    rootStore.threadStore.setCurrentThread({
      visible: true,
      creating: true,
      originalMessage: fileMessage,
    });
    rootStore.threadStore.setThreadVisible(true);
  };

  // join the thread
  const handleClickThreadTitle = () => {
    rootStore.threadStore.joinChatThread(fileMessage.chatThreadOverview?.chatThreadId || '');
    rootStore.threadStore.setCurrentThread({
      visible: true,
      creating: false,
      originalMessage: fileMessage,
      info: fileMessage.chatThreadOverview as unknown as ChatSDK.ThreadChangeInfo,
    });
    rootStore.threadStore.setThreadVisible(true);

    rootStore.threadStore.getChatThreadDetail(fileMessage?.chatThreadOverview?.chatThreadId || '');
  };

  return (
    <BaseMessage
      id={fileMessage.msgLocalId}
      className={bubbleClass}
      message={fileMessage}
      bubbleType={type}
      direction={bySelf ? 'rtl' : 'ltr'}
      shape={shape}
      time={fileMessage.timestamp}
      nickName={nickName}
      onReplyMessage={handleReplyMsg}
      onDeleteMessage={handleDeleteMsg}
      onPinMessage={handlePinMessage}
      reactionData={reactions}
      onAddReactionEmoji={handleClickEmoji}
      onDeleteReactionEmoji={handleDeleteEmoji}
      onShowReactionUserList={handleShowReactionUserList}
      onRecallMessage={handleRecallMessage}
      onSelectMessage={handleSelectMessage}
      onResendMessage={handleResendMessage}
      renderUserProfile={renderUserProfile}
      select={select}
      onMessageCheckChange={handleMsgCheckChange}
      onCreateThread={handleCreateThread}
      thread={_thread}
      chatThreadOverview={fileMessage.chatThreadOverview}
      onClickThreadTitle={handleClickThreadTitle}
      status={status}
      {...baseMsgProps}
    >
      <div className={classString} style={style}>
        <div className={`${prefixCls}-info`}>
          <span onClick={handleClick}>{filename}</span>
          <span>{(fileLength / 1024).toFixed(2)}kb</span>
        </div>
        <div className={`${prefixCls}-icon`}>
          <Icon type={iconType} height="32px" width="32px" color="#ACB4B9"></Icon>
        </div>
      </div>
    </BaseMessage>
  );
};
const FileMessageOut = observer(FileMessage);
FileMessageOut.displayName = 'FileMessage';
export default FileMessageOut;
