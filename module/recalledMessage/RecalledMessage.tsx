import React from 'react';
import { ChatSDK } from 'module/SDK';
import { TextMessage, TextMessageProps } from '../textMessage';
import classNames from 'classnames';
import { ConfigContext } from '../../component/config/index';
import { useTranslation } from 'react-i18next';
import './style/style.scss';
import { BaseMessageType } from '../baseMessage/BaseMessage';
export interface RecalledMessageProps extends TextMessageProps {
  prefixCls?: string;
  className?: string;
  style?: React.CSSProperties;
  message: BaseMessageType;
  onlyContent?: boolean;
}

const RecalledMessage = (props: RecalledMessageProps) => {
  const { message, prefixCls: customizePrefixCls, className, onlyContent, style = {} } = props;

  const { getPrefixCls } = React.useContext(ConfigContext);
  const prefixCls = getPrefixCls('message-recall', customizePrefixCls);
  const classSting = classNames(prefixCls, className);
  // @ts-ignore
  if (!message?.conversationType) {
    return null;
  }
  const { t } = useTranslation();
  const textMessage = {
    ...message,
    type: 'text' as const,
    body: { content: t('unsupportedMessageType') },
  };
  return (
    <TextMessage
      style={style}
      onlyContent={onlyContent}
      customAction={{ visible: false }}
      reaction={false}
      className={classSting}
      bubbleClass={classSting}
      textMessage={textMessage as unknown as TextMessageProps['textMessage']}
    />
  );
};

export { RecalledMessage };
