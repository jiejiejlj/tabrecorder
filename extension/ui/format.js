import {i18n} from '../i18n/index.js';

const {t, formatNumber} = i18n;
const modes = {screen:'mode.screen', audio:'mode.audio', meeting:'mode.meeting'};

export function modeName(mode) {
 return t(modes[mode]);
}

export function clock(seconds) {
 const fields = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60];
 return fields.map(n => String(n).padStart(2, '0')).join(':');
}

export function size(bytes) {
 return bytes >= 1e9 ? formatNumber(bytes / 1e9, 2) + ' GB' : formatNumber(bytes / 1e6, 1) + ' MB';
}

export function formatName(ext) {
 return ext === 'webm' ? 'WebM' : ext.toUpperCase();
}

export function formatText({rate, bits, channels}) {
 return t('audio.format', {rate:rate / 1000, bits, channels:t(channels === 1 ? 'audio.mono' : 'audio.stereo')});
}
