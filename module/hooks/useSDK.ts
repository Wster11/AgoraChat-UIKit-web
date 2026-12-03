import { setConsoleLogEnabled } from '../SDK';
import CallKit from 'chat-callkit';
const AgoraRTC = CallKit.getAgoraRTC?.();

const useSDK = () => {
  return {
    AgoraRTC,
    ChatSDK: {
      logger: {
        disableAll() {
          setConsoleLogEnabled(false);
        },
      },
    },
  };
};

export { useSDK };
