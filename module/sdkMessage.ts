import type { Message } from 'agora-chat';
import type { UIKitClient } from './SDK';

export function fromSdkMessage(message: Message): Message {
  return message;
}

export async function sendThroughClient(client: UIKitClient, message: Message) {
  if (client.chatManager == null) {
    throw new Error('ChatManager is not registered');
  }
  return client.chatManager.sendMessage(message);
}
