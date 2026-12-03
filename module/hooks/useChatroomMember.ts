import { useContext } from 'react';
import { RootContext } from '../store/rootContext';
import { getUsersInfo } from '../utils';
import { runInAction } from 'mobx';
const pageSize = 20;
let cursor = '';
const useChatroomMember = (chatroomId: string) => {
  const rootStore = useContext(RootContext).rootStore;
  const { client } = rootStore;
  let next = true;
  const getChatroomMembers = () => {
    client.chatRoomManager
      .getMemberList({
        chatRoomId: chatroomId,
        pageSize,
        cursor,
      })
      .then(res => {
        cursor = res.cursor || '';
        next = !!res.hasMore;
        const members = res.items.map(item => item.user.userId);
        const appUserInfo = rootStore.addressStore.appUsersInfo;
        const getInfoMembers = members.filter(user => {
          return !(user in appUserInfo);
        });
        rootStore.addressStore.setChatroomMemberIds(chatroomId, members);

        if (getInfoMembers.length > 0) {
          getUsersInfo({ userIdList: getInfoMembers, withPresence: false }).catch(err => {
            console.warn('get getUsersInfo failed', err);
          });
        }
      })
      .catch(err => {
        console.warn('get member list failed', err);
      });
  };

  return { getChatroomMembers, next };
};

const clearPageNum = () => {
  cursor = '';
};
export { useChatroomMember, clearPageNum };
