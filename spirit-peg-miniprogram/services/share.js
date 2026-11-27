/**
 * 微信好友战报分享编解码工具
 * 将每日天劫期号、分数、护法与符箓摆法压缩进小程序 shareAppMessage 的 query 参数
 */

const { CAPTAINS } = require('../data/captains');
const { SPECIAL_PINS } = require('../data/pins');

function encodeShareQuery(payload) {
  const dateKey = payload.dateKey || '';
  const score = Math.round(payload.score || 0);
  const captainId = payload.captainId || 'xuanyue';
  const pinsStr = (payload.placements || [])
    .map((p) => `${p.pegIndex}:${p.pinId}`)
    .join(',');
  return `mode=challenge&date=${encodeURIComponent(dateKey)}&score=${score}&cap=${encodeURIComponent(captainId)}&pins=${encodeURIComponent(pinsStr)}`;
}

function decodeShareQuery(query) {
  if (!query || query.mode !== 'challenge') return null;
  const placements = [];
  if (query.pins) {
    const raw = decodeURIComponent(query.pins);
    raw.split(',').forEach((pair) => {
      const parts = pair.split(':');
      if (parts.length === 2) {
        const idx = Number(parts[0]);
        const pinId = parts[1];
        if (!Number.isNaN(idx) && SPECIAL_PINS[pinId]) {
          placements.push({ pegIndex: idx, pinId });
        }
      }
    });
  }
  return {
    dateKey: query.date ? decodeURIComponent(query.date) : '',
    friendScore: Number(query.score) || 0,
    friendCaptainId: query.cap ? decodeURIComponent(query.cap) : 'xuanyue',
    friendPlacements: placements
  };
}

function buildShareCard(payload) {
  const cap = CAPTAINS[payload.captainId] || CAPTAINS.xuanyue;
  const score = Math.round(payload.score || 0);
  const title = payload.dateKey
    ? `【聚灵弹阵】我在每日天劫打出 ${score} 分（${cap.name}），敢来破我的阵吗？`
    : `【聚灵弹阵】八卦落珠百万剑修出击！快来试试这款国风修仙弹球！`;
  const path = payload.dateKey
    ? `/pages/battle/battle?${encodeShareQuery(payload)}`
    : '/pages/home/home';
  return { title, path };
}

module.exports = {
  encodeShareQuery,
  decodeShareQuery,
  buildShareCard
};
