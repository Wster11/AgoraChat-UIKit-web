import React, { useEffect, ReactNode, memo, useMemo, useRef } from 'react';
import { RootProvider } from './rootContext';
import rootStore from './index';

import { ChatClient, UIKIT_MANAGERS } from '../SDK';
import { useEventHandler } from '../hooks/chat';

import { initReactI18next } from 'react-i18next';
import i18n from 'i18next';
import { resource } from '../../local/resource';
import { hexToHsla, generateColors, isHueValue, isHexColor } from '../utils/color';
import { eventHandler } from '../../eventHandler';

import Online from '../assets/presence/Online2.png';
import Offline from '../assets/presence/Offline2.png';
import Away from '../assets/presence/leave2.png';
import Busy from '../assets/presence/Busy2.png';
import DoNotDisturb from '../assets/presence/Do_not_Disturb2.png';
import Custom from '../assets/presence/custom2.png';

export interface ProviderProps {
  initConfig: {
    userId?: string;
    token?: string;
    password?: string;
    translationTargetLanguage?: string;
    useUserInfo?: boolean;
    msyncUrl?: string;
    restUrl?: string;
    isHttpDNS?: boolean;
    useReplacedMessageContents?: boolean;
    deviceId?: string;
    maxMessages?: number; // 单个会话显示最大消息数，超出后会自动清除，默认200，清除的消息可通过拉取更多消息获取
    isFixedDeviceId?: boolean;
    useOwnUploadFun?: boolean;
  } & (
    | {
        appKey: string;
        appId?: string;
      }
    | {
        appKey?: string;
        appId: string;
      }
  );
  local?: {
    fallbackLng?: string;
    lng?: string;
    resources?: {
      [key: string]: {
        translation: {
          [key: string]: string;
        };
      };
    };
  };
  children?: ReactNode;
  features?: {
    chat?: {
      header?: {
        threadList: boolean;
        moreAction?: boolean;
        clearMessage?: boolean;
        deleteConversation?: boolean;
        audioCall?: boolean;
        videoCall?: boolean;
        pinMessage?: boolean;
      };
      message?: {
        status?: boolean;
        thread?: boolean;
        reaction?: boolean;
        moreAction?: boolean;
        reply?: boolean;
        delete?: boolean;
        recall?: boolean;
        translate?: boolean;
        edit?: boolean;
        select?: boolean;
        forward?: boolean;
        pin?: boolean;
      };
      messageInput?: {
        mention?: boolean;
        typing?: boolean;
        record?: boolean;
        emoji?: boolean;
        moreAction?: boolean;
        file?: boolean;
        picture?: boolean;
        video?: boolean;
        contactCard?: boolean;
      };
    };
    conversationList?: {
      search?: boolean;
      item?: {
        moreAction?: boolean;
        deleteConversation?: boolean;
        pinConversation?: boolean;
        muteConversation?: boolean;
        presence?: boolean;
      };
    };
  };
  reactionConfig?: {
    map: {
      [key: string]: HTMLImageElement;
    };
  };
  theme?: {
    primaryColor?: string | number;
    mode?: 'light' | 'dark';
    avatarShape?: 'circle' | 'square';
    bubbleShape?: 'round' | 'square';
    componentsShape?: 'round' | 'square';
    ripple?: boolean;
  };
  presenceMap?: {
    [key: string]: string | HTMLImageElement;
  };
}
const Provider: React.FC<ProviderProps> = props => {
  const { initConfig, local, features, reactionConfig, theme, presenceMap } = props;
  const {
    appKey,
    appId,
    msyncUrl,
    restUrl,
    useReplacedMessageContents,
    deviceId,
    isFixedDeviceId = true,
    useOwnUploadFun = false,
  } = initConfig;

  const client = useMemo(() => {
    const serverUrls =
      msyncUrl || restUrl
        ? {
            wsUrl: msyncUrl,
            restApiUrl: restUrl,
          }
        : undefined;
    const identity = appKey ? { appKey } : { appId: appId as string };
    return ChatClient.init({
      ...identity,
      useFixedDeviceId: isFixedDeviceId,
      enableDeliveryReceipt: true,
      enableSyncData: ['conversation', 'contact', 'group'],
      useReplacedMessageContents,
      useCustomAttachmentUpload: useOwnUploadFun,
      deviceId,
      serviceConfig: serverUrls ? { serverUrls } : undefined,
      uiKitVersion: '3.0.0',
      managers: UIKIT_MANAGERS,
    });
  }, [appKey, appId]);

  if (rootStore.client !== client) {
    rootStore.setClient(client);
  }

  useEffect(() => {
    rootStore.setInitConfig(initConfig);
  }, [
    initConfig.appId,
    initConfig.appKey,
    initConfig.userId,
    initConfig.token,
    initConfig.translationTargetLanguage,
    initConfig.useUserInfo,
  ]);

  const localConfig = useMemo(() => {
    if (local) {
      return {
        lng: local.lng,
        fallbackLng: local.fallbackLng || 'en',
        resources: local.resources || resource,
      };
    }
    return {
      fallbackLng: 'en',
      lng: 'en',
      resources: resource,
    };
  }, [local]);

  const i18nInitialized = useRef(false);
  // Initialize from the bundled resources before children call useTranslation.
  if (!i18nInitialized.current) {
    i18n.use(initReactI18next).init(localConfig);
    i18nInitialized.current = true;
  }

  useEventHandler(props);

  useEffect(() => {
    if (initConfig.userId && initConfig.token) {
      client
        .login({
          userId: initConfig.userId.toLowerCase(),
          token: initConfig.token,
        })
        .then(() => {
          eventHandler.dispatchSuccess('open');
        })
        .catch(err => {
          eventHandler.dispatchError('open', err);
        });
    } else if (initConfig.userId && initConfig.password) {
      eventHandler.dispatchError('open', new Error('Password login was removed. Pass a token.'));
    }
  }, [initConfig.userId, initConfig.token, client]);

  useEffect(() => {
    if (isHexColor(theme?.primaryColor as string)) {
      const color = hexToHsla(theme?.primaryColor as string);
      if (color) {
        generateColors(color);
        return;
      }
    } else if (isHueValue(theme?.primaryColor as number)) {
      generateColors(`hsla(${theme?.primaryColor}, 100%, 60%, 1)`);
      return;
    }
    generateColors('hsla(203, 100%, 60%, 1)');
  }, [theme?.primaryColor]);

  const defaultPresenceMap = useMemo(
    () => ({
      Online,
      Offline,
      Away,
      Busy,
      'Do Not Disturb': DoNotDisturb,
      Custom,
    }),
    [],
  );

  return (
    <RootProvider
      value={{
        rootStore,
        initConfig,
        features,
        client,
        reactionConfig,
        theme,
        presenceMap: presenceMap || defaultPresenceMap,
      }}
    >
      {props.children}
    </RootProvider>
  );
};

const P = memo(Provider);
P.displayName = 'Provider';
export default P;
