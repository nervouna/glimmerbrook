import type { Locale } from './index';

const zh = {
  title: '野歌明信片',
  example: '听一张春日明信片',
  compose: '制作明信片',
  back: '回音乐盒',
  leave: '回到标题',
  play: '播放',
  replay: '再听一次',
  stop: '停止',
  guests: '入画的访客',
  copy: '复制链接',
  link: '明信片链接',
  copied: '链接已复制',
  failed: '未能复制，请选取链接手动复制',
  private: '只带走布景和乐曲，存档留在本机',
  unavailable: '此地址无法生成明信片链接',
  invalid: '这张明信片缺了一角',
  damaged: '链接不完整或版本不支持。农场存档未改动。',
  silent: '添一个音符，或选一位合奏伙伴，就能制作明信片',
};

const en: typeof zh = {
  title: 'Wildsong Postcard',
  example: 'Hear a spring postcard',
  compose: 'Make postcard',
  back: 'Music Box',
  leave: 'Back to title',
  play: 'Play',
  replay: 'Replay',
  stop: 'Stop',
  guests: 'Guests on the card',
  copy: 'Copy link',
  link: 'Postcard link',
  copied: 'Link copied',
  failed: 'Could not copy. Select the link and copy it manually.',
  private: 'Only the scene and song travel. Your save stays here.',
  unavailable: 'A postcard link is unavailable at this address.',
  invalid: 'This postcard is missing a corner',
  damaged: 'The link is incomplete or unsupported. Your farms are untouched.',
  silent: 'Add a note or a musical partner to make a postcard.',
};

export const postcardText: Record<Locale, typeof zh> = { 'zh-CN': zh, en };
