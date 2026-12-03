import { readUserId } from '../SDK';
import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import './style/style.scss';
import { ConfigContext } from '../../component/config/index';
import Avatar from '../../component/avatar';
import { getStore } from '../store/index';
import { observer } from 'mobx-react-lite';
import { getUsersInfo } from '../utils/index';
import Button from '../../component/button';
import Icon from '../../component/icon';
import rootStore from '../store/index';
import { useTranslation } from 'react-i18next';
import { RootContext } from '../store/rootContext';
export interface UserProfileProps {
  prefix?: string;
  className?: string;
  style?: React.CSSProperties;
  userId: string;
}

const UserProfile = (props: UserProfileProps) => {
  const { prefix: customizePrefixCls, className, style, userId } = props;
  const { addressStore } = getStore();
  const { getPrefixCls } = React.useContext(ConfigContext);
  const prefixCls = getPrefixCls('user-profile', customizePrefixCls);
  const classString = classNames(prefixCls, className);
  const { avatarurl, nickname, isOnline } = addressStore.appUsersInfo?.[userId] || {};
  const { t } = useTranslation();
  const { conversationStore } = rootStore;
  const context = React.useContext(RootContext);
  const { initConfig } = context;
  const { useUserInfo } = initConfig;
  useEffect(() => {
    if (!addressStore.appUsersInfo?.[userId] && useUserInfo) {
      getUsersInfo({
        userIdList: [userId],
      }).catch(err => {
        console.warn('get getUsersInfo failed', err);
      });
    }
  }, []);
  const isContact = addressStore.contacts.some(item => item.userId === userId);

  // start message
  const handleClickMessage = () => {
    conversationStore.addConversation({
      conversationType: 'singleChat',
      conversationId: userId,
      conversationName: nickname,
      lastMessage: {
        msgLocalId: '',
        msgServerId: '',
        from: '',
        to: userId,
        sender: { userId: '' },
        conversationId: userId,
        conversationType: 'singleChat',
        type: 'text',
        sendStatus: 'sent',
        ext: {},
        timestamp: Date.now(),
        body: { content: '' },
      },
      unreadCount: 0,
    });
    conversationStore.setCurrentCvs({
      conversationType: 'singleChat',
      conversationId: userId,
      conversationName: nickname,
    });
  };

  // add contact
  const addContact = () => {
    setDisabled(true);
    addressStore.acceptContactInvite(userId);
  };

  const [disabled, setDisabled] = useState(false);
  return (
    <div className={classString} style={style}>
      <Avatar size={80} isOnline={isOnline} src={avatarurl}>
        {userId}
      </Avatar>
      <div className={`${prefixCls}-nick`}>{nickname}</div>
      <div className={`${prefixCls}-id`}>
        {t('user')} ID: {userId}
      </div>
      {isContact ? (
        <Button type="primary" className={`${prefixCls}-action-btn`} onClick={handleClickMessage}>
          <div className={`${prefixCls}-action`}>
            <Icon type="BUBBLE_FILL" width={24} height={24}></Icon>
            {t('message')}
          </div>
        </Button>
      ) : userId == readUserId(rootStore.client) ? null : (
        <Button
          type="primary"
          className={`${prefixCls}-action-btn`}
          onClick={addContact}
          disabled={disabled}
        >
          <div className={`${prefixCls}-action`}>
            <Icon type="BUBBLE_FILL" width={24} height={24}></Icon>
            {t('addContact')}
          </div>
        </Button>
      )}
    </div>
  );
};

const UserProfileOut = observer(UserProfile);
UserProfileOut.displayName = 'UserProfile';
export default UserProfileOut;
