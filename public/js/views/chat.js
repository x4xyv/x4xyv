// المحادثة (2.6): شاشة كاملة فوق قائمة المحادثات في المجتمع. #/chat/<معرف الصداقة> أو #/chat/g/<معرف المجموعة>
import people from './people.js';
import { openChat } from '../cm/chats.js';

export default async function (root, [a, b], ctx) {
  await people(root, ['chats'], ctx);
  if (!ctx.alive()) return;
  const grp = a === 'g';
  await openChat(grp, grp ? b : a, ctx);
}
